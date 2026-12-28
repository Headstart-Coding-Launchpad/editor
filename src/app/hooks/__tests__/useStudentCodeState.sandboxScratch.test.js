// Ryan, 23 Dec: what a child does in a tutor-started class sandbox is scratch and is never saved
// to their task record. The tutor still sees it live.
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
  desktopLesson,
  desktopWith,
  electronicsLesson,
  filesystemLesson,
  fsWith,
  htmlLesson,
  pythonLesson,
  turtleLesson,
} from '../../../test/fixtures/studentCodeStateLessons'
import { getLessonModule } from '../../../modules/registry'
import { getModuleDefinition } from '../../../modules/definitions.js'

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

const open = (lesson, options) =>
  renderStudentCodeState({ lesson, currentTaskId: 't1', ...options })
const pushed = (sandboxCode, extra = {}) =>
  makeSession({ createdAt: 1, sandboxCode, sandboxCodePushedAt: 1, ...extra })

const codeCase = (mine, tutor, play) => ({
  type: (h, value) => h.result.current.handleCodeChange(value),
  stored: () => readStored(taskKey('t1'))?.code,
  screen: (h) => h.result.current.code,
  mine,
  tutor,
  play,
})
const stateCase = (field, call, read, make) => ({
  type: (h, value) => h.result.current[call](value),
  stored: () => readStored(taskKey('t1'))?.[field],
  screen: read,
  mine: make('mine.txt'),
  tutor: JSON.stringify(make('tutor.txt')),
  play: make('play.txt'),
})

const MODULES = [
  ['python', pythonLesson, codeCase('mine = 1', 'tutor = 1', 'play = 1')],
  ['turtle', turtleLesson, codeCase('forward(1)', 'forward(9)', 'forward(2)')],
  ['arcade', arcadeLesson, codeCase('mine = 1', 'tutor = 1', 'play = 1')],
  [
    'electronics',
    electronicsLesson,
    codeCase(circuitJson('mine'), circuitJson('tutor'), circuitJson('play')),
  ],
  [
    'html',
    htmlLesson,
    {
      type: (h, value) => h.result.current.handleFileChange('index.html', value),
      stored: () => readStored(fileKey('t1', 'index.html'))?.content,
      screen: (h) => h.result.current.files.find((f) => f.name === 'index.html').content,
      mine: '<p>mine</p>',
      play: '<p>play</p>',
    },
  ],
  [
    'filesystem',
    filesystemLesson,
    stateCase('fs', 'handleFsChange', (h) => h.result.current.fsState, fsWith),
  ],
  [
    'desktop',
    desktopLesson,
    stateCase(
      'desktop',
      'handleDesktopChange',
      (h) => getModuleDefinition('desktop').workSlot.normalise(h.result.current.desktopState),
      desktopWith
    ),
  ],
]

describe.each(MODULES)('a tutor sandbox is scratch: %s', (type, lesson, c) => {
  function inSandbox(session = pushed(c.tutor), options) {
    const h = open(lesson(), options)
    actSync(() => c.type(h, c.mine))
    const before = c.stored()
    const onScreen = c.screen(h)
    h.update({ phase: 'sandbox', session })
    // The editor reporting what was pushed into it, then the child's own work.
    actSync(() => c.type(h, c.screen(h)))
    actSync(() => c.type(h, c.play))
    actSync(() => h.result.current.saveCurrentWork())
    return { h, before, onScreen }
  }

  it('leaves the task record alone, and puts the task work back afterwards', () => {
    const { h, before, onScreen } = inSandbox()
    expect(c.stored()).toEqual(before)
    h.update({ phase: 'lesson', session: makeSession() })
    expect(c.stored()).toEqual(before)
    expect(c.screen(h)).toEqual(onScreen)
  })

  it('leaves it alone when the class ends from the sandbox', () => {
    const { h, before } = inSandbox()
    // endSession clears the pushed code first, then the state.
    h.update({ session: makeSession() })
    actSync(() => c.type(h, c.play))
    h.update({ phase: 'ended' })
    actSync(() => h.result.current.saveCurrentWork())
    expect(c.stored()).toEqual(before)
  })

  it('leaves it alone with an empty or missing push', () => {
    const { before } = inSandbox(pushed(''))
    expect(c.stored()).toEqual(before)
  })
})

