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
  static async join(code, name) {
    const { localId, idToken } = await signInAnonymously()
    const panel = new Panel()
    Object.assign(panel, { code, id: localId, token: idToken })
    const node = await panel.klass()
    panel.path = `sessions/${node.sessionKey}/students/${localId}`
    panel.log = `sessions/${node.sessionKey}/attemptLog/${localId}`
    panel.lesson = JSON.parse(node.lesson)
    await panel.patch({
      displayName: name,
      joinedAt: NOW,
      firstJoinedAt: NOW,
      online: true,
      client: 'studio',
      panelVersion: '1.0.0',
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

  me() {
    return readDatabase(this.path)
  }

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

  // The website child has the usual window, without what needs their work on this page.
  await tutor.openStudent('Leo')
  await expect(tutor.studentModal.getByRole('button', { name: /Hint|Nudge/ })).toHaveCount(0)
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

  // Older than this feature and fixed on main (useTeacherLivePublish waits for the lesson's type):
  // REMOVE this filter once main is merged into this branch, so the check covers it again.
  const known = classroom.errors
    .splice(0)
    .filter((e) => !e.includes('teacherLiveReference.lessonType'))
  expect(known).toEqual([])

  // End Session: the code stops working, and Restart makes another.
  await tutor.endSession()
  await expect.poll(() => readDatabase(`robloxCodes/${code}`)).toBe(null)
  await tutor.page.getByRole('button', { name: 'Restart Session' }).click()
  await expect(card.getByRole('img')).toBeVisible()
  expect(await card.getByRole('img').getAttribute('aria-label')).not.toBe(label)
})
