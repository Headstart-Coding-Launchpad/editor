// Ryan, 18 Dec 2026 ("Yes fix code loss"): in the same class a reload brings back the child's own
// code; a new class opens the starter and leaves an earlier class's save alone; a tutor's edit is
// applied once, on the class's screen. src/app/liveCodeTrail.js, src/app/tutorEdits.js. A fresh
// hook on the same localStorage is a reload.
import { act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  LESSON_ID,
  actSync,
  fileKey,
  makeSession,
  readStored,
  renderStudentCodeState,
  storedKeys,
  taskKey,
  writeStored,
} from '../../../test/studentCodeStateHarness'
import { getSavedNonPythonTaskCount, getSavedPythonTasks } from '../../studentCodeExports'
import { applyPlaygroundCarry, arrivalState } from '../../playgroundCarry'
import {
  arcadeLesson,
  htmlFile,
  htmlLesson,
  normalisedArcadeDesign,
  pythonLesson,
  scratchBlocks,
  turtleLesson,
} from '../../../test/fixtures/studentCodeStateLessons'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)
vi.mock('../../../shared/roster/crossLessonCarryService', async (importOriginal) => ({
  ...(await importOriginal()),
  readCarryInbox: async () => ({ kind: 'code', code: 'lesson_one = 1' }),
}))

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

const classOf = (createdAt, extra = {}) => makeSession({ state: 'active', createdAt, ...extra })
/** Opens the lesson on a task in the class `createdAt`, as a page load does. */
function open(lesson, taskId = 't1', { createdAt = 5, session, ...extra } = {}) {
  return renderStudentCodeState({
    lesson,
    currentTaskId: taskId,
    session: classOf(createdAt, { currentTaskId: taskId, ...session }),
    ...extra,
  })
}
function moveTo(h, taskId) {
  actSync(() => h.result.current.saveCurrentWork())
  h.update({ currentTaskId: taskId })
  h.updateSession({ currentTaskId: taskId })
}
const code = (h) => h.result.current.code
const type = (h, text) => actSync(() => h.result.current.handleCodeChange(text))
/** The editor hands the loaded code back, as the real one does. */
const echo = (h) => type(h, code(h))

describe.each([
  ['python', pythonLesson, 'print("start")'],
  ['turtle', turtleLesson, null],
  ['arcade', arcadeLesson, 'player = 1'],
])('%s: a reload', (_type, lesson, starter) => {
  it('in the same class brings the own code back, and saves nothing by itself', () => {
    const first = open(lesson())
    type(first, 'mine = 1')
    first.unmount()
    const before = localStorage.getItem(taskKey('t1'))
    const again = open(lesson())
    expect(code(again)).toBe('mine = 1')
    echo(again)
    actSync(() => again.result.current.saveCurrentWork())
    expect(localStorage.getItem(taskKey('t1'))).toBe(before)
  })

  it('in a new class opens the starter and keeps the old save', () => {
    const first = open(lesson())
    type(first, 'last_week = 1')
    first.unmount()
    const next = open(lesson(), 't1', { createdAt: 6 })
    if (starter) expect(code(next)).toBe(starter)
    expect(code(next)).not.toContain('last_week')
    echo(next)
    moveTo(next, 't3')
    expect(readStored(taskKey('t1')).code).toBe('last_week = 1')
    // Looked back at, returned to, and carried from: what this class opened, never the old code.
    expect(next.result.current.readSavedTaskCode('t1').code).not.toContain('last_week')
    moveTo(next, 't1')
    expect(code(next)).not.toContain('last_week')
    moveTo(next, 't2')
    expect(code(next)).not.toContain('last_week')
  })
})

it('arcade: the design comes back with the code', () => {
  const first = open(arcadeLesson())
  actSync(() => first.result.current.handleArcadeDesignChange(normalisedArcadeDesign('mine')))
  first.unmount()
  expect(open(arcadeLesson()).result.current.arcadeDesign).toEqual(normalisedArcadeDesign('mine'))
})

