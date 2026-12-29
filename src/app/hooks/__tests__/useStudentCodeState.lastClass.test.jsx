// Ryan, 29 Dec: in a second class of the same lesson (or after the tutor's Restart) a task opens on
// its starter, and that starter was saved over the child's code from the earlier class. The code is
// now kept (src/app/lastClassCode.js) and one line under the code row brings it back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import {
  ANON,
  actSync,
  makeSession,
  mockModuleRun,
  actAsync,
  readStored,
  renderStudentCodeState,
  storedKeys,
  taskKey,
} from '../../../test/studentCodeStateHarness'
import {
  arcadeDesign,
  arcadeLesson,
  electronicsLesson,
  htmlLesson,
  normalisedArcadeDesign,
  pythonLesson,
  turtleLesson,
} from '../../../test/fixtures/studentCodeStateLessons'
import LastCodeLine from '../../../shared/LastCodeLine'
import { applySharedWorkspaceCopy } from '../../sharedWorkspacePayload'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

const KEPT = `headstart_lesson-1_lastclass_${ANON}`
const BRING = /Bring back my last code/
const UNDO = /Undo, show today’s code/

const session = ({ createdAt = 1, currentTaskId = 't1', ...rest } = {}) =>
  makeSession({ createdAt, currentTaskId, currentTaskStartedAt: 1, ...rest })

/** Class number `createdAt` opens on `currentTaskId`; its editor reports the code it was given. */
function joinClass(createdAt, lesson = pythonLesson(), { currentTaskId = 't1', ...rest } = {}) {
  const h = renderStudentCodeState({
    lesson,
    currentTaskId,
    session: session({ createdAt, currentTaskId, ...rest }),
  })
  if (lesson.type !== 'html') type(h, h.result.current.code)
  return h
}

const type = (h, code) => actSync(() => h.result.current.handleCodeChange(code))
const goTo = (h, currentTaskId) => {
  actSync(() => h.result.current.saveCurrentWork())
  actSync(() => h.result.current.resetForTaskChange())
  h.update((p) => ({ currentTaskId, session: { ...p.session, currentTaskId } }))
}
/** The page closes (its work saved, as leaving a task does). */
function leave(h) {
  actSync(() => h.result.current.saveCurrentWork())
  h.unmount()
}
function classWith(createdAt, code, lesson) {
  const h = joinClass(createdAt, lesson)
  if (code != null) type(h, code)
  leave(h)
}

/** The line as the child sees it now; `press` taps its one button. */
function line(h) {
  const { container, unmount } = render(<LastCodeLine cs={h.result.current} />)
  const text = container.textContent
  unmount()
  return text
}
function press(h, name) {
  const { unmount } = render(<LastCodeLine cs={h.result.current} />)
  fireEvent.click(screen.getByRole('button', { name }))
  unmount()
}

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true))
afterEach(() => vi.restoreAllMocks())

describe.each([
  ['python', pythonLesson],
  ['turtle', turtleLesson],
  ['arcade', arcadeLesson],
])('a second class of the same lesson — %s', (_type, lesson) => {
  it('opens the starter, brings the last code back, undoes it, and loses neither', () => {
    classWith(1, 'mine = 1', lesson())

    let h = joinClass(2, lesson())
    const starter = lesson().tasks[0].starterCode
    expect(h.result.current.code).toBe(starter)
    expect(readStored(taskKey('t1')).code).toBe(starter)
    expect(line(h)).toContain('Your code from last time is saved.')
    type(h, 'today = 2')

    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
    expect(line(h)).toContain('Your last code is back.')

    leave(h)
    h = joinClass(2, lesson())
    expect(h.result.current.code).toBe('mine = 1')
    press(h, UNDO)
    expect(h.result.current.code).toBe('today = 2')
    expect(readStored(taskKey('t1')).code).toBe('today = 2')

    leave(h)
    h = joinClass(2, lesson())
    expect(h.result.current.code).toBe('today = 2')
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
  })

  it('still has the first class’s code in a third class when nothing was typed in the second', () => {
    classWith(1, 'mine = 1', lesson())
    classWith(2, null, lesson())
    const h = joinClass(3, lesson())
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
  })
})

