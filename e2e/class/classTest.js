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
// and written to `outside`, which must be empty when the test ends. Two known extras never leave
// either, and are not written down: the app's Google Fonts stylesheet (answered here with an empty
// one) and FIRESTORE_PING (refused).
async function keepLocal(context, outside) {
  await context.route(
    (url) => !LOCAL.test(url.href) && /^https?:$/.test(url.protocol),
    (route) => {
      const url = route.request().url()
      if (url.startsWith(PYODIDE)) return servePyodide(route)
      if (url.startsWith(FONTS)) return route.fulfill({ contentType: 'text/css', body: '' })
      if (url.startsWith(FIRESTORE_PING)) return route.abort()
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
    const box = this.page.getByLabel("What's your name?")
    await box.click({ timeout: 30_000 })
    await this.page.keyboard.type(this.name)
    await this.page.keyboard.press('Enter')
    await expect(box).toHaveCount(0)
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
    await expect(this.code).toContainText(text)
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
  constructor(arrive, outside) {
    this.arrive = arrive
    // Requests refused so far (keepLocal). The test fails if any are left here at the end.
    this.outside = outside
    this.lesson = CLASS_LESSON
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
  classroom: async ({ browser }, use, testInfo) => {
    await resetEmulators()
    await createTutor(TUTOR)
    await publishLesson(CLASS_LESSON)

    const people = []
    const outside = []
    const errors = []
    const arrive = async (name) => {
      const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
      await keepLocal(context, outside)
      const page = await context.newPage()
      page.on('pageerror', (err) => errors.push(`${name}: ${err.message}`))
      people.push({ name, context, page })
      return page
    }

    await use(new Classroom(arrive, outside))

    // Three browsers: say whose screen each failure picture is.
    if (testInfo.status !== testInfo.expectedStatus) {
      for (const { name, page } of people.filter((person) => !person.page.isClosed())) {
        const path = testInfo.outputPath(`${name}.png`)
        await page.screenshot({ path })
        await testInfo.attach(name, { path, contentType: 'image/png' })
      }
    }
    for (const { context } of people) await context.close()
    expect(outside, 'requests to anywhere but this machine and Pyodide').toEqual([])
    expect(errors, 'uncaught page errors').toEqual([])
  },
})

export { expect, TUTOR }
