import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClassDeck } from '../classDeck'

// The class keys of a Stream Deck (Ryan's layout, 31 Dec 2026). The Fun moment: the tutor view is
// hidden behind the presentation, and the key alone says "MAYA needs you" and moves the class.

const MINUTE = 60_000
const TASKS = [
  { id: 't1', title: 'One', check: { type: 'output' } },
  { id: 't2', title: 'Two', check: { type: 'output' }, estimatedMinutes: 5 },
  { id: 't3', title: 'Must see', mustSee: true, check: { type: 'output' } },
  { id: 't4', title: 'Read', taskType: 'information' },
]
const child = (anonymousId, displayName, more) => ({
  anonymousId,
  displayName,
  online: true,
  joinedAt: 1,
  ...more,
})
const badge = (studentId, badgeId) => ({ studentId, badgeId, taskId: 't2', reason: 'Fixed it' })

let shown
let deck
let input
let actions
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
  actions = {
    moveTo: vi.fn(async (id) => {
      set({ session: { ...input.session, currentTaskId: id } })
      return true
    }),
    decideBadge: vi.fn(async () => ({ committed: true })),
    nudgeAwayStudents: vi.fn(async () => {}),
    startClassCountdown: vi.fn(async () => {}),
    addClassCountdownTime: vi.fn(async () => {}),
    clearClassCountdown: vi.fn(async () => {}),
    setTeacherLive: vi.fn(async () => {}),
  }
  deck = createClassDeck({ show: (summary) => (shown = summary) })
  input = {
    session: { state: 'active', currentTaskId: 't2', currentTaskStartedAt: 1_000_000 },
    lesson: { type: 'python', tasks: TASKS },
    tasks: TASKS,
    nextTaskId: 't3',
    serverTimeOffset: 0,
    inSandbox: false,
    students: [child('a', 'Maya Smith', { checkPassed: true }), child('b', 'Ben')],
    suggestions: [],
    announceOff: new Set(),
    names: true,
    recording: false,
    windowOpen: true,
    askWindow: vi.fn(async () => ({ ok: true })),
    actions,
  }
  deck.update(input)
})
afterEach(() => {
  deck.stop()
  vi.useRealTimers()
})

const set = (more) => deck.update((input = { ...input, ...more }))
const setSession = (more) => set({ session: { ...input.session, ...more } })
const press = (what, seen) => deck.run({ do: what, seen })

describe('what the keys show', () => {
  it('the task, its clock, who is done and where Back and Next go', () => {
    expect(shown).toMatchObject({
      kind: 'class',
      state: 'active',
      task: { number: 2, of: 4, startedAt: 1_000_000, endsAt: 1_000_000 + 5 * MINUTE },
      back: 1,
      next: 3,
      counts: { here: 2, done: 1, away: 0, needs: 0, badges: 0, hasCheck: true },
      live: 'off',
      rec: { state: 'off' },
    })
    set({ serverTimeOffset: 40 }) // a shifting clock is not a new thing to show
    expect(shown.task.endsAt).toBe(1_000_000 + 5 * MINUTE)
  })

  it('counts only the children who are here', () => {
    set({ students: [...input.students, child('c', 'Gone', { online: false, checkPassed: true })] })
    expect(shown.counts).toMatchObject({ here: 2, done: 1 })
    setSession({ currentTaskId: 't4' })
    expect(shown.counts).toMatchObject({ here: 2, done: 0, hasCheck: false })
    expect(shown.task.endsAt).toBeUndefined()
  })

  it('holds no surname, child id, reason or code, and never an undefined field', () => {
    set({
      students: [
        child('a', 'Maya Smith', { needsHelp: true, currentCode: 'secret', lastRunError: 'oops' }),
      ],
      suggestions: [badge('a', 'bug_hunter')],
    })
    press('badges.open')
    const text = JSON.stringify(shown)
    expect(text).not.toMatch(/Smith|secret|oops|Fixed it|"a"|bug_hunter/)
    const walk = (value) =>
      Object.values(value).forEach((v) => {
        expect(v).not.toBeUndefined()
        if (v && typeof v === 'object') walk(v)
      })
    walk(shown)
  })
})

