import { test, expect } from './classTest.js'
import {
  patchDatabase,
  pushDatabase,
  readAs,
  readDatabase,
  signInAnonymously,
} from './emulators.js'
import { ROBLOX_LESSON } from './lesson.js'

// A Roblox class with both kinds of child: one in the LaunchPad panel in Roblox Studio (here: the
// writes in docs/architecture/roblox-panel.md, with a child's own sign-in, so the real rules
// decide) and one on the website, by the tutor's usual class link.

const NOW = { '.sv': 'timestamp' }

/** The plugin's side of the contract, over REST as in Studio. */
class Panel {
  static async join(code, name, panelVersion = '1.2') {
    const { localId, idToken } = await signInAnonymously()
    const panel = new Panel()
    Object.assign(panel, { code, id: localId, token: idToken })
    const node = await panel.klass()
    panel.session = `sessions/${node.sessionKey}`
    panel.path = `${panel.session}/students/${localId}`
    panel.log = `sessions/${node.sessionKey}/attemptLog/${localId}`
    panel.lesson = JSON.parse(node.lesson)
    await panel.patch({
      displayName: name,
      joinedAt: NOW,
      firstJoinedAt: NOW,
      online: true,
      client: 'studio',
      panelVersion,
      panelSeenAt: NOW,
    })
    return panel
  }

  klass() {
    return readAs(`robloxCodes/${this.code}`, this.token)
  }

  patch(values) {
    return patchDatabase(this.path, values, this.token)
  }

  tick(taskId, ticks) {
    return this.patch({ [`panelSteps/${taskId}/ticks`]: ticks })
  }

  /** As the panel answers, from 1.1 on: the answer and its try in one write, on one tap or Submit Answer. */
  answer(taskId, answer, attemptNumber = 1) {
    const me = `students/${this.id}`
    const attempt = { submission: answer, attemptNumber, retries: 0, loggedAt: NOW }
    return patchDatabase(
      this.session,
      {
        [`${me}/currentAnswer`]: answer,
        [`${me}/currentDraft`]: null,
        [`${me}/lastRunStatus`]: 'submitted',
        [`${me}/lastRunAt`]: NOW,
        [`${me}/checkPassed`]: null,
        [`attemptLog/${this.id}/${taskId}/p000${attemptNumber}-x`]: attempt,
      },
      this.token
    )
  }

  me() {
    return readDatabase(this.path)
  }

  /** As the 1.0 panel still answers. */
  async lockIn(taskId, answer) {
    await this.patch({
      currentAnswer: answer,
      currentDraft: null,
      lastRunStatus: 'submitted',
      lastRunAt: NOW,
      checkPassed: null,
    })
    await pushDatabase(
      `${this.log}/${taskId}`,
      { submission: answer, attemptNumber: 1, retries: 0, loggedAt: NOW },
      this.token
    )
  }
}

