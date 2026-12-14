// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
  buildLessonCheckRecord,
  checkAllLessons,
  plainFailure,
  plainUnchecked,
} from './lesson-checks.mjs'
import { buildReadyReport, judgeTask, planTask, validateAsPublished } from './lesson-ready.mjs'
import { getLessonCheckState, lessonFingerprint } from '../src/shared/lessonCheck.js'

// The lesson check badge's records, built from real `lessons ready` reports (planTask and
// judgeTask with made-up run results), so every failure the checker emits gets tutor words.

const done = (verdict, extra = {}) => ({ status: 'done', verdict, hintShown: null, ...extra })
const printTask = (id, title = 'Say hello') => ({
  id,
  title,
  instructions: 'Print hello.',
  starterCode: '# print hello here\n',
  codeStages: [
    { role: 'starter', label: 'Starter', code: '# print hello here\n' },
    { role: 'complete', label: 'Complete', code: 'print("hello")\n' },
  ],
  check: { type: 'output', operator: 'contains', value: 'hello', hint: 'Print the word hello.' },
})
const lessonOf = (tasks, extra = {}) => ({
  id: 'counting-comets',
  type: 'python',
  title: 'Counting Comets',
  description: 'Count with loops.',
  version: 4,
  tasks,
  ...extra,
})
const ASSETS_OK = { status: 'pass', checked: 0, broken: [], notChecked: [] }
const report = (lesson, tasks, assets = ASSETS_OK) =>
  buildReadyReport({ lesson, validation: validateAsPublished(lesson), assets, tasks })
const judged = (lesson, task, results) => judgeTask(planTask(lesson, task), results)
const passing = {
  starter: done('failed', { hintShown: 'Print the word hello.' }),
  complete: done('passed'),
}