describe('needs you', () => {
  const failing = { studentHint: { taskId: 't2', failStreak: 3 }, lastRunStatus: 'ok' }

  it('names the most urgent child, and a press goes round the rest', async () => {
    set({ students: [child('b', 'Ben', failing), child('a', 'Maya Smith')] })
    expect(shown.needs.name).toBe('Ben')
    set({ students: [child('b', 'Ben', failing), child('a', 'Maya Smith', { needsHelp: true })] })
    expect(shown.needs.name).toBe('Maya')
    expect(shown.counts.needs).toBe(2)
    expect(await press('needs.next')).toMatchObject({ ok: true })
    expect(shown.needs.name).toBe('Ben')
    await press('needs.next')
    expect(shown.needs.name).toBe('Maya')
  })

  it('a more urgent child who starts to need him takes the key back', async () => {
    const maya = child('a', 'Maya', { needsHelp: true })
    set({ students: [maya, child('b', 'Ben', failing), child('c', 'Zed')] })
    await press('needs.next')
    expect(shown.needs.name).toBe('Ben')
    set({
      students: [maya, child('b', 'Ben', failing), child('c', 'Zed', { needsHelp: true })],
    })
    expect(shown.needs.name).toBe('Maya')
  })

  it('a child he has moved on from takes the key back by asking for help', async () => {
    const zed = child('c', 'Zed', failing)
    set({ students: [child('a', 'Maya', failing), child('b', 'Ben', failing), zed] })
    await press('needs.next')
    expect(shown.needs.name).toBe('Ben')
    set({ students: [child('a', 'Maya', failing), child('b', 'Ben', failing), { ...zed }] })
    expect(shown.needs.name).toBe('Ben') // nothing new
    const maya = child('a', 'Maya', { ...failing, needsHelp: true })
    set({ students: [maya, child('b', 'Ben', failing), zed] })
    expect(shown.needs.name).toBe('Maya')
  })

  it('a child who needs him less than before does not take the key', async () => {
    const maya = child('a', 'Maya', { ...failing, needsHelp: true })
    const zed = child('c', 'Zed', { needsHelp: true })
    set({ students: [zed, maya, child('b', 'Ben', failing)] })
    await press('needs.next')
    await press('needs.next')
    expect(shown.needs.name).toBe('Ben')
    set({ students: [zed, child('a', 'Maya', failing), child('b', 'Ben', failing)] })
    expect(shown.needs.name).toBe('Ben')
  })

  it('tells two children with one first name apart, whoever needs him', () => {
    set({
      students: [
        child('z', 'maya', { joinedAt: 5, needsHelp: true }),
        child('a', 'Maya Smith', { joinedAt: 2 }),
      ],
    })
    expect(shown.needs.name).toBe('maya 2')
  })

  it('a child who left while failing does not need him; one who asked for help still does', () => {
    set({ students: [child('b', 'Ben', { ...failing, online: false }), child('a', 'Maya')] })
    expect(shown.counts.needs).toBe(0)
    set({ students: [child('b', 'Ben', { needsHelp: true, online: false }), child('a', 'Maya')] })
    expect(shown.needs.name).toBe('Ben')
  })
})

describe('no names', () => {
  beforeEach(() =>
    set({
      students: [child('a', 'Maya', { needsHelp: true })],
      suggestions: [badge('a', 'bug_hunter')],
    })
  )

  it.each([
    ['a recording is running', { recording: true }],
    ['first names are switched off', { names: false }],
  ])('while %s: numbers only, and badges stay shut', async (_, more) => {
    await press('badges.open')
    expect(shown.badge.name).toBe('Maya')
    set(more)
    expect(JSON.stringify(shown)).not.toContain('Maya')
    expect(shown).not.toHaveProperty('needs')
    expect(shown).not.toHaveProperty('badge')
    expect(shown.counts).toMatchObject({ needs: 1, badges: 1 })
    expect((await press('badges.open')).ok).toBe(false)
    expect((await press('badges.award', 'b1')).ok).toBe(false)
    expect(actions.decideBadge).not.toHaveBeenCalled()
  })

  it('goes 10 minutes after the last child leaves, and comes back with them', () => {
    set({ students: [child('a', 'Maya', { needsHelp: true, online: false })] })
    vi.advanceTimersByTime(9 * MINUTE)
    expect(shown.needs.name).toBe('Maya')
    vi.advanceTimersByTime(MINUTE + 1000)
    expect(shown).not.toHaveProperty('needs')
    set({ students: [child('a', 'Maya', { needsHelp: true })] })
    expect(shown.needs.name).toBe('Maya')
  })
})