describe('what is kept', () => {
  it('offers nothing in a first class, nor after a reload in it', () => {
    let h = joinClass(1)
    expect(line(h)).toBe('')
    type(h, 'mine = 1')
    expect(line(h)).toBe('')
    leave(h)
    h = joinClass(1)
    type(h, 'mine = 2')
    expect(line(h)).toBe('')
  })

  it('copies once per class: today’s typing never replaces the kept code', () => {
    classWith(1, 'mine = 1')
    classWith(2, 'today = 2')
    const h = joinClass(2)
    expect(h.result.current.code).toBe('today = 2')
    expect(readStored(KEPT).t1.last.work).toBe('mine = 1')
  })

  it.each([
    ['an empty save', '  \n'],
    ['the plain starter', 'print("start")'],
  ])('is not replaced by %s', (_name, code) => {
    classWith(1, 'mine = 1')
    classWith(2, code)
    const h = joinClass(3)
    expect(readStored(KEPT).t1.last.work).toBe('mine = 1')
    expect(line(h)).toContain('Bring back')
  })

  it('takes the later class’s own code', () => {
    classWith(1, 'mine = 1')
    classWith(2, 'newer = 2')
    const h = joinClass(3)
    press(h, BRING)
    expect(h.result.current.code).toBe('newer = 2')
  })

  it('is not replaced by code carried in from the task before', () => {
    const second = (createdAt, code) => {
      const h = joinClass(createdAt, pythonLesson(), { currentTaskId: 't2' })
      if (code) type(h, code)
      leave(h)
    }
    classWith(1, 'one = 1')
    second(1, 'two = 1')
    second(2)
    expect(readStored(taskKey('t2')).code).toBe('one = 1')
    const h = joinClass(3, pythonLesson(), { currentTaskId: 't2' })
    press(h, BRING)
    expect(h.result.current.code).toBe('two = 1')
  })

  it.each([
    ['a stage', (h) => actSync(() => h.result.current.handleShowCodeStage(0))],
    ['the solution', (h) => actSync(() => h.result.current.handleShowCompleteCode())],
    [
      'a tutor’s send to all',
      (h) => h.updateStudent({ remoteResetAction: 'stage_0', remoteResetPushedAt: 5 }),
    ],
  ])('is not replaced by %s put there in the second class', (_name, act) => {
    classWith(1, 'mine = 1')
    let h = joinClass(2)
    act(h)
    leave(h)
    h = joinClass(3)
    expect(readStored(KEPT).t1.last.work).toBe('mine = 1')
  })

  it('takes code typed at home between classes', () => {
    classWith(1, 'mine = 1')
    const solo = renderStudentCodeState({ lesson: pythonLesson(), phase: 'solo', session: null })
    type(solo, 'home = 1')
    expect(line(solo)).toBe('')
    leave(solo)
    const h = joinClass(2)
    press(h, BRING)
    expect(h.result.current.code).toBe('home = 1')
  })

  it('keeps every task the class comes to, on its own', () => {
    let h = joinClass(1)
    type(h, 'one = 1')
    goTo(h, 't3')
    type(h, 'three = 1')
    leave(h)
    h = joinClass(2)
    goTo(h, 't3')
    expect(h.result.current.code).toBe('# t3 starter')
    press(h, BRING)
    expect(h.result.current.code).toBe('three = 1')
    leave(h)
    expect(readStored(KEPT).t1.last.work).toBe('one = 1')
  })

  it('is kept when the tutor restarts the class with the page still open', () => {
    const h = joinClass(1)
    type(h, 'mine = 1')
    h.update({ phase: 'waiting', session: session({ createdAt: 2 }) })
    h.update({ phase: 'lesson' })
    expect(readStored(KEPT).t1.last.work).toBe('mine = 1')
  })

  it('changes no other key', () => {
    classWith(1, 'mine = 1')
    const before = storedKeys()
    leave(joinClass(2))
    expect(storedKeys().filter((key) => !before.includes(key))).toEqual([])
    expect(before).toContain(KEPT)
  })
})