describe('plain tutor words for every failure the checker emits', () => {
  const lesson = lessonOf([printTask(1)])
  const failing = (task) => task.checks.filter((c) => c.status === 'fail')

  it('the finished answer marked wrong, with what the child would see', () => {
    const task = judged(lesson, printTask(1), {
      starter: done('failed'),
      complete: done('failed', { hintShown: 'Use a for loop to count.' }),
    })
    expect(plainFailure(failing(task)[0], task)).toEqual({
      reason:
        'The finished answer is marked wrong, so a child who gets it right still cannot pass.',
      childSees: 'Use a for loop to count.',
    })
  })

  it('a starter that already passes (code and blocks)', () => {
    const task = judged(lesson, printTask(1), { starter: done('passed'), complete: done('passed') })
    expect(plainFailure(failing(task)[0], task).reason).toBe(
      'The starting code already passes, so a child could finish without changing anything.'
    )
    expect(
      plainFailure({ name: 'starter does not pass', detail: 'x' }, { method: 'blocks' }).reason
    ).toMatch(/^The starting blocks already pass/)
  })

  it('a help step that hands over the answer', () => {
    const withSupport = {
      ...printTask(1),
      codeStages: [
        ...printTask(1).codeStages,
        { role: 'support', label: 'Nearly there', code: 'print("hello")\n' },
      ],
    }
    const task = judged(lesson, withSupport, { ...passing, 'support:2': done('passed') })
    expect(plainFailure(failing(task)[0], task).reason).toBe(
      'The help step "Nearly there" already passes, so showing it gives the child the answer.'
    )
    expect(plainFailure({ name: 'support:Hint does not pass', detail: '' }).reason).toMatch(
      /help step "Hint"/
    )
  })

  it('set-up code that breaks', () => {
    const withSetup = { ...printTask(1), setupCode: 'x = (\n' }
    const broken = done('failed', { setupError: true })
    const task = judged(lesson, withSetup, { starter: broken, complete: broken })
    const setup = failing(task).find((c) => c.name === 'setup runs clean')
    expect(plainFailure(setup, task).reason).toMatch(/hidden set-up code stops with an error/)
  })

  it('quizzes: own answer wrong, blank passes, gaps missing, marking stopped', () => {
    const cases = [
      [{ name: 'model answer passes', detail: '' }, /quiz's own answer is marked wrong/],
      [{ name: 'blank answer does not pass', detail: '' }, /blank answer already passes/],
      [{ name: 'every blank has a gap', detail: '' }, /more blanks than gaps/],
      [{ name: 'model answer passes', detail: 'grading stopped: boom' }, /could not be marked/],
    ]
    for (const [check, words] of cases) expect(plainFailure(check).reason).toMatch(words)
  })

  it('activities: already passed untouched, own answer wrong, marking stopped', () => {
    const activity = { format: 'activity', method: 'grade' }
    const cases = [
      [{ name: 'untouched activity does not pass' }, /already passes before the child/],
      [{ name: 'model answer passes', detail: '' }, /activity's own answer is marked wrong/],
      [{ name: 'model answer passes', detail: 'grading stopped: x' }, /activity could not be/],
    ]
    for (const [check, words] of cases) {
      expect(plainFailure(check, activity).reason).toMatch(words)
    }
  })

  it('arrangements, errors, broken blocks and the run-and-read starter', () => {
    const cases = [
      [{ name: 'start arrangement does not pass' }, /already start in a passing arrangement/],
      [{ name: 'model arrangement passes' }, /finished answer is marked wrong/],
      [{ name: 'model arrangement runs without an error' }, /model arrangement stops/],
      [{ name: 'complete code runs without an error' }, /finished code stops with an error/],
      [{ name: 'complete blocks pass', detail: 'the complete blocks fail' }, /marked wrong/],
      [{ name: 'starter does not pass', detail: 'blocks are not valid JSON (x)' }, /broken/],
      [{ name: 'starter passes (run and read)' }, /should pass when run/],
      [{ name: 'something new', detail: 'odd' }, /^A check failed\. /],
    ]
    for (const [check, words] of cases) expect(plainFailure(check).reason).toMatch(words)
  })

  it('why a task was not tried', () => {
    expect(
      plainUnchecked({
        reason: 'electronics tasks are not run by lessons ready yet',
        module: 'electronics',
      })
    ).toEqual({
      reason: 'the checker cannot try this kind of task yet',
      module: 'electronics',
    })
    expect(plainUnchecked({ reason: 'Python tests (Run Tests) are not run yet' }).reason).toBe(
      'the checker cannot press Run Tests yet'
    )
    const marked = {
      ...printTask(1),
      showVariables: { mode: 'predict', predict: ['x'] },
      check: [{ type: 'variables_predicted' }],
    }
    expect(plainUnchecked(judged(lesson, marked, {})).reason).toBe(
      "the checks mark the child's predictions, which the checker cannot make"
    )
    const submitted = {
      ...printTask(1),
      interactionMode: 'submit',
      check: { type: 'run_attempted' },
    }
    expect(plainUnchecked(judged(lesson, submitted, {})).reason).toContain(
      'Submit does not run the code, so the checker cannot tell whether it runs without an error'
    )
    const slow = 'the run could not be made: the run did not finish within 180 seconds'
    expect(plainUnchecked({ reason: slow }).reason).toBe(
      'the code was still running after 3 minutes'
    )
    const nudge = {
      ...printTask(1),
      feedbackChecks: [{ type: 'code', operator: 'contains', value: 'while', hint: 'No loop.' }],
    }
    expect(plainUnchecked(judged(lesson, nudge, passing)).reason).toBe(
      "a hint never showed in the checker's runs"
    )
    const asks = { ...printTask(1), codeStages: [{ role: 'complete', code: 'input()\n' }] }
    expect(plainUnchecked(judged(lesson, asks, {})).reason).toMatch(/type something/)
  })

  it('never shows tutors raw technical text', () => {
    const made = (why) => ({ reason: `the run could not be made: ${why}` })
    expect(plainUnchecked(made('the run did not finish within 60 seconds')).reason).toBe(
      'the code was still running after a minute'
    )
    expect(plainUnchecked(made('the turtle was still drawing after 2 minutes')).reason).toBe(
      'the turtle was still drawing after 2 minutes'
    )
    expect(
      plainUnchecked(made('the run asked input() question 2, but 1 answer(s) were given')).reason
    ).toMatch(/type something/)
    // Anything new gets plain words, never the raw text.
    const odd = plainUnchecked(
      made('locator.click: Target page, context or browser has been closed')
    )
    expect(odd.reason).toBe('the checker could not try it')
    expect(plainUnchecked({ reason: 'TypeError: x is undefined' }).reason).toBe(
      'the checker could not try it'
    )
    expect(
      plainFailure({ name: 'something new', detail: 'Traceback (most recent call last)' })
    ).toEqual({ reason: 'A check failed. Preview the task to see what goes wrong.' })
  })
})

describe('buildLessonCheckRecord', () => {
  it('records a failed task by number with tutor words, and what was not tried', () => {
    const tasks = [printTask(1), printTask(2), printTask(3, 'Count to ten')]
    const lesson = lessonOf(tasks)
    const judgedTasks = [
      judged(lesson, tasks[0], passing),
      judged(lesson, tasks[1], passing),
      judged(lesson, tasks[2], {
        starter: done('failed'),
        complete: done('failed', { hintShown: 'Use a for loop to count.' }),
      }),
      {
        id: 4,
        title: 'Wire the lamp',
        module: 'electronics',
        status: 'not_checked',
        reason: 'electronics tasks are not run by lessons ready yet',
        checks: [],
        hints: [],
      },
    ]
    const record = buildLessonCheckRecord(lesson, report(lesson, judgedTasks), { now: 1000 })
    expect(record).toMatchObject({
      lessonId: 'counting-comets',
      result: 'not_ready',
      checkedAt: 1000,
      fingerprint: lessonFingerprint(lesson),
      lessonVersion: 4,
      taskCount: 4,
      passedCount: 2,
      checker: 'lessons ready-all',
      failed: [
        {
          taskId: 3,
          taskNumber: 3,
          title: 'Count to ten',
          childSees: 'Use a for loop to count.',
          reason: expect.stringMatching(/finished answer is marked wrong/),
        },
      ],
      unchecked: [{ taskId: 4, taskNumber: 4, title: 'Wire the lamp', module: 'electronics' }],
    })
    // Firestore (Admin SDK) refuses undefined values.
    expect(JSON.stringify(record)).toBe(JSON.stringify(JSON.parse(JSON.stringify(record))))
    expect(Object.values(record.failed[0])).not.toContain(undefined)
    // And Admin shows it as red: "1 task failed".
    expect(getLessonCheckState(lesson, record)).toMatchObject({
      kind: 'failed',
      reason: '1 task failed',
    })
  })

  it('never counts an activity as passed: its marking is checked, playing it is by hand', () => {
    const keys = {
      id: 1,
      title: 'Find the keys',
      taskType: 'activity',
      activityType: 'keyboard',
      mode: 'find_key',
      items: [{ id: 'k', key: 'a' }],
    }
    const lesson = lessonOf([keys])
    const record = buildLessonCheckRecord(lesson, report(lesson, [judged(lesson, keys, {})]))
    expect(record).toMatchObject({
      result: 'not_fully_checked',
      passedCount: 0,
      failed: [],
      unchecked: [
        {
          taskId: 1,
          reason: 'the checker marked its model answer but cannot play the activity itself',
        },
      ],
    })
    expect(getLessonCheckState(lesson, record)).toMatchObject({ kind: 'byHand' })
  })

  it('names non-task problems: a validation error and a broken picture', () => {
    const lesson = lessonOf([printTask(1)], { title: '' })
    const assets = {
      status: 'fail',
      checked: 2,
      broken: [
        { url: 'https://x.test/a.png', where: ['task 1 instructions'], status: 404 },
        { url: 'https://x.test/b.png', where: ['description'], status: 404 },
      ],
      notChecked: [],
    }
    const record = buildLessonCheckRecord(
      lesson,
      report(lesson, [judged(lesson, printTask(1), passing)], assets)
    )
    expect(record.failed).toEqual([
      expect.objectContaining({
        taskId: null,
        short: 'a set-up problem',
        reason: expect.stringMatching(/^The lesson has a set-up problem: /),
      }),
      expect.objectContaining({ taskId: null, short: 'a picture does not load' }),
      expect.objectContaining({
        taskId: 1,
        taskNumber: 1,
        reason: 'A picture or file in this task does not load.',
      }),
    ])
  })

  it('keeps what the child sees when a task has a broken picture and a failed check', () => {
    const lesson = lessonOf([printTask(1)])
    const assets = {
      status: 'fail',
      checked: 1,
      broken: [{ url: 'https://x.test/a.png', where: ['task 1 instructions'], status: 404 }],
      notChecked: [],
    }
    const task = judged(lesson, printTask(1), {
      starter: done('failed'),
      complete: done('failed', { hintShown: 'Use a for loop to count.' }),
    })
    const record = buildLessonCheckRecord(lesson, report(lesson, [task], assets))
    expect(record.failed).toEqual([
      expect.objectContaining({
        taskId: 1,
        childSees: 'Use a for loop to count.',
        reason: expect.stringMatching(/marked wrong.*picture or file in this task does not load/),
      }),
    ])
  })

  it('never counts a task listed as failed among the passed ones', () => {
    const lesson = lessonOf([printTask(1), printTask(2)])
    const assets = {
      status: 'fail',
      checked: 1,
      broken: [{ url: 'https://x.test/a.png', where: ['task 2 instructions'], status: 404 }],
      notChecked: [],
    }
    const tasks = lesson.tasks.map((t) => judged(lesson, t, passing))
    const record = buildLessonCheckRecord(lesson, report(lesson, tasks, assets))
    expect(record.failed.map((f) => f.taskId)).toEqual([2])
    expect(record.passedCount).toBe(1)
  })

  it('records a partly checked lesson as passed with tasks to try', () => {
    const lesson = lessonOf([printTask(1), printTask(2)])
    const notRun = { status: 'not_checked', reason: 'not run (--no-run)' }
    const tasks = [
      judged(lesson, lesson.tasks[0], passing),
      judged(lesson, lesson.tasks[1], { starter: notRun, complete: notRun }),
    ]
    const record = buildLessonCheckRecord(lesson, report(lesson, tasks))
    expect(record.result).toBe('not_fully_checked')
    expect(getLessonCheckState(lesson, record)).toMatchObject({
      kind: 'partly',
      reason: '1 task to try yourself',
    })
    expect(record.unchecked).toEqual([
      expect.objectContaining({ taskId: 2, reason: "the checker's run did not finish" }),
    ])
  })
})

describe('checkAllLessons', () => {
  const lessons = [
    lessonOf([printTask(1)], { id: 'a' }),
    lessonOf([printTask(1)], { id: 'b', draft: true }),
    lessonOf([printTask(1)], { id: 'c' }),
  ]
  const runReady = vi.fn(async (lesson) => {
    if (lesson.id === 'c') throw new Error('browser closed')
    return report(lesson, [judged(lesson, lesson.tasks[0], passing)])
  })
  const makeStore = (ids = []) => ({
    listIds: vi.fn(async () => ids),
    set: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    mark: vi.fn(async () => {}),
  })

  it('is a dry run by default: checks, prints the records, writes and removes nothing', async () => {
    const store = makeStore(['a', 'gone'])
    const out = await checkAllLessons({ lessons, runReady, store, now: () => 5 })
    expect(out.dryRun).toBe(true)
    expect(store.set).not.toHaveBeenCalled()
    expect(store.remove).not.toHaveBeenCalled()
    expect(out.checked).toEqual([
      expect.objectContaining({ lessonId: 'a', result: 'ready', record: expect.any(Object) }),
    ])
    expect(out.skippedDrafts).toEqual(['b'])
    expect(out.errors).toEqual([{ lessonId: 'c', error: 'browser closed' }])
    expect(out.removed).toEqual(['gone'])
  })

  it('--write stores each record and removes records of deleted lessons only', async () => {
    const store = makeStore(['a', 'b', 'gone'])
    const out = await checkAllLessons({ lessons, runReady, store, write: true, now: () => 5 })
    expect(store.set).toHaveBeenCalledTimes(1)
    expect(store.set).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ lessonId: 'a', checkedAt: 5 })
    )
    // A crashed check keeps the old record (its fingerprint still guards it).
    expect(store.set).not.toHaveBeenCalledWith('c', expect.anything())
    expect(store.remove.mock.calls).toEqual([['gone']])
    expect(out.removed).toEqual(['gone'])
  })

  it('checks drafts only when asked, and never removes anything with --only', async () => {
    const store = makeStore(['gone'])
    const out = await checkAllLessons({
      lessons,
      runReady,
      store,
      write: true,
      includeDrafts: true,
      only: ['b'],
    })
    expect(store.set).toHaveBeenCalledWith('b', expect.any(Object))
    expect(store.listIds).not.toHaveBeenCalled()
    expect(out.removed).toEqual([])
  })

  it('a broken run (site down, no Run button) is an error and keeps the old record', async () => {
    const lesson = lessonOf([printTask(1), printTask(2)], { id: 'a' })
    const broke = {
      status: 'not_checked',
      reason: 'the run could not be made: could not find the Run button',
    }
    const brokenRuns = async (l) =>
      report(l, [
        judged(l, l.tasks[0], passing),
        judged(l, l.tasks[1], { starter: broke, complete: broke }),
      ])
    const store = makeStore(['a'])
    const out = await checkAllLessons({
      lessons: [lesson],
      runReady: brokenRuns,
      store,
      write: true,
    })
    expect(store.set).not.toHaveBeenCalled()
    expect(out.checked).toEqual([])
    expect(out.errors).toEqual([
      {
        lessonId: 'a',
        error: expect.stringMatching(/^the check could not finish: could not find the Run button/),
      },
    ])
    // A run the lesson itself stops (a loop that never ends) is a real result, written as usual.
    const slow = {
      status: 'not_checked',
      reason: 'the run could not be made: the run did not finish within 60 seconds',
    }
    const slowRuns = async (l) =>
      report(l, [
        judged(l, l.tasks[0], passing),
        judged(l, l.tasks[1], { starter: slow, complete: slow }),
      ])
    const out2 = await checkAllLessons({
      lessons: [lesson],
      runReady: slowRuns,
      store,
      write: true,
    })
    expect(out2.errors).toEqual([])
    expect(store.set).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ result: 'not_fully_checked' })
    )
  })

  it('a network failure fetching pictures is an error, never a red "picture does not load"', async () => {
    const lesson = lessonOf([printTask(1)], { id: 'a' })
    const offline = {
      status: 'fail',
      checked: 1,
      broken: [
        { url: 'https://x.test/a.png', where: ['task 1 instructions'], error: 'fetch failed' },
      ],
      notChecked: [],
    }
    const store = makeStore(['a'])
    const out = await checkAllLessons({
      lessons: [lesson],
      runReady: async (l) => report(l, [judged(l, l.tasks[0], passing)], offline),
      store,
      write: true,
    })
    expect(store.set).not.toHaveBeenCalled()
    expect(out.errors).toEqual([
      { lessonId: 'a', error: expect.stringMatching(/could not reach https:\/\/x\.test\/a\.png/) },
    ])
  })

  it('refuses --write with --no-run or --no-assets', async () => {
    const store = makeStore()
    for (const skipped of [['--no-run'], ['--no-assets']]) {
      await expect(
        checkAllLessons({ lessons, runReady, store, write: true, skipped })
      ).rejects.toThrow(/--write cannot be used with --no-/)
    }
    expect(store.set).not.toHaveBeenCalled()
    // A dry run may skip them.
    await expect(
      checkAllLessons({ lessons, runReady, store, skipped: ['--no-run'] })
    ).resolves.toMatchObject({ dryRun: true })
  })
})