describe('moving the class', () => {
  it('Next and Back call what the screen calls, once however often they are pressed', async () => {
    setSession({ currentTaskId: 't1' })
    set({ nextTaskId: 't2' })
    let finish
    actions.moveTo.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const first = press('task.next', '1')
    expect((await press('task.next', '1')).ok).toBe(false)
    finish(true)
    expect(await first).toMatchObject({ ok: true })
    expect(actions.moveTo).toHaveBeenCalledTimes(1)
    expect(actions.moveTo.mock.calls[0][0]).toBe('t2')
  })

  it('a press made on another task does nothing', async () => {
    expect(await press('task.next', '1')).toEqual({ ok: false, say: 'CLASS HAS MOVED' })
    expect(actions.moveTo).not.toHaveBeenCalled()
  })

  it('asks on the key before skipping a must-see task', async () => {
    set({ nextTaskId: 't4' }) // t3 is optional and skipped
    await press('task.next', '2')
    expect(shown.asking).toBe('mustSee')
    expect(actions.moveTo).not.toHaveBeenCalled()
    await press('task.next', '2') // he had not seen the question yet
    expect(actions.moveTo).not.toHaveBeenCalled()
    await press('task.next', '2 mustSee')
    expect(actions.moveTo).toHaveBeenCalledWith('t4', { skipMustSeeCheck: true })
    expect(shown).not.toHaveProperty('asking')
  })

  it('forgets the question after 10 seconds', async () => {
    set({ nextTaskId: 't4' })
    await press('task.next', '2')
    vi.advanceTimersByTime(10_500)
    expect(shown).not.toHaveProperty('asking')
    await press('task.next', '2 mustSee')
    expect(actions.moveTo).not.toHaveBeenCalled()
    expect(shown.asking).toBe('mustSee')
  })

  it('has nowhere to go in the sandbox, before the start or at either end', async () => {
    set({ inSandbox: true })
    expect(shown).not.toHaveProperty('next')
    expect((await press('task.next', '2')).ok).toBe(false)
    set({ inSandbox: false, nextTaskId: null })
    setSession({ currentTaskId: 't4' })
    expect((await press('task.next', '4')).ok).toBe(false)
    setSession({ state: 'waiting', currentTaskId: 't1' })
    set({ nextTaskId: 't2' })
    expect((await press('task.next', '1')).ok).toBe(false)
    expect(actions.moveTo).not.toHaveBeenCalled()
  })

  it('says so when the class did not move', async () => {
    actions.moveTo.mockRejectedValue(new Error('offline'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await press('task.back', '2')).toEqual({ ok: false, say: 'DID NOT WORK' })
  })
})

describe('Go Live', () => {
  const live = (more) => setSession({ teacherLive: { active: true, source: 'teacher', ...more } })

  it('is started by the presentation window, and never without one', async () => {
    await press('live.start')
    expect(input.askWindow).toHaveBeenCalledWith({ do: 'live.start', taskId: 't2' })
    set({ windowOpen: false })
    expect(shown.live).toBe('noWindow')
    expect(await press('live.start')).toEqual({ ok: false, say: 'OPEN THE PRESENTATION FIRST' })
    expect(input.askWindow).toHaveBeenCalledTimes(1)
  })

  it('a late start or stop never does the opposite', async () => {
    await press('live.stop')
    expect(actions.setTeacherLive).not.toHaveBeenCalled()
    live({ publisher: 'presentation' })
    expect(shown.live).toBe('on')
    await press('live.start')
    expect(input.askWindow).not.toHaveBeenCalled()
    await press('live.stop')
    expect(actions.setTeacherLive).toHaveBeenCalledWith(null)
  })

  it("leaves a child's live work alone", async () => {
    live({ source: 'student' })
    expect(shown.live).toBe('child')
    expect((await press('live.start')).ok).toBe(false)
    expect((await press('live.stop')).ok).toBe(false)
    expect(actions.setTeacherLive).not.toHaveBeenCalled()
  })

  it('moves through the presentation window while it is live, so the live goes on', async () => {
    live({ publisher: 'presentation' })
    await press('task.next', '2')
    expect(input.askWindow).toHaveBeenCalledWith({ do: 'task.next', taskId: 't2' })
    expect(actions.moveTo).not.toHaveBeenCalled()
    live({ publisher: 'dashboard' }) // the tutor view's own live follows the tutor view
    await press('task.next', '2')
    expect(actions.moveTo).toHaveBeenCalledTimes(1)
  })
})

describe('countdown and nudge', () => {
  it('starts 2 minutes, adds one, clears; starting again is not adding', async () => {
    await press('countdown.add')
    expect(actions.addClassCountdownTime).not.toHaveBeenCalled()
    await press('countdown.start')
    expect(actions.startClassCountdown).toHaveBeenCalledWith(2 * MINUTE)
    setSession({ classCountdown: { startedAt: 1, endsAt: 120_001, durationMs: 120_000 } })
    expect(shown.countdownEndsAt).toBe(120_001)
    await press('countdown.start')
    expect(actions.startClassCountdown).toHaveBeenCalledTimes(1)
    await press('countdown.add')
    expect(actions.addClassCountdownTime).toHaveBeenCalledWith(MINUTE)
    await press('countdown.clear')
    expect(actions.clearClassCountdown).toHaveBeenCalledTimes(1)
  })

  it('nudges only when someone is away', async () => {
    expect((await press('nudge')).ok).toBe(false)
    set({ students: [child('a', 'Maya', { windowFocused: false })] })
    expect(shown.counts.away).toBe(1)
    expect(await press('nudge')).toEqual({ ok: true, say: 'NUDGED' })
    expect(actions.nudgeAwayStudents).toHaveBeenCalledTimes(1)
  })
})

describe('giving badges', () => {
  const list = [badge('a', 'bug_hunter'), badge('b', 'bug_hunter')]
  beforeEach(() => set({ suggestions: list }))

  it('shows the badge and the child, awards that one, then the next, then shuts', async () => {
    expect(shown).not.toHaveProperty('badge')
    await press('badges.open')
    expect(shown.badge).toMatchObject({ name: 'Maya' })
    expect(shown.badge.title).toBeTruthy()
    const first = shown.badge.ref
    vi.advanceTimersByTime(1100)
    await press('badges.award', first)
    expect(actions.decideBadge).toHaveBeenCalledWith('a', 'bug_hunter', {
      status: 'awarded',
      source: 'rule',
      reason: 'Fixed it',
      taskId: 't2',
      announce: true,
      bulkId: null,
    })
    expect(shown.badge.name).toBe('Ben')
    expect(shown.badge.ref).not.toBe(first)
    vi.advanceTimersByTime(1100)
    expect((await press('badges.award', first)).ok).toBe(false) // not the one on the key
    await press('badges.notNow', shown.badge.ref)
    expect(shown).not.toHaveProperty('badge')
    expect(actions.decideBadge).toHaveBeenCalledTimes(1)
    expect(shown.counts.badges).toBe(1) // Ben's stays in the list
  })

  it('tells the class only if Announce is still ticked for that one on screen', async () => {
    set({ announceOff: new Set(['a:bug_hunter']) })
    await press('badges.open')
    vi.advanceTimersByTime(1100)
    await press('badges.award', shown.badge.ref)
    vi.advanceTimersByTime(1100)
    await press('badges.award', shown.badge.ref)
    expect(actions.decideBadge.mock.calls.map(([who, , { announce }]) => [who, announce])).toEqual([
      ['a', false],
      ['b', true],
    ])
  })

  it('a second press within a second does not give the next one', async () => {
    await press('badges.open')
    vi.advanceTimersByTime(1100)
    await press('badges.award', shown.badge.ref)
    vi.advanceTimersByTime(500)
    expect((await press('badges.award', shown.badge.ref)).ok).toBe(false)
    expect(actions.decideBadge).toHaveBeenCalledTimes(1)
  })

  it('shuts by itself after 20 seconds, or on another press of the badge key', async () => {
    await press('badges.open')
    vi.advanceTimersByTime(20_500)
    expect(shown).not.toHaveProperty('badge')
    await press('badges.open')
    await press('badges.close')
    expect(shown).not.toHaveProperty('badge')
  })

  it('a suggestion that goes while it is on the key gives nothing', async () => {
    await press('badges.open')
    const { ref } = shown.badge
    vi.advanceTimersByTime(1100)
    set({ suggestions: [list[1]] })
    expect((await press('badges.award', ref)).ok).toBe(false)
    expect(actions.decideBadge).not.toHaveBeenCalled()
  })

  it('says when it was not saved, and keeps it in the list', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    actions.decideBadge.mockRejectedValue(new Error('offline'))
    await press('badges.open')
    vi.advanceTimersByTime(1100)
    expect(await press('badges.award', shown.badge.ref)).toEqual({ ok: false, say: 'DID NOT WORK' })
    expect(shown.counts.badges).toBe(2)
  })
})

