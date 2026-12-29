// Two ways a child's code was lost in a live class:
// A. In their own sandbox when the class moved on or ended: the sandbox code was saved over
//    their task work.
// B. Typing while a Run was still going (input(), a long program, a preview loading): the Run
//    saved the older code it started with, so a reload brought that back.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actAsync,
  actSync,
  fileKey,
  makeSession,
  readStored,
  renderStudentCodeState,
  taskKey,
} from '../../../test/studentCodeStateHarness'
import {
  arcadeLesson,
  circuitJson,
  circuitWith,
  desktopLesson,
  desktopWith,
  electronicsLesson,
  filesystemLesson,
  fsWith,
  htmlLesson,
  normalisedDesktopWith,
  pythonLesson,
  turtleLesson,
} from '../../../test/fixtures/studentCodeStateLessons'
import { getLessonModule } from '../../../modules/registry'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

afterEach(() => {
  vi.restoreAllMocks()
})

const open = (lesson) => renderStudentCodeState({ lesson, currentTaskId: 't1' })

// What useStudentPhase does, in order, when the class moves on or ends under a student.
function classMovesOn(h) {
  actSync(() => {
    h.result.current.autoCheckOnLeave()
    h.result.current.exitPersonalSandbox()
    h.result.current.saveCurrentWork()
    h.result.current.resetForTaskChange()
  })
}

const code = (value) => [
  (h) => h.result.current.handleCodeChange(value),
  () => readStored(taskKey('t1')).code,
  value,
]

const MODULES = [
  ['python', pythonLesson, code('mine = 1'), code('play = 1')],
  ['turtle', turtleLesson, code('forward(1)'), code('forward(2)')],
  ['arcade', arcadeLesson, code('mine = 1'), code('play = 1')],
  ['electronics', electronicsLesson, code(circuitJson('mine')), code(circuitJson('play'))],
  [
    'html',
    htmlLesson,
    ...['<p>mine</p>', '<p>play</p>'].map((value) => [
      (h) => h.result.current.handleFileChange('index.html', value),
      () => readStored(fileKey('t1', 'index.html')).content,
      value,
    ]),
  ],
  [
    'filesystem',
    filesystemLesson,
    ...['mine.txt', 'play.txt'].map((name) => [
      (h) => h.result.current.handleFsChange(fsWith(name)),
      () => readStored(taskKey('t1')).fs,
      fsWith(name),
    ]),
  ],
  [
    'desktop',
    desktopLesson,
    ...['mine.txt', 'play.txt'].map((name) => [
      (h) => h.result.current.handleDesktopChange(desktopWith(name)),
      () => readStored(taskKey('t1')).desktop,
      name === 'mine.txt' ? desktopWith(name) : normalisedDesktopWith(name),
    ]),
  ],
]

describe.each(MODULES)('personal sandbox, class moves on: %s', (type, lesson, mine, play) => {
  const [typeMine, stored, expected] = mine
  const [typePlay] = play

  function inSandbox() {
    const h = open(lesson())
    actSync(() => typeMine(h))
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    actSync(() => typePlay(h))
    return h
  }

  it('keeps the task work when the teacher moves to the next task', () => {
    const h = inSandbox()
    classMovesOn(h)
    expect(stored()).toEqual(expected)
  })

  it('keeps the task work when the class ends', () => {
    const h = inSandbox()
    classMovesOn(h)
    h.update({ phase: 'ended' })
    expect(stored()).toEqual(expected)
  })

  // HTML's tutor sandbox replaces the files with the tutor's (or the lesson's sandbox) ones, and
  // those are what a save then holds; never the child's own sandbox.
  it('never saves the child’s sandbox over the task when the teacher starts a sandbox', () => {
    const h = inSandbox()
    h.update({ phase: 'sandbox' })
    actSync(() => h.result.current.saveCurrentWork())
    if (type === 'html') expect(stored()).not.toBe('<p>play</p>')
    else expect(stored()).toEqual(expected)
  })
})

/** A runtime whose Run stays going until `finish` is called. */
function heldRun(type) {
  let finish
  vi.spyOn(getLessonModule(type).runtime, 'run').mockImplementation(() => {
    return new Promise((resolve) => {
      finish = resolve
    })
  })
  return {
    finish: (result = { status: 'success' }) => actAsync(() => finish(result)),
  }
}