describe('python, across a reload', () => {
  it('work on top of carried code comes back; a first visit still carries', () => {
    const first = open(pythonLesson())
    type(first, 'begun = 1')
    moveTo(first, 't2')
    expect(code(first)).toBe('begun = 1')
    first.unmount()
    const second = open(pythonLesson(), 't2')
    expect(code(second)).toBe('begun = 1')
    type(second, 'begun = 1\nmore = 2')
    second.unmount()
    expect(code(open(pythonLesson(), 't2'))).toBe('begun = 1\nmore = 2')
  })

  it('the newest code follows, borrowed until edited', () => {
    const first = open(pythonLesson())
    type(first, 'one = 1')
    moveTo(first, 't3')
    type(first, 'newest = 3')
    first.unmount()
    const second = open(pythonLesson(), 't3')
    moveTo(second, 't1')
    expect(code(second)).toBe('newest = 3')
    second.unmount()
    const third = open(pythonLesson(), 't1')
    expect(code(third)).toBe('newest = 3')
    echo(third)
    moveTo(third, 't3')
    expect(readStored(taskKey('t1')).code).toBe('one = 1')
    expect(code(third)).toBe('newest = 3')
  })

  it('work on top of code carried from another lesson comes back, and is not held again', async () => {
    const lesson = pythonLesson()
    lesson.tasks[0].carryCodeFromLesson = { lesson: 'lesson-0', task: 't9' }
    const waiting = open(lesson)
    expect(waiting.result.current.crossLessonCarry.state).toBe('hold')
    waiting.updateSession({ carryStatus: { [ANON]: { t1: { status: 'found', at: 1 } } } })
    await act(async () => {})
    expect(code(waiting)).toBe('lesson_one = 1')
    type(waiting, 'lesson_one = 1\nmore = 2')
    waiting.unmount()
    expect(code(open(lesson))).toBe('lesson_one = 1\nmore = 2')
  })

  it('a fallback starter left untouched is not their own work: a later carry still arrives', async () => {
    const lesson = pythonLesson()
    lesson.tasks[0].carryCodeFromLesson = { lesson: 'lesson-0', task: 't9' }
    const session = (status) => ({
      session: { carryStatus: { [ANON]: { t1: { status, at: 1 } } } },
    })
    const first = open(lesson, 't1', session('none'))
    expect(code(first)).toBe('print("start")')
    first.unmount()
    const again = open(lesson, 't1', session('found'))
    await act(async () => {})
    expect(code(again)).toBe('lesson_one = 1')
  })

  it('a reset pushed by the tutor stays', () => {
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    first.updateStudent({ remoteResetPushedAt: 1, remoteResetAction: 'starter' })
    echo(first)
    first.unmount()
    expect(code(open(pythonLesson()))).toBe('print("start")')
    expect(readStored(taskKey('t1')).code).toBe('print("start")')
  })

  it('lesson end offers and downloads what this class showed, never an earlier class’s code', () => {
    writeStored(taskKey('t1'), { code: 'last_week = 1' })
    writeStored(taskKey('t3'), { code: 'last_week = 3' })
    const lesson = { ...pythonLesson(), id: LESSON_ID }
    const h = open(lesson)
    moveTo(h, 't3')
    type(h, 'mine = 3')
    h.unmount()
    const codes = () =>
      getSavedPythonTasks({ lesson, anonymousId: ANON }).map(({ id, code }) => [id, code])
    expect(codes()).toEqual([
      ['t1', 'print("start")'],
      ['t3', 'mine = 3'],
    ])
    const carry = { from: LESSON_ID, task: 't1', type: 'python' }
    applyPlaygroundCarry(carry, ANON, 'lesson')
    expect(arrivalState(carry, ANON)).toBe('carried')
    expect(readStored(`headstart___playground__python_1_${ANON}`).code).toBe('print("start")')
    expect(getSavedNonPythonTaskCount({ lesson, anonymousId: ANON })).toBe(0)
    // Work done on it in solo later counts again.
    const solo = open(lesson, 't1', { phase: 'solo' })
    type(solo, 'solo = 1')
    expect(codes()[0]).toEqual(['t1', 'solo = 1'])
  })

  it("another child's id on this device does not see it", () => {
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    first.unmount()
    const sibling = open(pythonLesson(), 't1', {
      identity: { anonymousId: 'stu-2', displayName: 'Sib' },
    })
    expect(code(sibling)).toBe('print("start")')
  })

  it('a full storage for the trail alone never throws, and opens the starter as before', () => {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (key.includes('codetrail')) throw new DOMException('full', 'QuotaExceededError')
      return setItem.call(this, key, value)
    })
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    expect(code(first)).toBe('mine = 1')
    first.unmount()
    const again = open(pythonLesson())
    expect(code(again)).toBe('print("start")')
    echo(again)
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
  })

  it('solo keeps its own-save rule and leaves no trail', () => {
    writeStored(taskKey('t1'), { code: 'solo = 1' })
    expect(code(open(pythonLesson(), 't1', { phase: 'solo' }))).toBe('solo = 1')
    expect(storedKeys()).toEqual([taskKey('t1')])
  })

  it.each([['teacherPresentation'], ['previewMode']])('%s writes nothing to the device', (mode) => {
    const h = open(pythonLesson(), 't1', { [mode]: true })
    type(h, 'shown = 1')
    moveTo(h, 't3')
    moveTo(h, 't1')
    expect(storedKeys()).toEqual([])
  })
})

