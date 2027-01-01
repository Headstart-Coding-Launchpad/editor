import { test as base, expect } from '@playwright/test'
import { sessionKeyOf } from '../../src/shared/sessionKey.js'
import { createTutor, publishLesson, resetEmulators } from './emulators.js'
import { CLASS_LESSON } from './lesson.js'

// The `classroom` fixture: an empty set of emulators with one tutor account and the made-up
// lesson, and a separate browser (its own storage and sign-in) for each person who arrives.
// Everything a person does here goes through the real screens, by keyboard and mouse.

const TUTOR = {
  email: 'tutor@example.test',
  password: 'pretend-password',
  displayName: 'Test Tutor',
  handle: 'pretend',
}

const LOCAL = /^(https?|wss?):\/\/(localhost|127\.0\.0\.1)(:\d+)?\//
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/'
const FONTS = 'https://fonts.googleapis.com/'
// Firestore's own "is there any internet?" picture, asked for when a person is taken offline.
const FIRESTORE_PING = 'https://www.google.com/images/cleardot.gif'
// Blockly's default sounds, sprites and cursor, asked for on any Scratch task.
const BLOCKLY_MEDIA = 'https://blockly-demo.appspot.com/static/media/'
// One silent sample (8 kHz, 8-bit mono WAV): Blockly decodes its sounds, so empty ones would throw.
const SILENCE = Buffer.from(
  'UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==',
  'base64'
)

// Pyodide's files, fetched from its CDN once per run: every person's browser starts empty.
const pyodideFiles = new Map()

async function servePyodide(route) {
  const url = route.request().url()
  if (!pyodideFiles.has(url)) {
    const file = route.fetch().then(async (response) => ({
      status: response.status(),
      headers: response.headers(),
      body: await response.body(),
    }))
    pyodideFiles.set(url, file)
    file.catch(() => pyodideFiles.delete(url))
  }
  await route.fulfill(await pyodideFiles.get(url))
}

// Lets a browser talk to this machine and get Pyodide, and nothing else. Anything else is refused
// and written to `outside`, which must be empty when the test ends. Three known extras never leave
// either, and are not written down: the app's Google Fonts stylesheet and BLOCKLY_MEDIA (answered
// here with an empty file and silence) and FIRESTORE_PING (refused).
async function keepLocal(context, outside) {
  await context.route(
    (url) => !LOCAL.test(url.href) && /^https?:$/.test(url.protocol),
    (route) => {
      const url = route.request().url()
      if (url.startsWith(PYODIDE)) return servePyodide(route)
      if (url.startsWith(FONTS)) return route.fulfill({ contentType: 'text/css', body: '' })
      if (url.startsWith(FIRESTORE_PING)) return route.abort()
      if (url.startsWith(BLOCKLY_MEDIA)) return route.fulfill({ body: SILENCE })
      outside.push(url)
      return route.abort()
    }
  )
  await context.routeWebSocket(
    (url) => !LOCAL.test(url.href),
    (socket) => {
      outside.push(socket.url())
      return socket.close()
    }
  )
}

/** Anyone in the class: a page of their own, and what both kinds of person can do. */
class Person {
  constructor(page) {
    this.page = page
  }

  /** The editor's text, as typed (CodeMirror draws only the lines on screen: keep code short). */
  get code() {
    return this.page.getByTestId('editor-panel').locator('.cm-content')
  }
}

class Tutor extends Person {
  /** Signs in on the way to the lesson's teacher page, which opens its waiting room. */
  async openLesson(lessonId) {
    await this.page.goto(`#/lesson/${lessonId}?teacher=true`)
    await this.page.getByLabel('Email').fill(TUTOR.email)
    await this.page.getByLabel('Password').fill(TUTOR.password)
    await this.page.getByRole('button', { name: 'Sign in' }).click()
    await expect(this.page.getByRole('button', { name: 'Start Session' })).toBeVisible({
      timeout: 30_000,
    })
  }

  async startSession() {
    await this.page.getByRole('button', { name: 'Start Session' }).click()
    await expect(this.page.getByRole('button', { name: 'End Session' })).toBeVisible()
  }

  /** A student's line in the students panel; its data-status is online, failed, finished, … */
  studentRow(name) {
    return this.page.locator(`[data-testid="student-row"][data-student-name="${name}"]`)
  }

  get studentModal() {
    return this.page
      .getByRole('dialog')
      .filter({ has: this.page.getByTestId('student-modal-header') })
  }

