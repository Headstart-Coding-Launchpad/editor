import { test, expect, TUTOR } from './classTest.js'
import { linkDeck, publishLesson, readDatabase, showDeckCode } from './emulators.js'

// A Stream Deck running a real class and recording a lesson, through the real database rules.
// Pictures of the keys are saved beside the test's results (test-results/). The deck is the pretend
// one (dev/pretend-deck/), or with DECK=plugin the real plugin, built for the emulators, in a
// pretend Stream Deck app (stream-deck/test/app.js). docs/TESTING.md has the commands.

const PLUGIN = process.env.DECK === 'plugin'
const { startStreamDeckApp } = PLUGIN ? await import('../../stream-deck/test/app.js') : {}

let app = null
test.afterEach(async () => {
  await app?.close()
  if (app) expect(app.problems).toBe('')
  app = null
})

test.use({ tutorRole: 'admin' }) // only admin accounts can have a deck for now

const python = (id, title, word, more) => ({
  id,
  moduleType: 'python',
  title,
  explainer: `Print \`${word}\` to the screen.`,
  codeStages: [{ label: 'Starter', role: 'starter', code: `# Print ${word} below\n` }],
  check: { type: 'output', operator: 'contains', value: word },
  ...more,
})
const LESSON = {
  id: 'deck-class',
  type: 'composed',
  title: 'Deck class',
  description: 'Made-up lesson for the pretend Stream Deck.',
  tasks: [
    python(1, 'Say hello', 'Hello', {
      estimatedMinutes: 5,
      taskActivity: 'Code Task, Debug Code Task',
      script: [{ say: 'Welcome back.' }, { say: 'Let us print Hello.' }],
    }),
    python(2, 'Say goodbye', 'Goodbye', { script: [{ say: 'Now goodbye.' }] }),
    { id: 3, taskType: 'information', title: 'Well done', explainer: 'That is all for today.' },
  ],
}

class Deck {
  constructor(page) {
    this.page = page
  }
  /** A key by the words on it now. */
  key(words) {
    return this.page.getByRole('button', { name: words, exact: true })
  }
  /** He changes profile. */
  async profile(name) {
    await this.page.getByRole('button', { name: `${name} profile`, exact: true }).click()
  }
  async tap(words) {
    await this.key(words).click()
  }
  async hold(words) {
    await this.key(words).hover()
    await this.page.mouse.down()
    await this.page.waitForTimeout(650)
    await this.page.mouse.up()
  }
  async shows(...faces) {
    for (const words of faces) await expect(this.key(words)).toBeVisible()
  }
  /** The link code on the keys now. */
  async code() {
    const key = this.page.getByRole('button', { name: /^LINK CODE [A-Z2-9]{4} [A-Z2-9]{4}$/ })
    return (await key.getAttribute('aria-label')).slice(-9).replace(' ', '-')
  }
  /** It never comes up. */
  async neverSays(words) {
    const said = this.key(words).waitFor({ timeout: 2500 })
    await expect(said).rejects.toThrow(/Timeout/)
  }
  shot(name) {
    return this.page.locator('#deck').screenshot({ path: test.info().outputPath(`${name}.png`) })
  }
}

