// Ryan, 29 Dec: a second class of the same lesson opens each task on its starter, which was then
// saved over the child's code from the earlier class. That code is now copied as the lesson opens
// (src/app/lastClassCode.js) and one line under the code row brings it back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import {
  ANON,
  actAsync,
  actSync,
  makeSession,
  mockModuleRun,
  personalSandboxKey,
  readStored,
  renderStudentCodeState,
  storedKeys,
  taskKey,
  writeStored,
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
const STARTER = 'print("start")'
const BRING = 'Bring back my last code'
const UNDO = 'Undo, show today’s code'

const session = ({ createdAt = 1, currentTaskId = 't1', ...rest } = {}) =>
  makeSession({ createdAt, currentTaskId, currentTaskStartedAt: 1, ...rest })

const type = (h, code) => actSync(() => h.result.current.handleCodeChange(code))
const solution = (h) => actSync(() => h.result.current.handleShowCompleteCode())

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
const openSolo = () =>
  renderStudentCodeState({ lesson: pythonLesson(), phase: 'solo', session: null })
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
function press(h, name, code) {
  const { unmount } = render(<LastCodeLine cs={h.result.current} />)
  fireEvent.click(screen.getByRole('button', { name }))
  unmount()
  expect(h.result.current.code).toBe(code)
  expect(readStored(taskKey('t1')).code).toBe(code)
}

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true))
afterEach(() => vi.restoreAllMocks())

describe.each([
  ['python', pythonLesson],
  ['turtle', turtleLesson],
  ['arcade', arcadeLesson],
])('a second class of the same lesson — %s', (_type, lesson) => {
  it('opens the starter, brings the last code back and undoes it, across reloads', () => {
    classWith(1, 'mine = 1', lesson())
    let h = joinClass(2, lesson())
    expect(h.result.current.code).toBe(lesson().tasks[0].starterCode)
    expect(line(h)).toContain('Your code from last time is saved.')
    type(h, 'today = 2')
    press(h, BRING, 'mine = 1')
    expect(line(h)).toContain('Your last code is back.')

    leave(h)
    h = joinClass(2, lesson())
    expect(h.result.current.code).toBe('mine = 1')
    press(h, UNDO, 'today = 2')

    leave(h)
    h = joinClass(2, lesson())
    expect(h.result.current.code).toBe('today = 2')
    press(h, BRING, 'mine = 1')
  })

  it('still has the first class’s code in a third when nothing was typed in the second', () => {
    classWith(1, 'mine = 1', lesson())
    classWith(2, null, lesson())
    press(joinClass(3, lesson()), BRING, 'mine = 1')
  })
})

describe('what is offered as the last code', () => {
  it('nothing in a first class, nor after a reload in it', () => {
    let h = joinClass(1)
    type(h, 'mine = 1')
    expect(line(h)).toBe('')
    leave(h)
    h = joinClass(1)
    type(h, 'mine = 2')
    expect(line(h)).toBe('')
  })

  it('the later class’s own code', () => {
    classWith(1, 'mine = 1')
    classWith(2, 'newer = 2')
    press(joinClass(3), BRING, 'newer = 2')
  })

  it.each([
    ['a stage', (h) => actSync(() => h.result.current.handleShowCodeStage(0))],
    ['the solution', solution],
    ['Reset', (h) => actSync(() => h.result.current.handleResetCode())],
    [
      'a tutor’s send to all',
      (h) => h.updateStudent({ remoteResetAction: 'stage_0', remoteResetPushedAt: 5 }),
    ],
    [
      'a tutor’s edit',
      (h) => h.updateStudent({ teacherEditAppliedAt: 7, teacherEditApplyCode: 'tutor = 1' }),
    ],
    ['a wiped editor', (h) => type(h, ' \n')],
    [
      'the starter typed back',
      (h) => {
        type(h, 'x')
        type(h, STARTER)
      },
    ],
    [
      'an undo with nothing typed',
      (h) => {
        press(h, BRING, 'mine = 1')
        press(h, UNDO, STARTER)
      },
    ],
  ])('not %s from the class between', (_name, act) => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    act(h)
    leave(h)
    press(joinClass(3), BRING, 'mine = 1')
  })

  it('not code carried in from the task before', () => {
    let h = joinClass(1)
    type(h, 'one = 1')
    goTo(h, 't2')
    type(h, 'two = 1')
    leave(h)
    leave(joinClass(2, pythonLesson(), { currentTaskId: 't2' }))
    h = joinClass(3, pythonLesson(), { currentTaskId: 't2' })
    expect(readStored(KEPT).t2.old.code).toBe('two = 1')
    expect(line(h)).toContain(BRING)
  })

  it('code typed at home, but never a solution shown there', () => {
    classWith(1, 'mine = 1')
    let solo = openSolo()
    expect(line(solo)).toBe('')
    solution(solo)
    leave(solo)
    let h = joinClass(2)
    press(h, BRING, 'mine = 1')
    leave(h)

    solo = openSolo()
    type(solo, 'home = 1')
    leave(solo)
    solo = openSolo()
    solution(solo)
    leave(solo)
    press(joinClass(3), BRING, 'home = 1')
  })

  it('every task’s, though the class never reaches it', () => {
    let h = joinClass(1)
    type(h, 'one = 1')
    goTo(h, 't3')
    type(h, 'three = 1')
    leave(h)
    leave(joinClass(2))
    h = joinClass(3)
    goTo(h, 't3')
    expect(h.result.current.code).toBe('# t3 starter')
    expect(readStored(KEPT)).toEqual({
      t1: { old: { code: 'one = 1' } },
      t3: { old: { code: 'three = 1' } },
    })
  })

  it('the class’s code after a Reset, when the tutor restarts it with the page open', () => {
    const h = joinClass(1)
    type(h, 'mine = 1')
    h.update({ phase: 'name-entry', session: session({ createdAt: 2 }) })
    h.update({ phase: 'lesson' })
    expect(h.result.current.code).toBe('mine = 1')
    actSync(() => h.result.current.handleResetCode())
    press(h, BRING, 'mine = 1')
  })

  it('not work in the child’s own sandbox or the tutor’s', () => {
    classWith(1, 'mine = 1')
    const h = joinClass(2)
    const kept = readStored(KEPT)
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    type(h, 'play = 1')
    expect(line(h)).toBe('')
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    h.update({ phase: 'sandbox' })
    type(h, 'class = 1')
    expect(line(h)).toBe('')
    h.update({ phase: 'lesson' })
    expect(readStored(KEPT)).toEqual(kept)
    leave(h)
    press(joinClass(3), BRING, 'mine = 1')
  })
})