describe('bringing it back', () => {
  const second = (options) => {
    classWith(1, 'mine = 1')
    return joinClass(2, pythonLesson(), options)
  }

  it('shows a watching tutor both ways, and clears the pass and the run', async () => {
    const h = second({ activeStudentView: ANON })
    mockModuleRun('python', ({ onOutput }) => {
      onOutput('hi')
      return { status: 'success' }
    })
    await actAsync(() => h.result.current.handleRun())
    expect(h.result.current.checkPassed).toBe(true)
    h.writers.logAttempt.mockClear()

    press(h, BRING)
    expect(h.writers.writeStudentCode).toHaveBeenLastCalledWith(ANON, 'mine = 1')
    expect(h.result.current.checkPassed).toBe(false)
    expect(h.result.current.output).toBe('')
    expect(readStored(taskKey('t1'))).toMatchObject({ output: '', runStatus: null })
    expect(h.writers.logAttempt).not.toHaveBeenCalled()

    press(h, UNDO)
    expect(h.writers.writeStudentCode).toHaveBeenLastCalledWith(ANON, 'print("start")')
  })

  it('writes nothing live when no tutor is watching', () => {
    const h = second()
    press(h, BRING)
    expect(h.writers.writeStudentCode).not.toHaveBeenCalled()
  })

  it('keeps edits made to the last code when undone', () => {
    const h = second()
    press(h, BRING)
    type(h, 'mine = 1\nmore = 2')
    press(h, UNDO)
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1\nmore = 2')
  })

  it('offers the last code again after Reset, and still holds today’s', () => {
    const h = second()
    type(h, 'today = 2')
    press(h, BRING)
    actSync(() => h.result.current.handleResetCode())
    expect(h.result.current.code).toBe('print("start")')
    expect(line(h)).toContain('Your code from last time is saved.')
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
    press(h, UNDO)
    expect(h.result.current.code).toBe('today = 2')
  })

  it('goes when the child has typed the same code again', () => {
    const h = second()
    type(h, 'mine = 1')
    expect(line(h)).toBe('')
  })

  it('brings Arcade’s drawings back with its code', () => {
    let h = joinClass(1, arcadeLesson())
    type(h, 'mine = 1')
    actSync(() => h.result.current.handleArcadeDesignChange(arcadeDesign('robot')))
    leave(h)
    h = joinClass(2, arcadeLesson())
    actSync(() => h.result.current.handleArcadeDesignChange(arcadeDesign('ghost')))
    press(h, BRING)
    expect(h.result.current.arcadeDesign).toEqual(normalisedArcadeDesign('robot'))
    expect(readStored(taskKey('t1')).arcadeDesign).toEqual(normalisedArcadeDesign('robot'))
    press(h, UNDO)
    expect(h.result.current.arcadeDesign).toEqual(normalisedArcadeDesign('ghost'))
  })

  it('keeps Arcade’s last code when the second class only drew', () => {
    classWith(1, 'mine = 1', arcadeLesson())
    let h = joinClass(2, arcadeLesson())
    actSync(() => h.result.current.handleArcadeDesignChange(arcadeDesign('ghost')))
    leave(h)
    h = joinClass(3, arcadeLesson())
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
  })
})

describe('where it stays away', () => {
  const kept = () => readStored(KEPT)

  it.each([
    ['the presentation window', { teacherPresentation: true }],
    ['a preview', { previewMode: true }],
  ])('%s', (_name, options) => {
    classWith(1, 'mine = 1')
    const before = kept()
    const h = renderStudentCodeState({
      lesson: pythonLesson(),
      session: session({ createdAt: 2 }),
      ...options,
    })
    expect(line(h)).toBe('')
    expect(kept()).toEqual(before)
  })

  it('the child’s own sandbox and the tutor’s', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    expect(line(h)).toBe('')
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    expect(line(h)).toContain('Bring back')
    h.update({ phase: 'sandbox' })
    expect(line(h)).toBe('')
  })

  it.each([
    ['Electronics', electronicsLesson],
    ['a web page (no line there yet)', htmlLesson],
  ])('%s: nothing offered or stored', (_name, lesson) => {
    leave(joinClass(1, lesson()))
    expect(line(joinClass(2, lesson()))).toBe('')
    expect(kept()).toBeNull()
  })
})