// `profiles` moves the plugin's keys about (stream-deck/test/app.js).
async function openDeck(classroom, { linked = true, profiles } = {}) {
  const deck = new Deck(await classroom.arrive('deck'))
  if (PLUGIN) app = await startStreamDeckApp(profiles)
  await deck.page.goto(`dev/pretend-deck/${app ? `?plugin=${app.port}` : ''}`)
  const code = await deck.code()
  if (linked) {
    await linkDeck(classroom.tutorUid, code)
    await deck.shows('OPEN LAUNCHPAD')
  }
  return deck
}
async function startClass(classroom) {
  const [tutor, one, two] = await Promise.all([
    classroom.tutor(LESSON).then(async (tutor) => {
      await tutor.startSession()
      return tutor
    }),
    classroom.student('Maya Brown'),
    classroom.student('Leo Green'),
  ])
  await Promise.all([one.expectTask('Say hello'), two.expectTask('Say hello')])
  return { tutor, one, two }
}
// The tutor's own page, at PC and tablet size.
async function shotOf(page, name) {
  for (const [size, viewport] of [
    ['tablet', { width: 1180, height: 820 }],
    ['pc', { width: 1366, height: 768 }],
  ]) {
    await page.setViewportSize(viewport)
    await page.screenshot({ path: test.info().outputPath(`${name}-${size}.png`) })
  }
}
const decksNode = (classroom) => readDatabase(`decks/${classroom.tutorUid}`)
const signIn = async (page) => {
  await page.getByLabel('Email').fill(TUTOR.email)
  await page.getByLabel('Password').fill(TUTOR.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test('a tutor with no deck linked writes nothing for one', async ({ classroom }) => {
  const deck = await openDeck(classroom, { linked: false })
  const { tutor, one } = await startClass(classroom)
  await one.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await one.typeCode('print("Hello")')
  await one.run()
  await expect(one.output).toContainText('Hello')
  await expect(tutor.studentRow('Maya Brown')).toBeVisible()
  await deck.code() // still asking to be linked
  await shotOf(tutor.page, 'tutor-no-deck')
  expect(await decksNode(classroom)).toBeNull()
})

test('linking a deck by the code on its keys, and unlinking it', async ({ classroom }) => {
  const deck = await openDeck(classroom, { linked: false })
  const code = await deck.code()
  await deck.shot('0-link-code')

  const page = await classroom.arrive('tutor')
  await page.goto('#/admin/accounts')
  await signIn(page)
  const card = page.getByRole('region', { name: 'Stream Deck' })
  const box = card.getByLabel('Code on your deck')
  await expect(box).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('cell', { name: TUTOR.email })).toBeVisible()
  await shotOf(page, 'link-1-not-linked')

  // A code nobody shows, then one that has run out.
  const wrong = 'That code is wrong or has run out. Try the one on your deck now.'
  await box.fill('K7QP-M4XD')
  await card.getByRole('button', { name: 'Link' }).click()
  await expect(card.getByRole('alert')).toHaveText(wrong)
  await shotOf(page, 'link-2-wrong-code')
  await showDeckCode('AAAA-BBBB', Date.now() - 6 * 60_000)
  await box.fill('aaaabbbb')
  await expect(card.getByRole('alert')).toHaveCount(0)
  await box.press('Enter')
  await expect(card.getByRole('alert')).toHaveText(wrong)
  expect(await decksNode(classroom)).toBeNull()

  await box.fill(code.toLowerCase())
  await box.press('Enter')
  await expect(card.getByText('✓ Linked')).toBeVisible()
  await deck.shows('OPEN LAUNCHPAD')
  await shotOf(page, 'link-3-linked')
  await expect.poll(() => readDatabase(`deckPairing/${code}`)).toBeNull()

  // The class he then opens is on the keys, and First names on keys is heeded there at once.
  const classTab = await page.context().newPage()
  await classTab.goto(`#/lesson/${classroom.lesson.id}?teacher=true`)
  await classTab.getByRole('button', { name: 'Start Session' }).click({ timeout: 30_000 })
  const child = await classroom.student('Maya Brown')
  await child.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await deck.shows('MAYA NEEDS YOU')
  await card.getByLabel('First names on keys').uncheck()
  await deck.shows('1 NEEDS YOU no names')
  await card.getByLabel('First names on keys').check()
  await deck.shows('MAYA NEEDS YOU')
  await page.reload()
  await expect(card.getByText('✓ Linked')).toBeVisible({ timeout: 30_000 })

  // Unlinked: nothing of the class is left, and the deck asks again with a new code.
  await card.getByRole('button', { name: 'Unlink' }).click()
  await expect(box).toHaveValue('')
  expect(await deck.code()).not.toBe(code)
  await expect.poll(() => decksNode(classroom)).toEqual({ names: true })
})

test('the plugin started again is still linked, and keeps no name', async ({ classroom }) => {
  test.skip(!PLUGIN, 'only the plugin has anything to start again')
  const deck = await openDeck(classroom)
  const { one } = await startClass(classroom)
  await one.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await deck.shows('MAYA NEEDS YOU')
  expect(Object.keys(app.settings).sort()).toEqual(['refreshToken', 'tutor'])

  await app.stopPlugin()
  await expect(deck.key('MAYA NEEDS YOU')).toHaveCount(0)
  app.startPlugin()
  await deck.shows('MAYA NEEDS YOU')

  // He looks at another profile and comes back: the keys are drawn afresh.
  app.keysAre('willDisappear')
  app.sent.length = 0
  app.keysAre('willAppear')
  await expect.poll(() => new Set(app.sent.map(({ index }) => index)).size).toBe(13)

  // Held down, a key fills no faster than Elgato allows: 10 pictures a second.
  app.sent.length = 0
  await deck.hold('NEXT to task 2')
  await one.expectTask('Say goodbye')
  const fills = app.sent.filter(({ index }) => index === 14)
  expect(fills.length).toBeGreaterThan(3)
  expect(fills.filter(({ at }) => at < fills[0].at + 1000).length).toBeLessThan(11)
  expect(app.log()).toMatch(/Linked/)
  expect(app.log()).not.toMatch(/maya/i)
})

test('keys he has rearranged do the same jobs, in a class and a recording', async ({
  classroom,
}) => {
  test.skip(!PLUGIN, 'the pretend deck has the approved profiles only')
  // Keys moved from corner to corner, Award on the top row, and class and recording keys side by side.
  const layout = Array(15).fill(null)
  Object.assign(layout, { 0: 'next-task', 2: 'award', 6: 'needs-you', 11: 'badges', 14: 'task' })
  Object.assign(layout, { 1: 'rec-next-line', 3: 'rec-stop', 13: 'rec-your-go' })
  const deck = await openDeck(classroom, { profiles: { class: layout } })
  const place = (index) => deck.page.locator('#deck button').nth(index)
  const { tutor, one } = await startClass(classroom)
  await expect(place(0)).toHaveAccessibleName('NEXT to task 2')
  await one.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await expect(place(6)).toHaveAccessibleName('MAYA NEEDS YOU')

  await one.typeCode('print("Hello")')
  await one.run()
  await expect(place(11)).toHaveAccessibleName(/^\d+ BADGES?$/, { timeout: 60_000 })
  await place(11).click()
  await expect(place(11)).toHaveAccessibleName(/MAYA$/)
  await expect(place(2)).toHaveAccessibleName('AWARD')
  await deck.shot('13-rearranged')
  await deck.page.waitForTimeout(1100)
  await place(2).click()
  await expect
    .poll(async () => JSON.stringify((await readDatabase(classroom.sessionPath)).badges ?? null))
    .toMatch(/"awarded"/)

  const other = await tutor.page.context().newPage()
  await other.goto(`#/lesson/${LESSON.id}?preview=true`)
  await other.getByRole('button', { name: /Record lesson/ }).click()
  await expect(place(1)).toHaveAccessibleName('NEXT LINE')
  await expect(place(0)).toHaveAccessibleName('NEXT to task 2') // the class keys keep the class
  await other.getByRole('button', { name: /Start recording/ }).click()
  await expect(place(13)).toHaveAccessibleName('YOUR GO mark it')
  await place(13).click()
  await deck.shows('MARKED')
  await expect(place(3)).toHaveAccessibleName('STOP')
  await deck.shot('14-rearranged-recording')
})

test('a class run from the deck', async ({ classroom }) => {
  const deck = await openDeck(classroom)
  await deck.shows('OPEN LAUNCHPAD')
  await deck.shot('1-no-class')
  const { tutor, one, two } = await startClass(classroom)
  await deck.shows('0/2 DONE', 'NOBODY needs you', 'NEXT to task 2', 'GO LIVE')
  await deck.shot('2-class')

  // Someone needs him: a first name, on its key and nowhere else in the database.
  await one.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await deck.shows('MAYA NEEDS YOU')
  await shotOf(tutor.page, 'tutor-with-deck')
  await two.page.evaluate(() => globalThis.dispatchEvent(new Event('blur')))
  await deck.shows('NUDGE 1 away')
  await deck.shot('3-needs-you')
  expect(JSON.stringify(await decksNode(classroom))).not.toMatch(/Brown|Green|Leo/)
  await deck.tap('NUDGE 1 away')
  await deck.shows('NUDGED')

  // A badge he would have clicked in the suggestions panel.
  await one.typeCode('print("Hello")')
  await one.run()
  await expect(deck.page.getByRole('button', { name: /^\d+ BADGES?$/ })).toBeVisible({
    timeout: 60_000,
  })
  await deck.shows('1/2 DONE')
  // Announce unticked on his screen counts here too.
  const announce = tutor.page.getByRole('checkbox', {
    name: /^Announce .* for Maya Brown to class$/,
  })
  if (!(await announce.first().isVisible()))
    await tutor.page.getByRole('button', { name: /Badge suggestions/ }).click()
  for (const box of await announce.all()) await box.uncheck()
  await deck.page.getByRole('button', { name: /^\d+ BADGES?$/ }).click()
  await deck.shows('AWARD', 'NOT NOW')
  await deck.shot('4-badge')
  await deck.page.waitForTimeout(1100) // a badge that has only just come up cannot be given
  await deck.tap('AWARD')
  await expect
    .poll(async () => JSON.stringify((await readDatabase(classroom.sessionPath)).badges ?? null))
    .toMatch(/"announce":false.*"awarded"/)

  await deck.tap('2 MIN COUNTDOWN')
  await expect(deck.page.getByRole('button', { name: /\+1 MIN hold to clear/ })).toBeVisible()
  await deck.shot('5-countdown')
  await deck.page.getByRole('button', { name: /\+1 MIN/ }).hover()
  await deck.page.mouse.down()
  await deck.page.waitForTimeout(650)
  await deck.page.mouse.up()
  await deck.shows('2 MIN COUNTDOWN')

  // Go Live is the presentation window's: it says so until that is open.
  await deck.hold('GO LIVE')
  await deck.shows('OPEN THE PRESENTATION FIRST')
  await deck.shot('6-open-the-presentation')
  await expect(deck.key('GO LIVE')).toBeVisible()
  const opened = tutor.page.waitForEvent('popup')
  await tutor.page
    .getByRole('button', { name: /presentation/i })
    .first()
    .click()
  const presentation = await opened
  await expect(presentation.getByRole('button', { name: 'Go Live to Students' })).toBeVisible({
    timeout: 30_000,
  })
  await expect(async () => {
    await deck.hold('GO LIVE')
    await expect(deck.key('LIVE hold to stop')).toBeVisible({ timeout: 2500 })
  }).toPass()
  await expect(presentation.getByRole('button', { name: 'Stop Live to Students' })).toBeVisible()
  await deck.shot('7-live')
  await presentation.screenshot({ path: test.info().outputPath('presentation-live.png') })

  // Next, from the same window, so Go Live carries on; the class moves with it.
  await deck.hold('NEXT to task 2')
  await one.expectTask('Say goodbye')
  await two.expectTask('Say goodbye')
  await deck.shows('LIVE hold to stop', 'BACK to task 1', 'NEXT to task 3')
  await deck.hold('LIVE hold to stop')
  await expect(presentation.getByRole('button', { name: 'Go Live to Students' })).toBeVisible()

  // The window closes: the key knows.
  await presentation.close()
  await deck.shows('GO LIVE')
  await deck.hold('BACK to task 1')
  await one.expectTask('Say hello')

  // The class ends: nothing of it is left on the keys or in the database.
  await tutor.endSession()
  await deck.shows('OPEN LAUNCHPAD')
  expect((await decksNode(classroom)).tabs).toBeUndefined()
})

test('Go Live on slow wifi never says to open a presentation that is open', async ({
  classroom,
}) => {
  const deck = await openDeck(classroom)
  const page = await classroom.arrive('tutor')
  // What the presentation window sends to the database takes 2.5 seconds; the tutor view is fine.
  let slow = false
  await page.context().routeWebSocket(/:9000\//, (socket) => {
    const server = socket.connectToServer()
    const delay = slow ? 2500 : 0
    socket.onMessage((message) => void setTimeout(() => server.send(message), delay))
  })
  await publishLesson(LESSON)
  await page.goto(`#/lesson/${LESSON.id}?teacher=true`)
  await signIn(page)
  await page.getByRole('button', { name: 'Start Session' }).click({ timeout: 30_000 })
  await deck.shows('GO LIVE')
  slow = true
  const opened = page.waitForEvent('popup')
  await page
    .getByRole('button', { name: /presentation/i })
    .first()
    .click()
  const presentation = await opened
  await expect(presentation.getByRole('button', { name: 'Go Live to Students' })).toBeVisible({
    timeout: 60_000,
  })
  await deck.page.evaluate(() => {
    globalThis.said = []
    const { document, MutationObserver } = globalThis
    new MutationObserver(() => {
      for (const key of document.querySelectorAll('#deck button'))
        globalThis.said.push(key.getAttribute('aria-label'))
    }).observe(document.getElementById('deck'), { subtree: true, childList: true })
  })
  await deck.hold('GO LIVE')
  await deck.shows('LIVE hold to stop')
  expect(await deck.page.evaluate(() => globalThis.said)).not.toContain(
    'OPEN THE PRESENTATION FIRST'
  )
})