it('the tutor watching still sees the sandbox work live', () => {
  const h = open(pythonLesson())
  h.update({ phase: 'sandbox', session: pushed('tutor = 1', { activeStudentView: ANON }) })
  actSync(() => h.result.current.handleCodeChange('play = 1'))
  expect(h.writers.writeStudentCode).toHaveBeenLastCalledWith(ANON, 'play = 1')
})

function heldRun(type) {
  let finish
  vi.spyOn(getLessonModule(type).runtime, 'run').mockImplementation(
    () => new Promise((resolve) => (finish = resolve))
  )
  return () => actAsync(() => finish({ status: 'success' }))
}

async function startRun(h) {
  let done
  await actAsync(() => {
    done = h.result.current.handleRun()
  })
  return () => actAsync(() => done)
}

it.each(['sandbox', 'lesson'])('a Run started in the sandbox never saves (%s)', async (phase) => {
  const finish = heldRun('python')
  const h = open(pythonLesson())
  actSync(() => h.result.current.handleCodeChange('mine = 1'))
  h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
  const settle = await startRun(h)
  if (phase === 'lesson') h.update({ phase, session: makeSession() })
  await finish()
  await settle()
  expect(readStored(taskKey('t1'))).toMatchObject({ code: 'mine = 1' })
})

it('a straddling Run keeps what was typed after Run, before the sandbox', async () => {
  const finish = heldRun('python')
  const h = open(pythonLesson())
  actSync(() => h.result.current.handleCodeChange('a = 1'))
  const settle = await startRun(h)
  actSync(() => h.result.current.handleCodeChange('a = 2'))
  h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
  await finish()
  await settle()
  expect(readStored(taskKey('t1')).code).toBe('a = 2')
})

it('a tutor edit made before the sandbox is back on screen after it', () => {
  const h = open(pythonLesson())
  h.updateStudent({ teacherEditAppliedAt: 5, teacherEditApplyCode: 'fixed = 1' })
  h.update({ phase: 'sandbox', session: { ...h.props().session, ...pushed('tutor = 1') } })
  h.update({ phase: 'lesson' })
  expect(h.result.current.code).toBe('fixed = 1')
})

it('a tutor’s edit of the sandbox leaves the child’s typing to come back after a reload', () => {
  const h = open(pythonLesson(), { session: makeSession({ createdAt: 1 }) })
  actSync(() => h.result.current.handleCodeChange('mine = 1'))
  h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
  h.updateStudent({ teacherEditAppliedAt: 5, teacherEditApplyCode: 'tutor = 2' })
  h.unmount()
  const again = open(pythonLesson(), {
    session: makeSession({ createdAt: 1, student: { teacherEditAppliedAt: 5 } }),
  })
  expect(again.result.current.code).toBe('mine = 1')
})

it('moving on from the sandbox to another task never grades the sandbox code', () => {
  const h = open(pythonLesson())
  h.update({ phase: 'sandbox', session: pushed('print("hello")') })
  h.update({ phase: 'lesson' })
  h.update({ phase: 'sandbox' })
  actSync(() => h.result.current.handleCodeChange('print("hello")'))
  actSync(() => {
    h.result.current.autoCheckOnLeave()
    h.result.current.saveCurrentWork()
  })
  expect(readStored(taskKey('t1'))?.code).not.toBe('print("hello")')
})

describe('arcade designs made in a tutor sandbox', () => {
  const design = () => getModuleDefinition('arcade')
  const sprite = { sprites: [{ id: 's1', name: 'new', pixels: [] }], maps: [] }

  function inSandbox() {
    const h = open(arcadeLesson())
    actSync(() => h.result.current.handleCodeChange('mine = 1'))
    h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
    actSync(() => h.result.current.handleArcadeDesignChange(sprite))
    return h
  }

  it('are kept, with the task code unchanged', () => {
    const h = inSandbox()
    const record = readStored(taskKey('t1'))
    expect(design()).toBeTruthy()
    expect(record.code).toBe('mine = 1')
    expect(record.arcadeDesign.sprites.map((s) => s.id)).toEqual(['s1'])
    h.update({ phase: 'lesson', session: makeSession() })
    expect(h.result.current.code).toBe('mine = 1')
    expect(h.result.current.arcadeDesign.sprites.map((s) => s.id)).toEqual(['s1'])
  })

  it('survive the sandbox’s Reset', () => {
    const h = inSandbox()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    actSync(() => h.result.current.handleResetCode())
    expect(readStored(taskKey('t1')).arcadeDesign.sprites.map((s) => s.id)).toEqual(['s1'])
  })
})