async function startRun(h) {
  let done
  await actAsync(() => {
    done = h.result.current.handleRun()
  })
  return () => actAsync(() => done)
}

const watched = () => makeSession({ activeStudentView: ANON })
const lastRunCode = (h) => h.writers.writeStudentRun.mock.lastCall[1].code

describe.each([
  ['python', pythonLesson, 'a = 1', 'a = 2'],
  ['turtle', turtleLesson, 'forward(1)', 'forward(2)'],
  ['electronics', electronicsLesson, circuitJson('a'), circuitJson('b')],
])('typing while a Run is going: %s', (type, lesson, before, after) => {
  async function typeDuringRun(options = {}) {
    const run = heldRun(type)
    const h = renderStudentCodeState({ lesson: lesson(), currentTaskId: 't1', ...options })
    actSync(() => h.result.current.handleCodeChange(before))
    const settle = await startRun(h)
    actSync(() => h.result.current.handleCodeChange(after))
    return { h, run, settle }
  }

  it('saves the newer code, and the tutor sees it', async () => {
    const { h, run, settle } = await typeDuringRun({ session: watched() })
    await run.finish()
    await settle()
    expect(readStored(taskKey('t1')).code).toBe(after)
    expect(lastRunCode(h)).toBe(after)
  })

  it('still logs the attempt with the code that ran', async () => {
    const { h, run, settle } = await typeDuringRun()
    await run.finish()
    await settle()
    if (lesson().tasks[0].check) {
      expect(h.writers.logAttempt.mock.lastCall[2].submission).toBe(before)
    }
  })

  it('from the sandbox, a Run that ends after the class moved on leaves the task alone', async () => {
    const run = heldRun(type)
    const h = open(lesson())
    actSync(() => h.result.current.handleCodeChange(before))
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    actSync(() => h.result.current.handleCodeChange(after))
    const settle = await startRun(h)
    h.update({ phase: 'sandbox' })
    await run.finish()
    await settle()
    expect(readStored(taskKey('t1')).code).toBe(before)
  })
})

it('a stopped Run shows the tutor the newer code', async () => {
  const run = heldRun('python')
  const h = renderStudentCodeState({
    lesson: pythonLesson(),
    currentTaskId: 't1',
    session: watched(),
  })
  const settle = await startRun(h)
  actSync(() => h.result.current.handleCodeChange('a = 2'))
  await run.finish({ status: 'stopped' })
  await settle()
  expect(h.writers.writeStudentCode).toHaveBeenLastCalledWith(ANON, 'a = 2')
})

it('typing while an HTML preview loads: saves the newer file, and the tutor sees it', async () => {
  let loaded
  const runtime = getLessonModule('html').runtime
  vi.spyOn(runtime, 'waitForPreviewText').mockImplementation(
    () => new Promise((resolve) => (loaded = resolve))
  )
  const h = renderStudentCodeState({
    lesson: htmlLesson(),
    currentTaskId: 't1',
    session: watched(),
  })
  await actAsync(() => h.result.current.handleRun())
  actSync(() => h.result.current.handleFileChange('index.html', '<p>newer</p>'))
  await actAsync(() => loaded(''))
  expect(readStored(fileKey('t1', 'index.html')).content).toBe('<p>newer</p>')
  expect(h.writers.writeStudentRun.mock.lastCall[1].files['index.html']).toBe('<p>newer</p>')
})

it('a circuit the run rewrote is still saved', async () => {
  const run = heldRun('electronics')
  const h = open(electronicsLesson({ sandboxStarterCircuit: circuitWith('sandbox') }))
  const settle = await startRun(h)
  await run.finish({ status: 'success', updatedCode: circuitJson('run') })
  await settle()
  expect(readStored(taskKey('t1')).code).toBe(circuitJson('run'))
})

// ── A Run that began in the lesson and ends after a tutor's sandbox saves the code that ran ──

const pushed = (sandboxCode) => makeSession({ sandboxCode, sandboxCodePushedAt: 1 })