test("closing the tutor's tab clears the keys", async ({ classroom }) => {
  const deck = await openDeck(classroom)
  const tutor = await classroom.tutor(LESSON)
  await tutor.startSession()
  await deck.shows('NOBODY needs you')
  await tutor.page.close()
  await deck.shows('OPEN LAUNCHPAD')
  expect((await decksNode(classroom)).tabs).toBeUndefined()
})

// A pretend OBS on the strip's own port: it records, pauses and stops, with no password.
async function pretendObs(page) {
  await page.addInitScript(() => localStorage.setItem('headstart_obs_password', ''))
  await page.context().routeWebSocket('ws://127.0.0.1:4455/', (socket) => {
    const tell = (op, d) => socket.send(JSON.stringify({ op, d }))
    const turned = { StartRecord: 'STARTED', PauseRecord: 'PAUSED', ResumeRecord: 'RESUMED' }
    socket.onMessage((raw) => {
      const { op, d } = JSON.parse(raw)
      if (op === 1) return tell(2, {})
      const answer = { requestType: d.requestType, requestId: d.requestId }
      const responseData = { outputActive: false, outputPaused: false, outputDuration: 0 }
      tell(7, { ...answer, requestStatus: { result: true }, responseData })
      const state = turned[d.requestType] ?? (d.requestType === 'StopRecord' && 'STOPPED')
      const eventData = { outputState: `OBS_WEBSOCKET_OUTPUT_${state}` }
      if (state) tell(5, { eventType: 'RecordStateChanged', eventData })
    })
    tell(0, {})
  })
}