it('html: the first change saves the files as the task showed them, over an older class’s', () => {
  writeStored(fileKey('t1', 'index.html'), { content: '<p>old</p>' })
  writeStored(fileKey('t1', 'style.css'), { content: 'old {}' })
  const first = open(htmlLesson())
  expect(first.result.current.files[0].content).toBe('<p>start</p>')
  expect(readStored(fileKey('t1', 'style.css')).content).toBe('old {}')
  actSync(() => first.result.current.handleFileChange('index.html', '<h1>mine</h1>'))
  first.unmount()
  expect(open(htmlLesson()).result.current.files).toEqual([
    htmlFile('<h1>mine</h1>'),
    htmlFile('p {}', 'style.css', 'css'),
  ])
})

it('html: looking at a file with Windows line ends is no edit, so the newest code stays', () => {
  const lesson = htmlLesson()
  lesson.tasks[1].starterFiles = [
    htmlFile('<p>t2</p>'),
    htmlFile('t2 {}\r\nb {}', 'style.css', 'css'),
  ]
  delete lesson.tasks[1].carryCodeFrom
  const h = open(lesson)
  actSync(() => h.result.current.handleFileChange('index.html', '<h1>mine</h1>'))
  moveTo(h, 't2')
  // The editor opens the file and hands it back with its own line ends.
  actSync(() => h.result.current.handleFileTabChange('style.css'))
  actSync(() => h.result.current.handleFileChange('style.css', 't2 {}\nb {}'))
  expect(h.result.current.newestCodeTaskId('html')).toBe('t1')
  moveTo(h, 't1')
  moveTo(h, 't2')
  expect(h.result.current.files[0].content).toBe('<h1>mine</h1>')
})

// Every way of replacing the work is saved, all of it, and is what a reload brings back.
describe('a reset, stage or solution', () => {
  const push = (h, action, at = 1) =>
    h.updateStudent({ remoteResetPushedAt: at, remoteResetAction: action })
  const ways = [
    ['Reset', 'starter', (h) => h.result.current.handleResetCode()],
    ['Send to all', 'starter', (h) => push(h, 'starter')],
    ['Show stage', 'stage', (h) => h.result.current.handleShowCodeStage(0)],
    ['a pushed stage', 'stage', (h) => push(h, 'stage_0')],
    ['Show solution', 'complete', (h) => h.result.current.handleShowCompleteCode()],
    ['a pushed solution', 'complete', (h) => push(h, 'complete')],
  ]
  const run = (act_, h, remote) => (remote ? act_(h) : actSync(() => act_(h)))
  const isPush = (name) => name === 'Send to all' || name.startsWith('a pushed')

  describe.each([
    ['python', pythonLesson],
    ['turtle', turtleLesson],
    ['arcade', arcadeLesson],
  ])('%s, on an older task showing the newest code', (_type, makeLesson) => {
    it.each(ways)('%s: a reload shows it, and the newest code is kept', (name, _kind, apply) => {
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      const lesson = makeLesson()
      delete lesson.tasks[1].carryCodeFrom
      const first = open(lesson)
      type(first, 'one = 1')
      moveTo(first, 't2')
      type(first, 'newest = 2')
      moveTo(first, 't1')
      expect(code(first)).toBe('newest = 2')
      run(apply, first, isPush(name))
      const shown = code(first)
      expect(shown).not.toBe('newest = 2')
      echo(first)
      first.unmount()
      const again = open(lesson)
      expect(code(again)).toBe(shown)
      // Not the child's own typing: the next task still has their newest code.
      moveTo(again, 't2')
      expect(code(again)).toBe('newest = 2')
      expect(readStored(taskKey('t1')).code).toBe(shown)
    })
  })

  it.each(ways)('html, %s: every file is saved, not only the open tab', (name, _kind, apply) => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const first = open(htmlLesson())
    actSync(() => first.result.current.handleFileChange('style.css', 'mine {}'))
    run(apply, first, isPush(name))
    const shown = first.result.current.files.map((f) => f.content)
    expect(shown).not.toContain('mine {}')
    first.unmount()
    expect(open(htmlLesson()).result.current.files.map((f) => f.content)).toEqual(shown)
  })

  it('in a tutor sandbox with nothing sent, Reset leaves the task’s own code alone', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const h = open(pythonLesson({ sandboxStarter: 'free = 1' }))
    type(h, 'mine = 1')
    h.updateSession({ state: 'sandbox', sandboxEnteredAt: 8 })
    h.update({ phase: 'sandbox' })
    actSync(() => h.result.current.handleResetCode())
    echo(h)
    type(h, 'play = 1')
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
  })
})