// Nothing the child typed is replaced or dropped by what they did not type.
describe('no copy is ever lost', () => {
  const solution = (h) => actSync(() => h.result.current.handleShowCompleteCode())
  const swapsTo = (h, first, second) => {
    press(h, BRING)
    expect(h.result.current.code).toBe(first)
    press(h, UNDO)
    expect(h.result.current.code).toBe(second)
  }
  const drawn = (id) => ({
    version: 1,
    sprites: [{ ...arcadeDesign(id).sprites[0], id: undefined }],
  })
  // Authored sprites without ids: each load, stage and Reset gives them new ones.
  const idlessArcade = () => {
    const lesson = arcadeLesson()
    lesson.tasks[0].arcadeDesign = drawn('hero')
    return lesson
  }

  it('t1’s own work, while its screen shows the newer code of another task', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    type(h, 'one = 2')
    goTo(h, 't3')
    type(h, 'three = 2')
    goTo(h, 't1')
    expect(h.result.current.code).toBe('three = 2')
    swapsTo(h, 'mine = 1', 'one = 2')
    expect(readStored(taskKey('t1')).code).toBe('one = 2')
  })

  it.each([
    ['a stage', pythonLesson, (h) => actSync(() => h.result.current.handleShowCodeStage(0))],
    ['the solution', pythonLesson, solution],
    ['an Arcade Reset', idlessArcade, (h) => actSync(() => h.result.current.handleResetCode())],
    ['an Arcade solution', idlessArcade, solution],
    [
      'a tutor’s edit',
      pythonLesson,
      (h) => h.updateStudent({ teacherEditAppliedAt: 7, teacherEditApplyCode: 'tutor = 1' }),
    ],
  ])('today’s code, after %s over the last code and a reload', (_name, lesson, act) => {
    classWith(1, 'mine = 1', lesson())
    let h = joinClass(2, lesson())
    type(h, 'today = 2')
    press(h, BRING)
    act(h)
    leave(h)
    const { students } = h.props().session
    h = joinClass(2, lesson(), { students })
    expect(line(h)).toContain('Bring back')
    swapsTo(h, 'mine = 1', 'today = 2')
  })

  it('today’s code and drawings, after an Arcade Reset', () => {
    classWith(1, 'mine = 1', idlessArcade())
    const h = joinClass(2, idlessArcade())
    type(h, 'today = 2')
    actSync(() => h.result.current.handleArcadeDesignChange(arcadeDesign('ghost')))
    actSync(() => h.result.current.handleResetCode())
    swapsTo(h, 'mine = 1', 'today = 2')
    expect(h.result.current.arcadeDesign).toEqual(normalisedArcadeDesign('ghost'))
  })

  it('the first class’s code, after the solution and a tutor sandbox in the second', () => {
    classWith(1, 'mine = 1')
    let h = joinClass(2)
    solution(h)
    h.update({ phase: 'sandbox' })
    h.update({ phase: 'lesson' })
    leave(h)
    h = joinClass(3)
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
  })

  it('today’s code, when the class ends on the solution', () => {
    let h = joinClass(1)
    type(h, 'mine = 1')
    solution(h)
    leave(h)
    h = joinClass(2)
    press(h, BRING)
    expect(h.result.current.code).toBe('mine = 1')
  })

  it.each([
    ['only looked at', 'mine = 1'],
    ['worked on', 'mine = 1\nmore = 2'],
  ])('both, when the class ends with the last code back and %s', (_name, code) => {
    classWith(1, 'mine = 1')
    let h = joinClass(2)
    type(h, 'today = 2')
    press(h, BRING)
    type(h, code)
    leave(h)
    for (const createdAt of [3, 4]) {
      h = joinClass(createdAt)
      expect(h.result.current.code).toBe('print("start")')
      swapsTo(h, code, 'today = 2')
      press(h, BRING)
      leave(h)
    }
  })

  it('a version that loses its place to newer typing stays in `older`', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    type(h, 'today = 2')
    solution(h)
    type(h, 'after = 3')
    swapsTo(h, 'mine = 1', 'after = 3')
    expect(readStored(KEPT).t1.older.map(({ work }) => work)).toEqual(['today = 2'])
  })

  it('code replaced by a copy of a friend’s shared work', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    type(h, 'today = 2')
    actSync(() =>
      applySharedWorkspaceCopy({ code: 'friend = 1', moduleType: 'python' }, h.result.current)
    )
    expect(readStored(taskKey('t1')).code).toBe('friend = 1')
    swapsTo(h, 'mine = 1', 'today = 2')
  })
})

describe('storage', () => {
  it('holds hashes, not copies, of what the class put there', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    actSync(() => h.result.current.handleShowCompleteCode())
    expect(localStorage.getItem(KEPT)).not.toContain(JSON.stringify(h.result.current.code))
  })

  // A full disk: nothing more than `free` characters under all keys together.
  function limitStorage(room) {
    const setItem = Storage.prototype.setItem
    const used = () => storedKeys().reduce((sum, key) => sum + localStorage.getItem(key).length, 0)
    const limit = used() + room
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (used() - (localStorage.getItem(key)?.length ?? 0) + value.length > limit)
        throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, key, value)
    })
  }

  it('gives way to the task’s own save when it is full, and keeps both for this page', () => {
    classWith(1, `mine = "${'m'.repeat(500)}"`)
    const h = joinClass(2)
    limitStorage(20)
    const today = `today = "${'t'.repeat(300)}"`
    type(h, today)
    expect(readStored(taskKey('t1')).code).toBe(today)
    press(h, BRING)
    expect(h.result.current.code).toContain('mmm')
    press(h, UNDO)
    expect(h.result.current.code).toBe(today)
    expect(readStored(taskKey('t1')).code).toBe(today)
  })
  it('stays put when even its room is not enough for the save', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    limitStorage(5)
    expect(() => type(h, 'x'.repeat(5000))).toThrow('full')
    expect(readStored(KEPT).t1.last.work).toBe('mine = 1')
  })
})