test('a lesson recorded from the deck', async ({ classroom }) => {
  const deck = await openDeck(classroom)
  const tutor = await classroom.tutor(LESSON)
  const { page } = tutor
  await pretendObs(page)
  await page.goto(`#/lesson/${LESSON.id}?preview=true`)
  await page.reload()
  if (await page.getByLabel('Email').isVisible()) await signIn(page)
  await page.getByRole('button', { name: /Record lesson/ }).click()
  await deck.shows('NO CLASS OPEN')
  await deck.profile('Recording')
  await deck.shows('NOT RECORDING', 'TASK 1 of 3 Code', 'LINE 1 of 2', 'RECORD this lesson')
  await shotOf(page, 'strip-ready')

  await deck.tap('RECORD this lesson')
  await deck.shows('PAUSE recording', 'YOUR GO mark it', 'STOP', 'NEXT LINE')
  await deck.shot('8-recording')
  await deck.tap('PAUSE recording')
  await deck.shows('CARRY ON recording')
  await deck.shot('9-paused')
  await deck.tap('CARRY ON recording')
  await deck.shows('PAUSE recording')
  await deck.tap('YOUR GO mark it')
  await deck.shows('MARKED')

  await deck.tap('NEXT LINE')
  await deck.shows('LINE 2 of 2', 'NEXT TASK', 'BACK LINE')
  await deck.shot('10-next-task')
  await deck.page.waitForTimeout(1100) // green for a second before it takes a press
  await deck.tap('NEXT TASK')
  const lesson = page.frameLocator('iframe[title="The lesson"]')
  await expect(lesson.locator('h2')).toHaveText(['Say goodbye'])
  await deck.shows('TASK 2 of 3 Code')
  await deck.hold('RESTART this task')
  await deck.shows('THIS TASK Take 2 1 cut so far')
  await deck.page.waitForTimeout(1100)
  await deck.tap('NEXT TASK')
  await deck.shows('THE END hold STOP to finish')
  await deck.shot('11-the-end')
  await shotOf(page, 'strip-recording')
  await deck.hold('STOP')
  await deck.shows('OPEN LAUNCHPAD')
  expect((await decksNode(classroom)).tabs).toBeUndefined()
  await deck.neverSays('NO ANSWER') // the keys go dark with the strip: that is the answer
})