describe("a tutor's edit", () => {
  const edit = (at, text) => ({ teacherEditAppliedAt: at, teacherEditApplyCode: text })
  const withEdit = (at, text, extra = {}) => ({
    session: { students: { [ANON]: edit(at, text) }, ...extra },
  })

  it('is not put back over newer typing by a reload; a later one still arrives', () => {
    const first = open(pythonLesson())
    first.updateStudent(edit(10, 'tutor = 1'))
    expect(code(first)).toBe('tutor = 1')
    type(first, 'tutor = 1\nnewer = 2')
    first.unmount()
    const again = open(pythonLesson(), 't1', withEdit(10, 'tutor = 1'))
    expect(code(again)).toBe('tutor = 1\nnewer = 2')
    again.updateStudent(edit(11, 'tutor = 3'))
    expect(code(again)).toBe('tutor = 3')
  })

  it('is kept by a reload when the child has typed nothing since', () => {
    const first = open(pythonLesson())
    first.updateStudent(edit(10, 'tutor = 1'))
    first.unmount()
    expect(code(open(pythonLesson(), 't1', withEdit(10, 'tutor = 1')))).toBe('tutor = 1')
  })

  it('made while the child was away arrives once', () => {
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    first.unmount()
    const away = withEdit(10, 'mine = 1 # tutor', { currentTaskStartedAt: 5 })
    const back = open(pythonLesson(), 't1', away)
    expect(code(back)).toBe('mine = 1 # tutor')
    type(back, 'newer = 2')
    back.unmount()
    expect(code(open(pythonLesson(), 't1', away))).toBe('newer = 2')
  })

  it("waits for the class's task, and never lands on the task the page opens first", () => {
    writeStored(taskKey('t1'), { code: 'first_task = 1' })
    const session = classOf(5, { currentTaskId: 't3', students: { [ANON]: edit(10, 'tutor = 3') } })
    const h = open(pythonLesson(), 't1', { phase: 'loading', session })
    h.update({ session })
    expect(readStored(taskKey('t1')).code).toBe('first_task = 1')
    h.update({ phase: 'lesson', currentTaskId: 't3' })
    expect(code(h)).toBe('tutor = 3')
    expect(readStored(taskKey('t1')).code).toBe('first_task = 1')
    expect(readStored(taskKey('t3')).code).toBe('tutor = 3')
  })

  it('a mixed lesson: blocks edited on the Scratch task never land on the Python one', () => {
    const tasks = [
      { id: 'p1', title: 'Python', moduleType: 'python', starterCode: '# p1' },
      { id: 's2', title: 'Scratch', moduleType: 'scratch', sprites: [{ id: 'cat' }] },
    ]
    const lesson = { id: LESSON_ID, type: 'composed', title: 'mixed', tasks }
    const first = open(lesson, 'p1')
    type(first, 'mine = 1')
    moveTo(first, 's2')
    first.unmount()
    const blocks = scratchBlocks('tutor')
    const session = classOf(5, {
      currentTaskId: 's2',
      students: { [ANON]: edit(10, JSON.stringify(blocks)) },
    })
    const h = open(lesson, 'p1', { phase: 'loading', session })
    expect(readStored(taskKey('p1')).code).toBe('mine = 1')
    h.update({ phase: 'lesson', currentTaskId: 's2' })
    expect(readStored(taskKey('s2')).state).toEqual(blocks)
    // Before the session's own clearing of the edit has arrived, too.
    h.update({ currentTaskId: 'p1' })
    h.updateSession({ currentTaskId: 'p1' })
    expect(code(h)).toBe('mine = 1')
    expect(readStored(taskKey('p1')).code).toBe('mine = 1')
  })

  it('made in the sandbox, found back on the task, is not saved over the task', () => {
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    first.unmount()
    const late = withEdit(10, 'sandbox = 1', { currentTaskStartedAt: 20 })
    expect(code(open(pythonLesson(), 't1', late))).toBe('mine = 1')
  })

  // Away for the edit and for a whole sandbox visit: exitSandbox restarts currentTaskStartedAt.
  it('made on the task before a sandbox visit still arrives once', () => {
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    first.unmount()
    const times = { taskStartTimes: { t1: 5 }, currentTaskStartedAt: 20 }
    const back = open(pythonLesson(), 't1', withEdit(10, 'mine = 1 # tutor', times))
    expect(code(back)).toBe('mine = 1 # tutor')
    type(back, 'newer = 2')
    back.unmount()
    expect(code(open(pythonLesson(), 't1', withEdit(10, 'mine = 1 # tutor', times)))).toBe(
      'newer = 2'
    )
  })

  it('on an older task showing the newest code is kept by a reload', () => {
    const first = open(pythonLesson())
    type(first, 'one = 1')
    moveTo(first, 't3')
    type(first, 'newest = 3')
    moveTo(first, 't1')
    first.updateStudent(edit(10, 'newest = 3 # tutor'))
    echo(first)
    first.unmount()
    expect(code(open(pythonLesson(), 't1', withEdit(10, 'newest = 3 # tutor')))).toBe(
      'newest = 3 # tutor'
    )
  })

  it('html: files are applied once too', () => {
    const files = (at, text) => ({
      teacherEditAppliedAt: at,
      teacherEditApplyFiles: { index__dot__html: text },
    })
    const first = open(htmlLesson())
    first.updateStudent(files(10, '<p>tutor</p>'))
    actSync(() => first.result.current.handleFileChange('index.html', '<p>newer</p>'))
    first.unmount()
    const session = { students: { [ANON]: files(10, '<p>tutor</p>') } }
    const again = open(htmlLesson(), 't1', { session })
    expect(again.result.current.files[0].content).toBe('<p>newer</p>')
  })
})

