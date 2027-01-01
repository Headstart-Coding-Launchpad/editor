import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from './classTest.js'
import { linkDeck, readReports } from './emulators.js'

// A live class recorded with a pretend OBS (docs/architecture/class-recording.md): the tutor's real
// top row, a real child, the presentation window and the pretend Stream Deck. `SHOT_DIR=folder`
// saves the pictures there.

test.use({ tutorRole: 'admin' }) // only admin accounts can have a deck for now

const python = (id, title, word) => ({
  id,
  moduleType: 'python',
  title,
  explainer: `Print \`${word}\` to the screen.`,
  estimatedMinutes: 5,
  codeStages: [{ label: 'Starter', role: 'starter', code: `# Print ${word} below\n` }],
  check: { type: 'output', operator: 'contains', value: word },
})
const LESSON = {
  id: 'deck-class',
  type: 'composed',
  title: 'Deck class',
  description: 'Made-up lesson for the pretend OBS.',
  tasks: [
    python(1, 'Say hello', 'Hello'),
    python(2, 'Say goodbye', 'Goodbye'),
    { id: 3, taskType: 'information', title: 'Well done', explainer: 'That is all for today.' },
    { ...python(4, 'Say it louder', 'HELLO'), priority: 'optional' },
  ],
}
const TURNS = {
  StartRecord: 'STARTED',
  PauseRecord: 'PAUSED',
  ResumeRecord: 'RESUMED',
  StopRecord: 'STOPPED',
}

/** OBS with no password, kept here so that a reload finds it as it was. */
async function pretendObs(context, obs) {
  let socket = null
  let filmed = 0 // ms in the file before the last pause
  let since = null // when it last went on
  const length = () => filmed + (since ? Date.now() - since : 0)
  const event = (eventType, eventData) =>
    socket?.send(JSON.stringify({ op: 5, d: { eventType, eventData } }))
  await context.addInitScript(() => localStorage.setItem('headstart_obs_password', ''))
  await context.routeWebSocket('ws://127.0.0.1:4455/', (page) => {
    if (!obs.open) return void page.close()
    socket = page
    const tell = (op, d) => page.send(JSON.stringify({ op, d }))
    page.onMessage((raw) => {
      const { op, d } = JSON.parse(raw)
      if (op === 1) return tell(2, {})
      const responseData = {
        outputActive: obs.output !== 'STOPPED',
        outputPaused: obs.output === 'PAUSED',
        outputDuration: length(), // without it a pause reads as pressed in OBS
        currentProgramSceneName: obs.scene,
      }
      const answer = { requestType: d.requestType, requestId: d.requestId, responseData }
      tell(7, { ...answer, requestStatus: { result: true } })
      if (!TURNS[d.requestType]) return undefined
      obs.asked.push(d.requestType)
      obs.output = TURNS[d.requestType]
      filmed = d.requestType === 'StartRecord' ? 0 : length()
      since = ['STARTED', 'RESUMED'].includes(obs.output) ? Date.now() : null
      return event('RecordStateChanged', { outputState: `OBS_WEBSOCKET_OUTPUT_${obs.output}` })
    })
    tell(0, {})
  })
  obs.toScene = (sceneName) => {
    obs.scene = sceneName
    event('CurrentProgramSceneChanged', { sceneName })
  }
}

const shotFolder = () => process.env.SHOT_DIR ?? test.info().outputDir
async function shot(page, name) {
  mkdirSync(shotFolder(), { recursive: true })
  for (const [size, viewport] of [
    ['tablet', { width: 1180, height: 820 }],
    ['pc', { width: 1366, height: 768 }],
  ]) {
    await page.setViewportSize(viewport)
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(shotFolder(), `${name}-${size}.png`) })
  }
}

/** The tutor's page in the waiting room, with OBS as given, and a deck linked to it. */
async function openClass(classroom, obsIs) {
  const obs = { output: 'STOPPED', scene: 'Class', asked: [], open: true, ...obsIs }
  const arrive = classroom.arrive
  classroom.arrive = async (name) => {
    const page = await arrive(name)
    if (name === 'tutor') await pretendObs(page.context(), obs)
    return page
  }
  const deck = await classroom.arrive('deck')
  await deck.goto('dev/pretend-deck/')
  const code = await deck.getByRole('button', { name: /^LINK CODE/ }).getAttribute('aria-label')
  await linkDeck(classroom.tutorUid, code.slice(-9).replace(' ', '-'))
  const tutor = await classroom.tutor(LESSON)
  return {
    deck,
    obs,
    tutor,
    key: (name) => deck.getByRole('button', { name, exact: true }),
    says: (words) =>
      expect(tutor.page.getByRole('status', { name: 'Class recording' })).toContainText(words),
    press: (name) => tutor.page.getByRole('button', { name, exact: true }).click(),
    async picture(name) {
      await shot(tutor.page, name)
      await deck.locator('#deck').screenshot({ path: join(shotFolder(), `${name}-deck.png`) })
    },
  }
}