// Pictures for a review, only when asked for: SHOT_DIR=some/folder.
const shots = process.env.SHOT_DIR
async function shot(page, name) {
  if (!shots) return
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${shots}/${name}.png` })
}
// The students panel folds at a tablet's width: opened for the picture, as it stays afterwards.
async function tutorShots({ page }, name) {
  if (!shots) return
  await shot(page, `${name}-desktop`)
  await page.setViewportSize({ width: 1024, height: 768 })
  const show = page.getByRole('button', { name: 'Show the students panel' })
  await show.click()
  await shot(page, `${name}-tablet`)
  await page.setViewportSize({ width: 1366, height: 768 })
}

test('a mixed Roblox class: the code, the steps, stuck, says done and the quiz', async ({
  classroom,
}) => {
  const tutor = await classroom.tutor(ROBLOX_LESSON)
  const card = tutor.page.getByTestId('class-code-card')
  await expect(card.getByRole('img')).toBeVisible()
  const label = await card.getByRole('img').getAttribute('aria-label')
  const code = label.replace('Class code ', '').replaceAll(' ', '')
  expect(code).toMatch(/^[B-Z]{4}$/)

  // Before Start: one child types the code in Studio, the other opens the usual class link.
  const mia = await Panel.join(code, 'Mia')
  expect((await mia.klass()).live).toEqual({ state: 'waiting', taskId: 1, paused: false })
  const leo = await classroom.student('Leo')
  await expect(card).toContainText('Joined: Mia, Leo')
  await tutorShots(tutor, 'tutor-1-waiting')

  const opened = tutor.page.context().waitForEvent('page')
  await tutor.page.getByRole('button', { name: 'Open the presentation window' }).click()
  const present = await opened
  await present.setViewportSize({ width: 1280, height: 800 })
  await expect(present.getByRole('img', { name: label })).toBeVisible({ timeout: 30_000 })
  await shot(present, 'present-1-waiting')

  await tutor.startSession()
  await expect(tutor.page.getByTestId('class-code-chip')).toHaveText(`Code ${label.slice(11)}`)
  await expect(present.getByTestId('class-code-chip')).toBeVisible()
  await shot(present, 'present-2-running')
  await expect(leo.page.getByTestId('roblox-steps')).toContainText('humanoid.WalkSpeed = 40')
  await expect.poll(async () => (await mia.klass()).live.state).toBe('active')
  await shot(leo.page, 'website-child-roblox-task')

  // The Roblox task: ticks as they happen, stuck, on it, says done.
  await mia.tick(1, [true, false, false])
  await expect(tutor.studentRow('Mia')).toContainText('1/3 steps')
  await expect(tutor.studentRow('Leo')).toContainText('on the website')
  await expect(tutor.page.getByTestId('roblox-steps')).toContainText('1 of 1 ticked')
  await mia.patch({ needsHelp: true, helpSeenAt: null })
  await expect(tutor.studentRow('Mia')).toContainText('Stuck after step 1 of 3')
  await tutorShots(tutor, 'tutor-2-stuck')
  await tutor.studentRow('Mia').getByRole('button', { name: "I'm on it" }).click()
  await expect.poll(async () => (await mia.me()).helpSeenAt).toBeGreaterThan(0)
  await tutor.studentRow('Mia').getByRole('button', { name: 'Open Mia' }).click()
  const open = tutor.page.getByRole('dialog', { name: 'Mia' })
  await expect(open).toContainText('you are on it')
  await shot(tutor.page, 'tutor-3-open-child-desktop')
  await open.getByRole('button', { name: 'Helped ✓' }).click()
  await expect.poll(async () => (await mia.me()).needsHelp).toBeUndefined()
  await open.getByRole('button', { name: 'Close' }).click()
  await mia.patch({
    'panelSteps/1/ticks': [true, true, true],
    'panelSteps/1/doneAt': NOW,
  })
  await expect(tutor.studentRow('Mia')).toContainText('Says done')
  await expect(tutor.task('Make the pad speed you up')).toContainText('1 says done · 2 here')
  await tutorShots(tutor, 'tutor-4-says-done')

  // The website child keeps written hints; the rest, which needs their work on this page, is gone.
  await tutor.openStudent('Leo')
  await expect(tutor.studentModal.getByRole('button', { name: /Hint|Nudge/ })).toHaveCount(1)
  await shot(tutor.page, 'tutor-3-open-website-child-desktop')
  await tutor.closeStudent()

  // The quiz: the panel only locks in; the tutor's page marks. The website marks its own.
  await tutor.moveClassTo('Which line makes you faster?')
  await expect.poll(async () => (await mia.klass()).live.taskId).toBe(2)
  await mia.patch({ currentDraft: { taskId: 2, text: 'JumpPower = 40', at: Date.now() } })
  await expect(tutor.studentRow('Mia')).toContainText('choosing')
  await mia.lockIn(2, 'b')
  await expect(tutor.studentRow('Mia')).toContainText('Not yet')
  await leo.page.getByRole('radio', { name: /WalkSpeed/ }).click()
  await expect(tutor.studentRow('Leo')).toContainText('Right')
  await tutorShots(tutor, 'tutor-5-quiz')
  const attempts = Object.values((await readDatabase(mia.log))[2])
  expect(attempts).toMatchObject([{ submission: 'b', passed: false }])

  expect(classroom.errors.splice(0)).toEqual([])

  // End Session: the code stops working, and Restart makes another.
  await tutor.endSession()
  await expect.poll(() => readDatabase(`robloxCodes/${code}`)).toBe(null)
  await tutor.page.getByRole('button', { name: 'Restart Session' }).click()
  await expect(card.getByRole('img')).toBeVisible()
  expect(await card.getByRole('img').getAttribute('aria-label')).not.toBe(label)
})

test('the panel’s quizzes, hints and slides, beside a child still on the old panel', async ({
  classroom,
}) => {
  const tutor = await classroom.tutor(ROBLOX_LESSON)
  const label = await tutor.page
    .getByTestId('class-code-card')
    .getByRole('img')
    .getAttribute('aria-label')
  const code = label.replace('Class code ', '').replaceAll(' ', '')
  const mia = await Panel.join(code, 'Mia')
  const old = await Panel.join(code, 'Omar', '1.0')
  expect(mia.lesson.minPanelVersion).toBe('1.2')
  expect(mia.lesson.tasks.map((task) => task.screen)).toEqual([
    'studio',
    'choice',
    'answer',
    'slide',
    'intro',
    'moments',
  ])
  expect(JSON.stringify(mia.lesson)).not.toMatch(/answer_|"check"/)
  await tutor.startSession()
  await expect.poll(async () => (await mia.klass()).live.state).toBe('active')
  const open = (name) => tutor.page.getByRole('dialog', { name })
  // The row's 👁 shows while the pointer is on it.
  const look = (name) =>
    expect(async () => {
      await tutor.studentRow(name).hover({ timeout: 1_000 })
      const eye = tutor.studentRow(name).getByRole('button', { name: `Open ${name}`, exact: true })
      await eye.first().click({ timeout: 1_000 })
    }).toPass()
  const close = (name) => open(name).getByRole('button', { name: 'Close' }).click()

  // Stuck, then a written hint: it is only "on their panel" once the panel says so.
  await mia.tick(1, [true, false, false])
  await mia.patch({ needsHelp: true, helpSeenAt: null })
  await tutor.studentRow('Mia').getByRole('button', { name: 'Help Mia' }).click()
  await open('Mia').getByRole('textbox').fill('Line 5 goes inside the function, above end.')
  await shot(tutor.page, 'step2-1-hint-typed-desktop')
  await open('Mia').getByRole('button', { name: 'Send hint' }).click()
  await expect(open('Mia').getByRole('status')).toContainText('Sent at')
  const { teacherHint } = await mia.me()
  expect(teacherHint).toMatchObject({ taskId: '1' })
  const { text, taskId } = teacherHint
  await mia.patch({ studentHint: { text, taskId, source: 'override', failStreak: 0, at: NOW } })
  await expect(open('Mia').getByRole('status')).toContainText('On their panel since')
  await shot(tutor.page, 'step2-2-hint-sent-desktop')
  await mia.patch({ studentHint: null }) // Got it
  await expect(open('Mia').getByRole('status')).toContainText('Sent at')
  await close('Mia')

  // Multiple choice: a miss, then another tap. The old panel still chooses, then locks in.
  await tutor.moveClassTo('Which line makes you faster?')
  await expect.poll(async () => (await mia.klass()).live.taskId).toBe(2)
  await mia.answer(2, 'b')
  await expect.poll(async () => (await mia.me()).checkPassed).toBe(false)
  await mia.answer(2, 'a', 2)
  await expect.poll(async () => (await mia.me()).checkPassed).toBe(true)
  await expect(tutor.studentRow('Mia')).toContainText('Right')
  await old.patch({ currentDraft: { taskId: 2, text: 'JumpPower = 40', at: Date.now() } })
  await expect(tutor.studentRow('Omar')).toContainText('choosing')
  await old.lockIn(2, 'b')
  await expect(tutor.studentRow('Omar')).toContainText('Not yet')

  // Short answer: seen while it is typed, then marked.
  await tutor.moveClassTo('What does WalkSpeed change?')
  await expect.poll(async () => (await mia.klass()).live.taskId).toBe(3)
  await mia.patch({ currentDraft: { taskId: 3, text: 'how fast you wa', at: NOW } })
  await look('Mia')
  await expect(open('Mia')).toContainText('how fast you wanot submitted')
  await shot(tutor.page, 'step2-3-short-answer-typing-desktop')
  await mia.answer(3, 'how high you jump')
  await expect(open('Mia')).toContainText('how high you jumpNot yet')
  await mia.answer(3, 'how fast you walk', 2)
  await expect(open('Mia')).toContainText('how fast you walkRight')
  await shot(tutor.page, 'step2-4-short-answer-right-desktop')
  await close('Mia')

  // A text slide, and what the tutor is told about the old panel.
  await tutor.moveClassTo('What is a property?')
  await look('Mia')
  await expect(open('Mia')).toContainText('Their panel shows the words of What is a property?')
  await shot(tutor.page, 'step2-5-slide-desktop')
  await close('Mia')
  await look('Omar')
  await expect(open('Omar')).toContainText('Old panel: it can’t show hints, slides or badges.')
  await expect(open('Omar').getByRole('textbox')).toHaveCount(0)
  await shot(tutor.page, 'step2-6-old-panel-desktop')
  await close('Omar')

  // The opening slide, then a badge from Mia's window: her own sign-in reads it, as the panel does.
  await tutor.moveClassTo('What we will make')
  await look('Mia')
  await expect(open('Mia')).toContainText('Their panel shows the lesson’s name')
  await open('Mia').getByRole('button', { name: '🏅 Award badge' }).click()
  const award = tutor.page.getByRole('dialog', { name: /badge/i })
  await award.getByRole('button', { name: /Bug Hunter/ }).click()
  await shot(tutor.page, 'step3-1-award-desktop')
  await award.getByTestId('badge-award-confirm').click()
  await expect
    .poll(() => readAs(`${mia.session}/badges/${mia.id}/bug_hunter/status`, mia.token))
    .toBe('awarded')
  await award.getByText('Close', { exact: true }).click()
  expect(mia.lesson.badges.find(({ id }) => id === 'bug_hunter').title).toBe('Bug Hunter')
  await expect(open('Mia')).toContainText('Bug Hunter')
  await close('Mia')
  await tutor.moveClassTo('Our moments')
  await expect(tutor.page.getByRole('list', { name: 'Class coding moments' })).toContainText('Mia')
  await shot(tutor.page, 'step3-2-moments-desktop')
  if (shots) {
    // Below a laptop's width the students panel folds, and the window with it.
    await tutor.page.setViewportSize({ width: 1024, height: 768 })
    await tutor.moveClassTo('Make the pad speed you up')
    await mia.patch({ needsHelp: true, helpSeenAt: null })
    await tutor.page.getByRole('button', { name: 'Show the students panel' }).click()
    await tutor.studentRow('Mia').getByRole('button', { name: 'Help Mia' }).click()
    await open('Mia').getByRole('textbox').fill('Line 5 goes inside the function, above end.')
    await shot(tutor.page, 'step2-1-hint-typed-tablet')
  }
  expect(classroom.errors.splice(0)).toEqual([])
})