  /** Opens the Student View, which then follows the student live. */
  async openStudent(name) {
    const row = this.studentRow(name)
    // The 👁 button shows while the pointer is on the row, and a row moves when its status changes
    // (a pass goes to the bottom), so aim again if it slips away.
    await expect(async () => {
      await row.hover({ timeout: 1_000 })
      await row
        .getByRole('button', { name: `Open ${name}`, exact: true })
        .first()
        .click({ timeout: 1_000 })
    }).toPass()
    await expect(this.studentModal.getByTestId('student-modal-status')).toContainText(name)
  }

  /** The student's code as the tutor sees it in the open Student View. */
  get studentCode() {
    return this.studentModal.locator('.cm-content')
  }

  /** Changes a student's code from the Student View, once the student has pressed Allow. */
  async editCodeOf(student, text) {
    await this.openStudent(student.name)
    await this.studentModal.getByRole('button', { name: 'Tools' }).click()
    await this.page.getByRole('button', { name: 'Edit their code' }).click()
    await student.page.getByRole('button', { name: 'Allow' }).click()
    await expect(this.studentModal.getByText('You are editing')).toBeVisible()
    await this.studentModal.locator('.cm-content[contenteditable="true"]').click()
    await this.page.keyboard.press('Control+End')
    await this.page.keyboard.type(text)
    await this.studentModal.getByRole('button', { name: 'Done Editing' }).click()
    await expect(student.code).toContainText(text)
    await this.closeStudent()
  }

  async removeStudent(name) {
    this.page.once('dialog', (dialog) => dialog.accept())
    await this.studentRow(name).hover()
    await this.studentRow(name)
      .getByRole('button', { name: `Actions for ${name}` })
      .first()
      .click()
    await this.page.getByText('Remove student').click()
    await expect(this.studentRow(name)).toHaveCount(0)
  }

  /**
   * Ends the session and closes the report, leaving Restart Session ready. With `leaveReport` the
   * report stays open, for a flow that looks at it.
   */
  async endSession({ leaveReport = false } = {}) {
    await this.page.getByRole('button', { name: 'End Session' }).click()
    await this.page
      .getByRole('dialog', { name: 'End session' })
      .getByRole('button', { name: 'End Session', exact: true })
      .click()
    await expect(this.page.getByText('Session Report')).toBeVisible()
    if (leaveReport) return
    await this.page
      .getByRole('dialog')
      .getByRole('button', { name: /close|✕|×/i })
      .first()
      .click()
  }

  async restartSession() {
    await this.page.getByRole('button', { name: 'Restart Session' }).click()
    await this.startSession()
  }

  async closeStudent() {
    await this.studentModal.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(this.studentModal).toHaveCount(0)
  }

  /** A task's button in the tutor's task list; the class's own task shows "1/2 run · 1 ✅". */
  task(title) {
    return this.page.getByRole('complementary').getByRole('button', { name: title })
  }

  /** Picks a task in the list (only the tutor sees it), then takes the class there. */
  async moveClassTo(title) {
    await this.task(title).click()
    await this.page.getByRole('button', { name: 'Move class here' }).click()
    await expect(this.page.getByTestId('teacher-preview-banner')).toHaveCount(0)
  }
}

class Student extends Person {
  constructor(page, name) {
    super(page)
    this.name = name
  }

  /** Opens the tutor's class link and types a name. The tutor's lesson must be open. */
  async join() {
    await this.page.goto(`#/room/${TUTOR.handle}`)
    await this.enterName()
  }

  /** On this task and no other: the last task's panels leave once the slide-in has finished. */
  async expectTask(title) {
    await expect(this.page.locator('h2')).toHaveText([title])
  }

  /** Opens an earlier task from the circles in the top bar, as a student may by themselves. */
  async lookBackAt(title) {
    await this.page.getByRole('banner').getByRole('button', { name: title }).click()
    await this.expectTask(title)
  }

  /** Types at the end of the code, key by key. */
  async typeCode(text) {
    await this.code.click()
    await this.page.keyboard.press('Control+End')
    await this.page.keyboard.type(text)
    // Line by line: the editor's text has no line breaks between its lines.
    for (const line of text.split('\n')) await expect(this.code).toContainText(line)
  }

  /** Reloads the page, as F5 does. */
  async reload() {
    await this.page.reload()
  }

  /** Closes the tab, then opens the class link again in the same browser (same storage). */
  async reopenLink() {
    const context = this.page.context()
    await this.page.close()
    this.page = await context.newPage()
    await this.page.goto(`#/room/${TUTOR.handle}`)
  }

  /** Types a name on the "What's your name?" screen and joins. */
  async enterName(name = this.name) {
    const box = this.page.getByLabel("What's your name?")
    await box.click({ timeout: 30_000 })
    await this.page.keyboard.type(name)
    await this.page.keyboard.press('Enter')
    await expect(box).toHaveCount(0)
  }