describe('bringing it back', () => {
  const second = (options) => {
    classWith(1, 'mine = 1')
    return joinClass(2, pythonLesson(), options)
  }

  it('keeps what was typed today behind Undo, through the solution and a second press', () => {
    const h = second()
    type(h, 'today = 2')
    press(h, BRING, 'mine = 1')
    solution(h)
    press(h, BRING, 'mine = 1')
    press(h, UNDO, 'today = 2')
  })

  it('makes it the child’s own: typing on it ends Undo, and the next class offers it', () => {
    const h = second()
    press(h, BRING, 'mine = 1')
    type(h, 'mine = 1\nmore = 2')
    expect(line(h)).toContain(BRING)
    leave(h)
    press(joinClass(3), BRING, 'mine = 1\nmore = 2')
  })

  it('has an Undo in a class whose last code is the one Undo held', () => {
    let h = second()
    type(h, 'today = 2')
    press(h, BRING, 'mine = 1')
    press(h, UNDO, 'today = 2')
    leave(h)
    h = joinClass(3)
    press(h, BRING, 'today = 2')
    press(h, UNDO, STARTER)
  })

  it('keeps t1’s own work, while its screen shows the newer code of another task', () => {
    const h = second()
    type(h, 'one = 2')
    goTo(h, 't3')
    type(h, 'three = 2')
    goTo(h, 't1')
    expect(h.result.current.code).toBe('three = 2')
    press(h, BRING, 'mine = 1')
    press(h, UNDO, 'one = 2')
  })

  it('shows a watching tutor both ways, and clears the run and its pass', async () => {
    const h = second({ activeStudentView: ANON })
    mockModuleRun('python', ({ onOutput }) => {
      onOutput('hi')
      return { status: 'success' }
    })
    await actAsync(() => h.result.current.handleRun())
    expect(h.result.current.checkPassed).toBe(true)
    h.writers.logAttempt.mockClear()

    press(h, BRING, 'mine = 1')
    expect(h.writers.writeStudentCode).toHaveBeenLastCalledWith(ANON, 'mine = 1')
    expect(h.result.current.checkPassed).toBe(false)
    expect(h.result.current.output).toBe('')
    expect(readStored(taskKey('t1'))).toMatchObject({ output: '', runStatus: null })
    expect(h.writers.logAttempt).not.toHaveBeenCalled()

    press(h, UNDO, STARTER)
    expect(h.writers.writeStudentCode).toHaveBeenLastCalledWith(ANON, STARTER)
  })

  it('brings Arcade’s drawings with its code', () => {
    let h = joinClass(1, arcadeLesson())
    type(h, 'mine = 1')
    actSync(() => h.result.current.handleArcadeDesignChange(arcadeDesign('robot')))
    leave(h)
    h = joinClass(2, arcadeLesson())
    actSync(() => h.result.current.handleArcadeDesignChange(arcadeDesign('ghost')))
    press(h, BRING, 'mine = 1')
    expect(h.result.current.arcadeDesign).toEqual(normalisedArcadeDesign('robot'))
    expect(readStored(taskKey('t1')).arcadeDesign).toEqual(normalisedArcadeDesign('robot'))
    press(h, UNDO, 'player = 1')
    expect(h.result.current.arcadeDesign).toEqual(normalisedArcadeDesign('ghost'))
  })
})