// Second review: the badge never shows better or worse than what was proven.
describe('never better or worse than proven', () => {
  const store = () => ({
    listIds: vi.fn(async () => []),
    set: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    mark: vi.fn(async () => {}),
  })
  const pictures = (...statuses) => ({
    status: 'fail',
    checked: statuses.length,
    broken: statuses.map((status, i) => ({
      url: `https://x.test/${i}.png`,
      where: ['task 1 instructions'],
      status,
    })),
    notChecked: [],
  })
  const runAll = (lessonsIn, runReady, s, extra = {}) =>
    checkAllLessons({ lessons: lessonsIn, runReady, store: s, write: true, now: () => 9, ...extra })

  it('a busy or failing picture server (408, 429, 5xx) is checker trouble; 404 stays a real failure', async () => {
    const lesson = lessonOf([printTask(1)], { id: 'a' })
    for (const status of [408, 429, 500, 503]) {
      const s = store()
      const out = await runAll(
        [lesson],
        async (l) => report(l, [judged(l, l.tasks[0], passing)], pictures(status)),
        s
      )
      expect(s.set).not.toHaveBeenCalled()
      expect(out.errors).toEqual([{ lessonId: 'a', error: expect.stringMatching(/could not/) }])
    }
    const s = store()
    await runAll(
      [lesson],
      async (l) => report(l, [judged(l, l.tasks[0], passing)], pictures(404)),
      s
    )
    expect(s.set).toHaveBeenCalledWith('a', expect.objectContaining({ result: 'not_ready' }))
  })

  it('marks the kept record when a check could not finish, so its old tick stops counting', async () => {
    const lesson = lessonOf([printTask(1)], { id: 'a' })
    const s = store()
    const out = await runAll(
      [lesson],
      async () => {
        throw new Error('browser closed')
      },
      s
    )
    expect(out.errors).toEqual([{ lessonId: 'a', error: 'browser closed' }])
    expect(s.set).not.toHaveBeenCalled()
    expect(s.mark).toHaveBeenCalledWith('a', { at: 9, error: 'browser closed' })
    // A kept tick with a newer unfinished attempt is amber, never a tick.
    const kept = buildLessonCheckRecord(
      lesson,
      report(lesson, [judged(lesson, lesson.tasks[0], passing)]),
      { now: 5 }
    )
    expect(getLessonCheckState(lesson, { ...kept, attempt: { at: 9, error: 'x' } })).toMatchObject({
      kind: 'unfinished',
      flagged: true,
      reason: 'the last check could not finish',
    })
    // A dry run marks nothing.
    const dry = store()
    await runAll([lesson], async () => Promise.reject(new Error('x')), dry, { write: false })
    expect(dry.mark).not.toHaveBeenCalled()
  })

  it('writes a confirmed failure even when another run in the lesson could not be made', async () => {
    const lesson = lessonOf([printTask(1), printTask(2)], { id: 'a' })
    const broke = { status: 'not_checked', reason: 'the run could not be made: browser closed' }
    const s = store()
    const out = await runAll(
      [lesson],
      async (l) =>
        report(
          l,
          [
            judged(l, l.tasks[0], { starter: done('failed'), complete: done('failed') }),
            judged(l, l.tasks[1], { starter: broke, complete: broke }),
          ],
          pictures(503)
        ),
      s
    )
    const record = s.set.mock.calls[0]?.[1]
    expect(record).toMatchObject({
      result: 'not_ready',
      failed: [expect.objectContaining({ taskId: 1 })],
      unchecked: [
        expect.objectContaining({ taskId: 2 }),
        expect.objectContaining({ taskId: null, reason: expect.stringMatching(/could not fetch/) }),
      ],
    })
    // The 503 picture is never a red "does not load".
    expect(JSON.stringify(record.failed)).not.toMatch(/does not load/)
    expect(out.errors).toEqual([{ lessonId: 'a', error: expect.stringMatching(/browser closed/) }])
  })

  it('no check result after any Run (the banner went missing) is checker trouble, never unflagged', async () => {
    const lesson = lessonOf([printTask(1), printTask(2)], { id: 'a' })
    const s = store()
    const out = await runAll(
      [lesson],
      async (l) =>
        report(
          l,
          l.tasks.map((t) => judged(l, t, { starter: done(null), complete: done(null) }))
        ),
      s
    )
    expect(s.set).not.toHaveBeenCalled()
    expect(out.errors).toEqual([{ lessonId: 'a', error: expect.stringMatching(/no check result/) }])
    // One task without a result among others with results is that task's own result.
    const s2 = store()
    await runAll(
      [lesson],
      async (l) =>
        report(l, [
          judged(l, l.tasks[0], passing),
          judged(l, l.tasks[1], { starter: done(null), complete: done(null) }),
        ]),
      s2
    )
    expect(s2.set).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ result: 'not_fully_checked' })
    )
  })

  it('names a carried-from task by its number, never its id', () => {
    const tasks = [printTask('intro'), { ...printTask('loop'), carryCodeFrom: 'intro' }]
    const lesson = lessonOf(tasks)
    const carried = {
      id: 'loop',
      title: 'Loop',
      status: 'not_checked',
      checks: [
        {
          name: 'starter does not pass',
          status: 'not_checked',
          reason: 'the starter is carried from task intro, which has no complete code',
        },
      ],
      hints: [],
    }
    const record = buildLessonCheckRecord(
      lesson,
      report(lesson, [judged(lesson, tasks[0], passing), carried])
    )
    expect(record.unchecked[0].reason).toBe(
      'the starting code comes from task 1, which has no finished code'
    )
  })

  it('an unknown --only id is an error', async () => {
    const out = await runAll([lessonOf([printTask(1)], { id: 'a' })], runReadyOk, store(), {
      only: ['a', 'nope'],
    })
    expect(out.errors).toEqual([{ lessonId: 'nope', error: 'no lesson has this id' }])
  })

  it('a cleanup error keeps the report', async () => {
    const s = store()
    s.listIds.mockRejectedValue(new Error('quota'))
    const out = await runAll([lessonOf([printTask(1)], { id: 'a' })], runReadyOk, s)
    expect(out.checked).toEqual([expect.objectContaining({ lessonId: 'a' })])
    expect(out.errors).toEqual([{ lessonId: null, error: expect.stringMatching(/quota/) }])
  })
})

const runReadyOk = async (l) => report(l, [judged(l, l.tasks[0], passing)])