  /**
   * What this browser has stored for a task (src/app/studentStorage.js), as one string, or null.
   * Tells "hidden" from "gone"; assert the screen for what the student sees.
   */
  savedWork(lessonId, taskId) {
    return this.page.evaluate(
      ([prefix]) => {
        const key = Object.keys(localStorage).find(
          (name) => name.startsWith(prefix) && !name.includes('sidequest')
        )
        return key ? localStorage.getItem(key) : null
      },
      [`headstart_${lessonId}_${taskId}_`]
    )
  }

  async run() {
    const button = this.page.locator('[data-highlight-target~="run"]').first()
    // "Getting Python ready…" until Pyodide has loaded.
    await expect(button).toHaveText(/^Run$/, { timeout: 60_000 })
    await button.click()
  }

  get output() {
    return this.page.getByTestId('output-panel')
  }

  get hint() {
    return this.page.getByTestId('task-hint')
  }
}

class Classroom {
  constructor(arrive, outside, errors) {
    this.arrive = arrive
    // Uncaught page errors so far, treated the same way as `outside`.
    this.errors = errors
    // Requests refused so far (keepLocal). The test fails if any are left here at the end.
    this.outside = outside
    this.lesson = CLASS_LESSON
  }

  /** Where the class link finds the live lesson (src/shared/tutorRoom.js). */
  get roomPath() {
    return `rooms/${TUTOR.handle}`
  }

  /** The live class's Realtime Database path (src/shared/sessionKey.js). */
  get sessionPath() {
    return `sessions/${sessionKeyOf(this.lesson.id, TUTOR.handle)}`
  }

  /** The tutor, signed in, with the lesson's waiting room open. */
  async tutor(lesson = this.lesson) {
    if (lesson !== CLASS_LESSON) await publishLesson(lesson)
    this.lesson = lesson
    const tutor = new Tutor(await this.arrive('tutor'))
    await tutor.openLesson(lesson.id)
    return tutor
  }

  /** A child with a browser of their own who has not opened anything yet (solo). */
  async visitor(name) {
    return new Student(await this.arrive(name), name)
  }

  async student(name) {
    const student = new Student(await this.arrive(name), name)
    await student.join()
    return student
  }

  /**
   * A lesson under way: the tutor, and Student One and Student Two on the first task. All three
   * open at once, as in a real class; the class link holds the students until the tutor is there.
   */
  async start(lesson) {
    const [tutor, one, two] = await Promise.all([
      this.tutor(lesson).then(async (tutor) => {
        await tutor.startSession()
        return tutor
      }),
      this.student('Student One'),
      this.student('Student Two'),
    ])
    const first = this.lesson.tasks[0].title
    await Promise.all([one.expectTask(first), two.expectTask(first)])
    return { tutor, one, two }
  }
}

export const test = base.extend({
  /** 'admin' for Ryan's own kind of account: `test.use({ tutorRole: 'admin' })`. */
  tutorRole: ['teacher', { option: true }],
  classroom: async ({ browser, tutorRole }, use, testInfo) => {
    await resetEmulators()
    const tutorUid = await createTutor({ ...TUTOR, role: tutorRole })
    await publishLesson(CLASS_LESSON)

    const people = []
    const outside = []
    const errors = []
    const arrive = async (name) => {
      const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
      // A control that never shows fails the test soon, not after its whole two minutes.
      context.setDefaultTimeout(20_000)
      await keepLocal(context, outside)
      const page = await context.newPage()
      // The context's, so a tab opened later by the same person counts too.
      context.on('weberror', (err) => errors.push(`${name}: ${err.error().message}`))
      people.push({ name, context })
      return page
    }

    await use(Object.assign(new Classroom(arrive, outside, errors), { tutorUid }))

    // Three browsers: say whose screen each failure picture is. Known bugs (`test.fail`) get theirs
    // too, as the picture is what shows the bug.
    if (testInfo.status !== 'passed') {
      for (const { name, context } of people) {
        for (const [index, page] of context.pages().entries()) {
          const path = testInfo.outputPath(`${name}${index ? ` ${index + 1}` : ''}.png`)
          await page.screenshot({ path })
          await testInfo.attach(name, { path, contentType: 'image/png' })
        }
      }
    }
    for (const { context } of people) await context.close()
    expect(outside, 'requests to anywhere but this machine and Pyodide').toEqual([])
    expect(errors, 'uncaught page errors').toEqual([])
  },
})

export { expect, TUTOR }