// The review's five gaps.
const closeSandbox = (h) => h.update({ phase: 'lesson', session: makeSession() })
const passFields = (h) => h.writers.writeStudentRun.mock.calls.map(([, run]) => run.checkPassed)

describe('a Run still going when the sandbox closes counts for nothing', () => {
  it('runtime (python)', async () => {
    let finish
    let out
    vi.spyOn(getLessonModule('python').runtime, 'run').mockImplementation((code, task, io) => {
      out = io.onOutput
      return new Promise((resolve) => (finish = resolve))
    })
    const h = open(pythonLesson())
    h.update({ phase: 'sandbox', session: pushed('print("hi")') })
    const settle = await startRun(h)
    closeSandbox(h)
    await actAsync(() => {
      out('hi\n')
      finish({ status: 'success' })
    })
    await settle()
    expect(h.result.current.checkPassed).toBe(false)
    expect(h.result.current.output).toBe('')
    expect(h.result.current.runStatus).toBe(null)
    expect(h.result.current.running).toBe(false)
    expect(h.writers.logAttempt).not.toHaveBeenCalled()
    expect(h.writers.writeStudentRun).not.toHaveBeenCalled()
  })

  it('HTML preview', async () => {
    let finish
    vi.spyOn(getLessonModule('html').runtime, 'waitForPreviewText').mockReturnValue(
      new Promise((resolve) => (finish = resolve))
    )
    const h = open(htmlLesson())
    h.update({ phase: 'sandbox', session: pushed('') })
    actSync(() => h.result.current.handleFileChange('index.html', '<h1>x</h1>'))
    await actAsync(() => h.result.current.handleRun())
    closeSandbox(h)
    await actAsync(() => finish(''))
    expect(h.result.current.checkPassed).toBe(false)
    expect(h.result.current.running).toBe(false)
    expect(h.writers.logAttempt).not.toHaveBeenCalled()
  })
})

describe('task checks are not run in a tutor sandbox', () => {
  async function htmlRun(h) {
    vi.spyOn(getLessonModule('html').runtime, 'waitForPreviewText').mockResolvedValue('')
    await actAsync(() => h.result.current.handleRun())
  }
  const SANDBOXED = [
    ['HTML Run', htmlLesson, htmlRun, (h) => h.result.current.handleFileChange, '<h1>x</h1>'],
    [
      'HTML Submit',
      htmlLesson,
      (h) => actAsync(() => h.result.current.handleSubmit()),
      (h) => h.result.current.handleFileChange,
      '<h1>x</h1>',
    ],
    [
      'Arcade Run',
      arcadeLesson,
      (h) => actSync(() => h.result.current.handleArcadeRun('jump')),
      null,
    ],
  ]

  it.each(SANDBOXED)('%s does not pass the task', async (name, lesson, run, edit, content) => {
    const h = open(lesson())
    h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
    if (edit) actSync(() => edit(h)('index.html', content))
    await run(h)
    expect(h.result.current.checkPassed).toBe(false)
    expect(passFields(h)).toEqual([undefined])
    closeSandbox(h)
    expect(h.result.current.checkPassed).toBe(false)
    expect(h.writers.logAttempt).not.toHaveBeenCalled()
  })

  it('a change-checked module (filesystem) does not pass the task', () => {
    const h = open(filesystemLesson())
    h.update({ phase: 'sandbox', session: pushed(JSON.stringify(fsWith('a.txt'))) })
    actSync(() => h.result.current.handleFsChange(fsWith('done.txt')))
    expect(h.result.current.checkPassed).toBe(false)
  })

  it('a pass made before the sandbox is still there after it', async () => {
    const h = open(htmlLesson())
    actSync(() => h.result.current.handleFileChange('index.html', '<h1>x</h1>'))
    await htmlRun(h)
    expect(h.result.current.checkPassed).toBe(true)
    h.update({ phase: 'sandbox', session: pushed('') })
    await htmlRun(h)
    closeSandbox(h)
    expect(h.result.current.checkPassed).toBe(true)
  })
})