test('one press a task: only him explaining and showing how it is done', async ({ classroom }) => {
  test.setTimeout(300_000)
  const { obs, tutor, key, says, press, picture } = await openClass(classroom)
  const { page } = tutor
  await says('OBS ready: will record')
  await expect(key('START class')).toBeVisible()
  await picture('1-ready')

  await tutor.startSession()
  await says('explaining')
  const child = await classroom.student('Maya Brown')
  await child.expectTask('Say hello')
  await child.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await expect(key('1 NEEDS YOU no names')).toBeVisible()
  await picture('2-explaining')

  const opened = page.waitForEvent('popup')
  await press('Open the presentation window')
  const presentation = await opened
  await expect(presentation.getByRole('button', { name: 'Go Live to Students' })).toBeVisible({
    timeout: 30_000,
  })

  await press('Your go ▶')
  await says('Their go · not recording')
  expect(obs.output).toBe('PAUSED')
  await picture('3-their-go')

  // The filmed window is the one that goes live, though he pressed it here.
  await press('📡 Go Live')
  await says("how it's done")
  await expect(presentation.getByRole('button', { name: 'Stop Live to Students' })).toBeVisible()
  expect(obs.output).toBe('RESUMED')
  await picture('4-how-its-done')
  await press('■ Stop live')
  await says('Their go')

  await key('their go').click() // Record demo, from the deck
  await says("how it's done")
  await key('YOUR GO').click()
  await says('Their go')

  // A child's work on the presentation: nothing recorded, and no name in the filmed window.
  await child.typeCode('print("Hello")')
  await press('Help Maya Brown') // her card, while her hand is up
  await tutor.studentModal.getByRole('button', { name: /Show to class/ }).click()
  await says('Child’s work up · not recording')
  await expect(key('no names')).toBeVisible()
  await expect(presentation.locator('body')).toContainText('Other Student')
  await expect(presentation.locator('body')).not.toContainText('Maya')
  await shot(presentation, '6-presentation')
  await picture('6-childs-work')
  await tutor.closeStudent() // which takes her work down
  await says('Their go')
  // Older bug, nothing to do with recording: a child whose work is up sends her edits to
  // `teacherLive`, which the rules refuse. Only that is let through here.
  const { errors } = classroom
  const refused = 'Maya Brown: PERMISSION_DENIED: Permission denied'
  errors.splice(0, errors.length, ...errors.filter((message) => message !== refused))

  // The next task restarts it. Paused by hand it stays paused, and after two minutes it says so.
  await tutor.moveClassTo('Say goodbye')
  await says('explaining')
  await press('❚❚ Pause')
  await says('PAUSED')
  await picture('5-paused')
  await expect(key('STILL PAUSED')).toBeVisible({ timeout: 130_000 })
  await expect(page.getByRole('alert')).toContainText('Still not recording')
  await picture('5-forgot')
  await press('● Record again')
  await says('explaining')

  // A reload picks it up, and End Session stops it and keeps the times.
  await page.reload()
  await says('explaining')
  await page.waitForTimeout(20_000) // what makes a task filmed
  await tutor.endSession({ leaveReport: true })
  await expect.poll(() => obs.output).toBe('STOPPED')

  // The report says what was not filmed, before anything else: he never got to the last two.
  const line = page.getByTestId('filmed-line')
  await expect(line).toContainText('Not filmed: task')
  await expect(line).toContainText('Say it louder | slide 3 Well done')
  await expect(line).not.toContainText('may be wrong')
  await expect(line).toBeInViewport({ ratio: 1 })
  const row = (title) => page.getByRole('cell', { name: title })
  await expect(row('Say goodbye').getByText('Filmed', { exact: true })).toBeVisible()
  await expect(row('Say it louder').getByText('Not filmed')).toBeVisible()
  await shot(page, '9-report')
  await row('Say it louder').scrollIntoViewIfNeeded()
  await shot(page, '9-report-tasks')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  expect(obs.asked.filter((what) => what === 'StartRecord')).toHaveLength(1)
  const [report] = await readReports(LESSON.id)
  const { files } = report.recording
  expect(files).toHaveLength(1)
  expect(files[0].marks.map(({ taskId, is }) => `${taskId} ${is}`)).toEqual([
    '1 explain',
    '1 theirGo',
    '1 demo',
    '1 theirGo',
    '1 demo',
    '1 theirGo',
    '1 childWork',
    '1 theirGo',
    '2 explain',
    '2 paused',
    '2 explain',
  ])
  expect(files[0].pauses.every(({ at, until }) => until > at)).toBe(true)
  expect(JSON.stringify(report.recording)).not.toMatch(/Maya|Brown/)
})

test('a tutor who never linked OBS sees the row as it was', async ({ classroom }) => {
  const tutor = await classroom.tutor(LESSON)
  await tutor.startSession()
  await expect(tutor.page.getByRole('status', { name: 'Class recording' })).toHaveCount(0)
  await shot(tutor.page, '0-obs-not-linked')
})

test('OBS closed or on another scene never holds up the class', async ({ classroom }) => {
  const { obs, tutor, key, says, press, picture } = await openClass(classroom, { open: false })
  await says('OBS is closed: won’t record')
  await picture('7-obs-closed')
  await key('START class').click()
  await expect(tutor.page.getByRole('button', { name: 'End Session' })).toBeVisible()
  await says('Not recording · OBS is closed')
  obs.open = true
  obs.scene = 'Desktop'
  await press('Try again')
  await says('Not recording · pick “Class” in OBS')
  await expect(key('CHECK OBS')).toBeVisible()
  expect(obs.asked).toEqual([])
  obs.toScene('Class')
  await key('RECORD').click()
  await says('explaining')
  obs.toScene('Desktop')
  await says('Wrong OBS scene · not recording')
  await expect.poll(() => obs.output).toBe('PAUSED')
  await picture('8-wrong-scene')
  obs.toScene('Class')
  await says('explaining')
})