it('html: the session ended screen never counts a task, touched or not', () => {
  const lesson = { ...htmlLesson(), id: LESSON_ID }
  const h = open(lesson)
  const count = () => getSavedNonPythonTaskCount({ lesson, anonymousId: ANON })
  expect(count()).toBe(0)
  actSync(() => h.result.current.handleFileChange('index.html', '<h1>mine</h1>'))
  expect(count()).toBe(0)
})

describe("the tutor's sandbox", () => {
  const pushed = { sandboxCode: 'pushed = 1', sandboxCodePushedAt: 9 }
  const enter = (h, extra = {}) => {
    h.updateSession({ state: 'sandbox', sandboxEnteredAt: 8, ...extra })
    h.update({ phase: 'sandbox' })
  }
  const leave = (h) => {
    h.updateSession({ state: 'active', sandboxCode: null, currentTaskStartedAt: 30 })
    h.update({ phase: 'lesson' })
  }

  it('pushed code, and what is typed or edited there, never saves over the task', () => {
    const h = open(pythonLesson())
    type(h, 'mine = 1')
    enter(h, pushed)
    expect(code(h)).toBe('pushed = 1')
    echo(h)
    type(h, 'pushed = 2')
    h.updateStudent({ teacherEditAppliedAt: 12, teacherEditApplyCode: 'pushed = 3' })
    expect(code(h)).toBe('pushed = 3')
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
    leave(h)
    expect(code(h)).toBe('mine = 1')
  })

  it('with nothing pushed it carries on with the child’s own code, which is kept', () => {
    const h = open(pythonLesson())
    enter(h)
    type(h, 'carried_on = 1')
    leave(h)
    expect(code(h)).toBe('carried_on = 1')
  })

  it('a tutor edit there comes back with a reload there, and not on the task', () => {
    const students = { [ANON]: { teacherEditAppliedAt: 12, teacherEditApplyCode: 'pushed = 3' } }
    const first = open(pythonLesson())
    type(first, 'mine = 1')
    enter(first, pushed)
    first.updateStudent(students[ANON])
    first.unmount()
    const session = { state: 'sandbox', sandboxEnteredAt: 8, students, ...pushed }
    const again = open(pythonLesson(), 't1', { phase: 'sandbox', session })
    expect(code(again)).toBe('pushed = 3')
    leave(again)
    expect(code(again)).toBe('mine = 1')
  })

  it('leaving the own sandbox for it never saves the starter over the task', () => {
    const h = open(pythonLesson())
    type(h, 'mine = 1')
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    enter(h)
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    echo(h)
    type(h, 'play = 1')
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
  })

  it('a page that loads in it saves over no task', () => {
    writeStored(taskKey('t1'), { code: 'mine = 1' })
    const h = open(pythonLesson(), 't1', { phase: 'sandbox', session: { state: 'sandbox' } })
    type(h, 'play = 1')
    actSync(() => h.result.current.saveCurrentWork())
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
  })
})

it('the trail key is the one in the docs', () => {
  open(pythonLesson())
  expect(storedKeys()).toEqual([`headstart_${LESSON_ID}_codetrail_${ANON}`])
})