it('a command that is not one of the class keys does nothing', async () => {
  expect((await press('session.end')).ok).toBe(false)
  expect((await press('constructor')).ok).toBe(false)
})

describe('recording the class', () => {
  const recorder = (is, more) => ({
    state: { saved: true, linked: true, busy: false, output: is ? 'on' : 'off', problem: null },
    rec: is && {
      startedAt: 900_000,
      pauses: is === 'explain' ? [] : [{ at: 960_000, until: null }],
      marks: [{ at: 960_000, taskId: 't2', is }],
    },
    startClass: vi.fn(),
    record: vi.fn(),
    pause: vi.fn(),
    yourGo: vi.fn(),
    ...more,
  })
  const paused = (is, more) =>
    recorder(is, { state: { ...recorder(is).state, output: 'paused' }, ...more })

  it('is not on the keys of a tutor who never linked OBS', async () => {
    expect(shown).not.toHaveProperty('obs')
    expect(await press('rec.start')).toMatchObject({ ok: false, say: 'OBS IS NOT LINKED' })
  })

  it('starts the class, then one press a task', async () => {
    const waiting = recorder(null)
    set({ recorder: waiting, session: { ...input.session, state: 'waiting' } })
    expect(shown).toMatchObject({ obs: 'on', rec: { state: 'off' } })
    await press('rec.start')
    expect(waiting.startClass).toHaveBeenCalledOnce()

    const going = recorder('explain')
    set({ recorder: going, recording: true, session: { ...input.session, state: 'active' } })
    expect(shown.rec).toEqual({ state: 'on', since: 900_000 })
    expect(shown).not.toHaveProperty('needs')
    await press('go')
    expect(going.yourGo).toHaveBeenCalledOnce()
    expect(await press('rec.start')).toMatchObject({ ok: false })
    expect(going.record).not.toHaveBeenCalled()
  })

  it('says why it is paused, and never records a child’s work from a press', async () => {
    set({ recording: true, recorder: paused('theirGo') })
    expect(shown).toMatchObject({ canPause: true, rec: { state: 'paused', ms: 60_000 } })
    expect(shown.rec).not.toHaveProperty('since')
    set({ recorder: paused('paused') })
    expect(shown.rec).toEqual({ state: 'paused', ms: 60_000, since: 960_000 })
    const child = paused('childWork')
    set({ recorder: child })
    expect(shown.canPause).toBe(false)
    expect(await press('rec.resume')).toMatchObject({ ok: false })
    expect(child.record).not.toHaveBeenCalled()
  })

  it('says CHECK OBS when it is on the wrong scene or the link dropped', () => {
    set({ recorder: recorder(null, { wrongScene: true }) })
    expect(shown.obs).toBe('problem')
    const lost = recorder('explain')
    set({ recording: true, recorder: { ...lost, state: { ...lost.state, linked: false } } })
    expect(shown.obs).toBe('problem')
    expect(shown.rec.state).not.toBe('off') // so no name can be on a key
  })
})