describe.each([
  ['python', pythonLesson, 'a = 1', 'tutor = 1', 'success'],
  ['turtle', turtleLesson, 'forward(1)', 'forward(9)', 'success'],
  ['electronics', electronicsLesson, circuitJson('a'), circuitJson('tutor'), 'success'],
  ['electronics', electronicsLesson, circuitJson('a'), circuitJson('tutor'), 'stopped'],
])('a Run ending after a tutor sandbox: %s', (type, lesson, mine, tutor, ...rest) => {
  const status = rest[0]
  it.each(['sandbox', 'lesson', 'ended'])(`saves what ran (${status}, then %s)`, async (phase) => {
    const run = heldRun(type)
    const h = open(lesson())
    actSync(() => h.result.current.handleCodeChange(mine))
    const settle = await startRun(h)
    h.update({ phase: 'sandbox', session: pushed(tutor) })
    if (phase !== 'sandbox') h.update({ phase, session: makeSession() })
    await run.finish({ status })
    await settle()
    expect(readStored(taskKey('t1')).code).toBe(mine)
  })
})

it('an HTML preview ending after a tutor sandbox saves the files it ran', async () => {
  let loaded
  vi.spyOn(getLessonModule('html').runtime, 'waitForPreviewText').mockImplementation(
    () => new Promise((resolve) => (loaded = resolve))
  )
  const h = open(htmlLesson())
  actSync(() => h.result.current.handleFileChange('index.html', '<p>mine</p>'))
  await actAsync(() => h.result.current.handleRun())
  const sandboxFiles = { index__dot__html: '<p>tutor</p>' }
  h.update({
    phase: 'sandbox',
    session: makeSession({ sandboxFiles, sandboxFilesUpdatedAt: 1 }),
  })
  await actAsync(() => loaded(''))
  expect(readStored(fileKey('t1', 'index.html')).content).toBe('<p>mine</p>')
})

const testedLesson = () => {
  const lesson = pythonLesson()
  lesson.tasks[0].tests = [{ id: 'a', check: { type: 'output_contains', value: 'x' } }]
  return lesson
}

async function startTests(h) {
  let done
  await actAsync(() => {
    done = h.result.current.handleRunTests()
  })
  return () => actAsync(() => done)
}

it('Run Tests ending after a tutor sandbox saves the code it tested', async () => {
  const run = heldRun('python')
  const h = open(testedLesson())
  actSync(() => h.result.current.handleCodeChange('a = 1'))
  const settle = await startTests(h)
  h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
  await run.finish()
  await settle()
  expect(readStored(taskKey('t1')).code).toBe('a = 1')
})

it('typing while Run Tests is going: saves the newer code, logs the code that ran', async () => {
  const run = heldRun('python')
  const h = renderStudentCodeState({
    lesson: testedLesson(),
    currentTaskId: 't1',
    session: watched(),
  })
  actSync(() => h.result.current.handleCodeChange('a = 1'))
  const settle = await startTests(h)
  actSync(() => h.result.current.handleCodeChange('a = 2'))
  await run.finish()
  await settle()
  expect(readStored(taskKey('t1')).code).toBe('a = 2')
  expect(lastRunCode(h)).toBe('a = 2')
  expect(h.writers.logAttempt.mock.lastCall[2].submission).toBe('a = 1')
})

// The tutor removes a child who has not been shown the task yet (waiting room): the removal
// saves "current work", and there is none, so their saved code must be left alone.
describe('a save before any task is loaded', () => {
  it.each([
    ['python', pythonLesson, 'mine = 1'],
    ['arcade', arcadeLesson, 'mine = 1'],
    ['turtle', turtleLesson, 'forward(1)'],
    ['electronics', electronicsLesson, circuitJson('mine')],
  ])('leaves saved %s code alone', (_type, lesson, mine) => {
    localStorage.setItem(taskKey('t1'), JSON.stringify({ code: mine }))
    const h = renderStudentCodeState({ lesson: lesson(), currentTaskId: 't1', phase: 'waiting' })
    actSync(() => h.result.current.saveCurrentWork())
    expect(readStored(taskKey('t1'))).toEqual({ code: mine })
  })
})
