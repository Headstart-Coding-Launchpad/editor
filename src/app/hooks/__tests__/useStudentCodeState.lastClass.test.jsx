// Ryan, 29 Dec: in a second class of the same lesson (or after the tutor's Restart) a task opens on
// its starter, and that starter was saved over the child's code from the earlier class. The code is
// now kept (src/app/lastClassCode.js) and one line under the code row brings it back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import {
  ANON,
  actSync,
  fileKey,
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

  it('brings a web page’s files back together', () => {
    let h = joinClass(1, htmlLesson())
    actSync(() => h.result.current.handleFileChange('index.html', '<p>mine</p>'))
    actSync(() => h.result.current.handleFileChange('style.css', 'mine {}'))
    leave(h)
    h = joinClass(2, htmlLesson())
    actSync(() => h.result.current.saveCurrentWork())
    press(h, BRING)
    expect(h.result.current.files.map((f) => f.content)).toEqual(['<p>mine</p>', 'mine {}'])
    expect(readStored(fileKey('t1', 'style.css')).content).toBe('mine {}')
    press(h, UNDO)
    expect(h.result.current.files.map((f) => f.content)).toEqual(['<p>start</p>', 'p {}'])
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

  it('Electronics', () => {
    leave(joinClass(1, electronicsLesson()))
    expect(line(joinClass(2, electronicsLesson()))).toBe('')
    expect(kept()).toBeNull()
  })
})