test('two tabs: each profile has its own page, and recording hides every name', async ({
  classroom,
}) => {
  const deck = await openDeck(classroom)
  const { tutor, one } = await startClass(classroom)
  await one.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await deck.shows('MAYA NEEDS YOU')
  await deck.profile('Recording')
  await deck.shows('NO RECORDING OPEN')
  await deck.shot('12-no-recording')

  const other = await tutor.page.context().newPage()
  await other.goto(`#/lesson/${LESSON.id}?preview=true`)
  await other.getByRole('button', { name: /Record lesson/ }).click()
  await deck.shows('RECORD this lesson', 'OBS NOT CONNECTED')
  await deck.tap('RECORD this lesson')
  await deck.shows('STOP')

  await deck.profile('Class')
  await deck.shows('1 NEEDS YOU no names', 'NEXT to task 2')
  expect(JSON.stringify(await decksNode(classroom))).not.toMatch(/Maya/)
  await deck.shot('12-no-names')
  await deck.profile('Recording')
  await deck.hold('STOP')
  await deck.profile('Class')
  await deck.shows('MAYA NEEDS YOU')
})

test('a recording window closed without Stop gives the names back; a reload does not', async ({
  classroom,
}) => {
  test.setTimeout(300_000) // a window gone for a minute is closed, not reloading
  const deck = await openDeck(classroom)
  const { tutor, one } = await startClass(classroom)
  await one.page.getByRole('button', { name: 'Ask for help' }).first().click()
  await deck.shows('MAYA NEEDS YOU')
  const other = await tutor.page.context().newPage()
  other.on('dialog', (dialog) => dialog.accept()) // "Leave site?"
  await other.goto(`#/lesson/${LESSON.id}?preview=true`)
  await other.getByRole('button', { name: /Record lesson/ }).click()
  await other.getByRole('button', { name: /Start recording/ }).click()
  await deck.profile('Recording')
  await deck.shows('STOP')
  await deck.profile('Class')
  await deck.shows('1 NEEDS YOU no names')

  await other.reload()
  await deck.page.waitForTimeout(75_000) // well past the minute: it came back
  await deck.shows('1 NEEDS YOU no names')
  await other.close()
  await deck.page.waitForTimeout(40_000)
  await deck.shows('1 NEEDS YOU no names')
  await expect(deck.key('MAYA NEEDS YOU')).toBeVisible({ timeout: 60_000 })
})