describe('a tutor edit of the sandbox is not put over the task after a reload', () => {
  const edited = (fields) =>
    makeSession({ createdAt: 1, student: { teacherEditAppliedAt: 5, ...fields } })
  it.each([
    ['code', pythonLesson, { teacherEditApplyCode: 'tutor = 2' }, taskKey('t1'), 'code'],
    [
      'files',
      htmlLesson,
      { teacherEditApplyFiles: { 'index~dot~html': '<p>tutor</p>' } },
      fileKey('t1', 'index.html'),
      'content',
    ],
  ])('%s', (name, lesson, fields, key, field) => {
    const h = open(lesson(), { session: makeSession({ createdAt: 1 }) })
    if (name === 'code') actSync(() => h.result.current.handleCodeChange('mine = 1'))
    else actSync(() => h.result.current.handleFileChange('index.html', '<p>mine</p>'))
    const before = readStored(key)[field]
    h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
    h.updateStudent({ teacherEditAppliedAt: 5, ...fields })
    h.unmount()
    open(lesson(), { session: edited(fields) })
    expect(readStored(key)[field]).toBe(before)
  })
})

describe('a tutor still watching gets the task work back when the sandbox closes', () => {
  const watched = (extra) => ({ ...extra, activeStudentView: ANON })
  it.each([
    ['python', pythonLesson, 'writeStudentCode', 'mine = 1'],
    ['arcade', arcadeLesson, 'writeStudentCode', 'mine = 1'],
    [
      'html',
      htmlLesson,
      'writeStudentFiles',
      expect.objectContaining({ 'index.html': '<p>m</p>' }),
    ],
  ])('%s', (type, lesson, writer, mine) => {
    const h = open(lesson(), { session: makeSession(watched()) })
    const type_ = (value) =>
      type === 'html'
        ? h.result.current.handleFileChange('index.html', value)
        : h.result.current.handleCodeChange(value)
    const value = type === 'html' ? '<p>m</p>' : 'mine = 1'
    actSync(() => type_(value))
    h.update({ phase: 'sandbox', session: pushed('tutor = 1', watched()) })
    actSync(() => type_('play'))
    h.update({ phase: 'lesson', session: makeSession(watched()) })
    expect(h.writers[writer]).toHaveBeenLastCalledWith(ANON, mine)
  })
})

it('an arcade design made in the sandbox on borrowed code stays with that code', () => {
  const h = open(arcadeLesson())
  actSync(() => h.result.current.handleCodeChange('one = 1'))
  h.update({ currentTaskId: 't2' })
  actSync(() => h.result.current.handleCodeChange('two = 1'))
  h.update({ currentTaskId: 't1' })
  expect(h.result.current.code).toBe('two = 1')
  const own = readStored(taskKey('t1'))
  h.update({ phase: 'sandbox', session: pushed('tutor = 1') })
  const sprite = { sprites: [{ id: 's1', name: 'new', pixels: [] }], maps: [] }
  actSync(() => h.result.current.handleArcadeDesignChange(sprite))
  closeSandbox(h)
  h.update({ currentTaskId: 't2' })
  h.update({ currentTaskId: 't1' })
  expect(h.result.current.arcadeDesign.sprites.map((s) => s.id)).toEqual(['s1'])
  expect(readStored(taskKey('t1'))).toEqual(own)
  expect(readStored(taskKey('t2')).code).toBe('two = 1')
})

it('Run Tests in a tutor sandbox does not pass the task', async () => {
  const tests = [{ id: 'a', check: { type: 'output_contains', value: 'hi' } }]
  const h = open(pythonLesson({ tasks: [{ id: 't1', starterCode: '', tests }] }))
  vi.spyOn(getLessonModule('python').runtime, 'run').mockImplementation((code, task, io) => {
    io.onOutput('hi\n')
    return Promise.resolve({ status: 'success' })
  })
  h.update({ phase: 'sandbox', session: pushed('print("hi")') })
  await actAsync(() => h.result.current.handleRunTests())
  expect(h.result.current.checkPassed).toBe(false)
  expect(passFields(h)).toEqual([undefined])
})