describe('review faults', () => {
  const tutor = (code) => ({ teacherEditAppliedAt: 7, teacherEditApplyCode: code })

  it('keeps a newer circuit over an old tutor edit after a reload', () => {
    const board = (x) => JSON.stringify({ components: [{ id: x, type: 'led' }], wires: [] })
    const open = () =>
      renderStudentCodeState({
        lesson: electronicsLesson(),
        session: session({ student: tutor(board('tutor')) }),
      })
    let h = open()
    type(h, board('mine'))
    leave(h)
    h = open()
    expect(readStored(taskKey('t1')).code).toContain('mine')
    expect(h.result.current.code ?? '').not.toContain('tutor')
  })

  it('never gives Undo an earlier class’s code', () => {
    classWith(1, 'mine = 1')
    let h = joinClass(2)
    type(h, 'earlier = 2')
    press(h, BRING, 'mine = 1')
    type(h, 'later = 3')
    leave(h)
    h = joinClass(3)
    press(h, BRING, 'later = 3')
    press(h, UNDO, STARTER)
  })

  it.each([
    ['typing', () => {}],
    ['a Reset and typing', (h) => actSync(() => h.result.current.handleResetCode())],
  ])('keeps %s at home over the running class’s tutor edit', (_name, first) => {
    const student = tutor('tutor = 1')
    let h = joinClass(1, pythonLesson(), { student })
    type(h, 'mine = 1')
    leave(h)
    const solo = openSolo()
    first(solo)
    type(solo, 'home = 1')
    leave(solo)
    h = joinClass(1, pythonLesson(), { student })
    expect(h.result.current.code).toBe('home = 1')
  })
})

describe('where it stays away', () => {
  it.each([
    ['the presentation window', { teacherPresentation: true }],
    ['a preview', { previewMode: true }],
    ['a solo preview', { previewMode: true, phase: 'solo' }],
  ])('%s', (_name, options) => {
    classWith(1, 'mine = 1')
    const before = storedKeys()
    const h = renderStudentCodeState({
      lesson: pythonLesson(),
      session: session({ createdAt: 2 }),
      ...options,
    })
    type(h, 'shown = 1')
    expect(line(h)).toBe('')
    expect(storedKeys()).toEqual(before)
  })

  it.each([
    ['Electronics', electronicsLesson, (h) => type(h, '{}')],
    [
      'a web page',
      htmlLesson,
      (h) => actSync(() => h.result.current.handleFileChange('index.html', '<p>mine</p>')),
    ],
  ])('%s: nothing offered or stored', (_name, lesson, edit) => {
    const h = joinClass(1, lesson())
    edit(h)
    leave(h)
    expect(line(joinClass(2, lesson()))).toBe('')
    expect(readStored(KEPT)).toBeNull()
  })

  it('the same class after a while solo: the child’s own code simply opens', () => {
    classWith(1, 'mine = 1')
    const solo = openSolo()
    type(solo, 'home = 1')
    leave(solo)
    expect(joinClass(1).result.current.code).toBe('home = 1')
  })
})

describe('full storage', () => {
  /** A full disk: no more than `room` characters over what is stored now. */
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
  const LONG = `today = "${'t'.repeat(300)}"`

  it('still saves typing, and leaves it on screen when there is no room to keep it', () => {
    classWith(1, `mine = "${'m'.repeat(500)}"`)
    const h = joinClass(2)
    const { code } = readStored(KEPT).t1.old
    limitStorage(20)
    type(h, LONG)
    expect(readStored(taskKey('t1')).code).toBe(LONG)
    press(h, BRING, LONG)
    expect(code).not.toBe(LONG)
  })

  it('does not swap when saving the last code would push out what it replaces', () => {
    classWith(1, `mine = "${'m'.repeat(500)}"`)
    const h = joinClass(2)
    type(h, 'today = 2')
    limitStorage(80)
    press(h, BRING, 'today = 2')
  })

  it('still saves sandbox work, at the cost of another lesson’s last code', () => {
    writeStored('headstart_other_lastclass_x', { t1: { old: { code: 'o'.repeat(400) } } })
    const h = joinClass(1)
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    limitStorage(20)
    type(h, LONG)
    expect(readStored(personalSandboxKey()).code).toBe(LONG)
    expect(readStored('headstart_other_lastclass_x')).toBeNull()
  })
})
