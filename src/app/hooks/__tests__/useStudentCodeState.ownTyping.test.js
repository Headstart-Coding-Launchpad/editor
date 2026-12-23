// Ryan, 22 Dec: a child types in a live lesson, reloads, and must get their own code back, not the
// starter (which was then saved over their copy). Only their own typing in this class counts
// (src/app/ownTyping.js) or a tutor edit, which applies once. After a reset, stage or solution,
// and in a new class, a task loads as it did before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actSync,
  fileKey,
  makeSession,
  readStored,
  renderStudentCodeState,
  taskKey,
  writeStored,
} from '../../../test/studentCodeStateHarness'
import {
  arcadeLesson,
  htmlFile,
  htmlLesson,
  pythonLesson,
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

const CLASS = 1000
const MARKS = `headstart_lesson-1_typed_${ANON}`

const session = ({ createdAt = CLASS, student = {}, currentTaskId = 't1', ...rest } = {}) =>
  makeSession({ createdAt, currentTaskId, student, currentTaskStartedAt: 1, ...rest })

function open(lesson, options = {}) {
  const { currentTaskId = 't1', phase = 'lesson', ...rest } = options
  return renderStudentCodeState({
    lesson,
    currentTaskId,
    phase,
    session: session({ currentTaskId, ...rest }),
  })
}

const type = (h, code) => actSync(() => h.result.current.handleCodeChange(code))

/** The page is closed and opened again; its editor then reports the code it was given. */
function reload(h, lesson, options) {
  h.unmount()
  const next = open(lesson, options)
  type(next, next.result.current.code)
  actSync(() => next.result.current.saveCurrentWork())
  return next
}

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true))
afterEach(() => vi.restoreAllMocks())

describe.each([
  ['python', pythonLesson],
  ['turtle', turtleLesson],
  ['arcade', arcadeLesson],
])('a live reload — %s', (_type, lesson) => {
  it("gives the child's own code back and leaves the stored copy", () => {
    let h = open(lesson())
    type(h, 'mine = 1')
    h = reload(h, lesson())
    expect(h.result.current.code).toBe('mine = 1')
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
  })

  it('opens the starter in a new class', () => {
    let h = open(lesson())
    const starter = h.result.current.code
    type(h, 'mine = 1')
    h = reload(h, lesson(), { createdAt: CLASS + 1 })
    expect(h.result.current.code).toBe(starter)
  })

  it('opens the starter after Reset', () => {
    let h = open(lesson())
    const starter = h.result.current.code
    type(h, 'mine = 1')
    actSync(() => h.result.current.handleResetCode())
    h = reload(h, lesson())
    expect(h.result.current.code).toBe(starter)
  })
})

describe('a live reload — html', () => {
  const page = (h) => Object.fromEntries(h.result.current.files.map((f) => [f.name, f.content]))
  const edit = (h, content) =>
    actSync(() => h.result.current.handleFileChange('index.html', content))
  const stored = () => readStored(fileKey('t1', 'index.html')).content
  const tutorReset = { remoteResetAction: 'starter', remoteResetPushedAt: 5 }
  function reopen(h, options) {
    h.unmount()
    // As the app does: the student's record is there before the lesson opens.
    const next = open(htmlLesson(), { ...options, phase: 'loading' })
    next.update({ phase: 'lesson' })
    actSync(() => next.result.current.saveCurrentWork())
    return next
  }

  it("gives the child's own files back and leaves the stored copy", () => {
    let h = open(htmlLesson())
    edit(h, '<p>mine</p>')
    h = reopen(h)
    expect(page(h)).toEqual({ 'index.html': '<p>mine</p>', 'style.css': 'p {}' })
    expect(stored()).toBe('<p>mine</p>')
  })

  it('opens the starter in a new class', () => {
    let h = open(htmlLesson())
    edit(h, '<p>mine</p>')
    h = reopen(h, { createdAt: CLASS + 1 })
    expect(page(h)['index.html']).toBe('<p>start</p>')
  })

  it('opens the starter after Reset', () => {
    let h = open(htmlLesson())
    edit(h, '<p>mine</p>')
    actSync(() => h.result.current.handleResetCode())
    h = reopen(h)
    expect(page(h)['index.html']).toBe('<p>start</p>')
  })

  it.each([
    ['Reset', (h) => actSync(() => h.result.current.handleResetCode())],
    ['a tutor reset', (h) => h.updateStudent(tutorReset)],
  ])('keeps untouched files from before %s away', (_name, act) => {
    let h = open(htmlLesson())
    actSync(() => h.result.current.handleFileChange('style.css', 'old {}'))
    act(h)
    edit(h, '<p>mine</p>')
    h = reopen(h, { student: h.props().session.students[ANON] })
    expect(page(h)).toEqual({ 'index.html': '<p>mine</p>', 'style.css': 'p {}' })
  })

  const tutorEdit = {
    teacherEditApplyFiles: { index__dot__html: '<p>tutor</p>' },
    teacherEditAppliedAt: 5,
  }

  it('lets a tutor edit take the mark, and not replace what was typed after it', () => {
    let h = open(htmlLesson())
    edit(h, '<p>mine</p>')
    h.updateStudent(tutorEdit)
    expect(page(h)['index.html']).toBe('<p>tutor</p>')
    expect(readStored(MARKS).tasks).toEqual({ t1: 5 })
    edit(h, '<p>newer</p>')
    h = reopen(h, { student: h.props().session.students[ANON] })
    expect(page(h)['index.html']).toBe('<p>newer</p>')
    expect(stored()).toBe('<p>newer</p>')
  })

  it.each([
    ['Reset', (h) => actSync(() => h.result.current.handleResetCode()), '<p>start</p>'],
    ['Show stage', (h) => actSync(() => h.result.current.handleShowCodeStage(0)), '<p>start</p>'],
    ['a tutor reset', (h) => h.updateStudent(tutorReset), '<p>start</p>'],
  ])('never puts an old tutor edit back after %s', (_name, act, shown) => {
    let h = open(htmlLesson())
    h.updateStudent(tutorEdit)
    act(h)
    h = reopen(h, { student: h.props().session.students[ANON] })
    expect(page(h)['index.html']).toBe(shown)
  })

  it('never puts an applied tutor edit onto the class’s next task', () => {
    const lesson = htmlLesson()
    lesson.tasks[1].carryCodeFrom = null // a carried edit is the child's own work by then
    const h = open(lesson)
    h.updateStudent(tutorEdit)
    const student = h.props().session.students[ANON]
    h.unmount()
    const next = open(lesson, { student, currentTaskId: 't2' })
    expect(readStored(fileKey('t2', 'index.html'))?.content).not.toBe('<p>tutor</p>')
    expect(page(next)['index.html']).not.toBe('<p>tutor</p>')
  })

  it('gives an applied tutor edit back after a reload', () => {
    let h = open(htmlLesson())
    h.updateStudent(tutorEdit)
    h = reopen(h, { student: h.props().session.students[ANON] })
    expect(page(h)['index.html']).toBe('<p>tutor</p>')
    expect(stored()).toBe('<p>tutor</p>')
  })

  it('waits for the class’s task before a tutor edit lands', () => {
    const h = renderStudentCodeState({
      lesson: htmlLesson(),
      currentTaskId: 't1',
      session: session({ currentTaskId: 't2', student: tutorEdit }),
    })
    expect(readStored(fileKey('t1', 'index.html'))?.content).not.toBe('<p>tutor</p>')
    h.update({ currentTaskId: 't2' })
    expect(page(h)['index.html']).toBe('<p>tutor</p>')
  })

  describe('a file a stage adds', () => {
    const lesson = () => {
      const base = htmlLesson()
      const [first, ...rest] = base.tasks
      const stage = {
        label: 'With a script',
        files: [
          htmlFile('<script src="app.js"></script>'),
          htmlFile('p {}', 'style.css', 'css'),
          htmlFile('go()', 'app.js', 'js'),
        ],
      }
      return { ...base, tasks: [{ ...first, codeStages: [stage] }, ...rest] }
    }
    const reopened = (h) => {
      h.unmount()
      return open(lesson())
    }
    const shown = () => {
      const h = open(lesson())
      actSync(() => h.result.current.handleShowCodeStage(0))
      return h
    }

    it('comes back with the child’s work', () => {
      let h = shown()
      actSync(() => h.result.current.handleFileChange('app.js', 'mine()'))
      h = reopened(h)
      expect(page(h)['app.js']).toBe('mine()')
    })

    const linked = () => {
      const h = shown()
      actSync(() => h.result.current.handleFileChange('app.js', 'mine()'))
      h.unmount()
    }

    it('comes back in solo', () => {
      linked()
      const h = open(lesson(), { phase: 'solo' })
      expect(page(h)['app.js']).toBe('mine()')
    })

    it('comes back on a revisit', () => {
      const h = shown()
      h.update({ currentTaskId: 't2' })
      h.update({ currentTaskId: 't1' })
      expect(page(h)['app.js']).toBe('go()')
    })

    const tutorFiles = {
      teacherEditApplyFiles: {
        index__dot__html: '<p>tutor</p>',
        style__dot__css: 'p {}',
        app__dot__js: 'tutor()',
      },
      teacherEditAppliedAt: 5,
    }
    const edited = () => {
      const h = shown()
      h.updateStudent(tutorFiles)
      return h
    }
    const back = (h) => {
      const student = h.props().session.students[ANON]
      h.unmount()
      return open(lesson(), { student })
    }

    it('comes back when a tutor edit had it, though no page names it', () => {
      const h = back(edited())
      expect(page(h)['app.js']).toBe('tutor()')
    })

    it('from a tutor edit stays away after Reset', () => {
      let h = edited()
      actSync(() => h.result.current.handleResetCode())
      edit(h, '<p>mine</p>')
      h = back(h)
      expect(Object.keys(page(h))).toEqual(['index.html', 'style.css'])
    })

    it('stays away after Reset', () => {
      let h = shown()
      actSync(() => h.result.current.handleResetCode())
      edit(h, '<p>mine</p>')
      h = reopened(h)
      expect(Object.keys(page(h))).toEqual(['index.html', 'style.css'])
    })
  })

  it.each([
    ['a stage', (h) => actSync(() => h.result.current.handleShowCodeStage(0))],
    ['the solution', (h) => actSync(() => h.result.current.handleShowCompleteCode())],
    ['a tutor reset', (h) => h.updateStudent(tutorReset)],
  ])('forgets the mark after %s', (_name, act) => {
    const h = open(htmlLesson())
    edit(h, '<p>mine</p>')
    act(h)
    expect(readStored(MARKS).tasks).toEqual({})
  })
})

describe('what forgets the mark', () => {
  const typed = () => {
    const h = open(pythonLesson())
    type(h, 'mine = 1')
    expect(readStored(MARKS).tasks.t1).toBeDefined()
    return h
  }

  it.each([
    ['a stage', (h) => actSync(() => h.result.current.handleShowCodeStage(0))],
    ['the solution', (h) => actSync(() => h.result.current.handleShowCompleteCode())],
    [
      'a tutor reset',
      (h) => h.updateStudent({ remoteResetAction: 'starter', remoteResetPushedAt: 5 }),
    ],
  ])('%s', (_name, act) => {
    const h = typed()
    act(h)
    expect(readStored(MARKS).tasks).toEqual({})
  })

  it('a tutor edit keeps it, as the save is then the edit', () => {
    const h = typed()
    h.updateStudent({ teacherEditApplyCode: 'tutor = 1', teacherEditAppliedAt: 5 })
    expect(readStored(MARKS).tasks).toEqual({ t1: 5 })
  })

  it("but not a Reset in the tutor's sandbox", () => {
    const h = typed()
    h.update({ phase: 'sandbox' })
    actSync(() => h.result.current.handleResetCode())
    expect(readStored(MARKS).tasks.t1).toBeDefined()
  })
})

describe("a tutor's old edit and a reload", () => {
  const edit = (at) => ({ teacherEditApplyCode: 'tutor = 1', teacherEditAppliedAt: at })

  it('does not replace what the child typed after it', () => {
    let h = open(pythonLesson())
    type(h, 'mine = 1')
    h.updateStudent(edit(Date.now() + 60_000)) // the tutor's clock is ahead of the child's
    type(h, 'tutor = 1\nnewer = 2')
    h = reload(h, pythonLesson(), { student: h.props().session.students[ANON] })
    expect(h.result.current.code).toBe('tutor = 1\nnewer = 2')
    expect(readStored(taskKey('t1')).code).toBe('tutor = 1\nnewer = 2')
  })

  it('does not come back after Reset', () => {
    let h = open(pythonLesson())
    const starter = h.result.current.code
    h.updateStudent(edit(5))
    actSync(() => h.result.current.handleResetCode())
    h = reload(h, pythonLesson(), { student: h.props().session.students[ANON] })
    expect(h.result.current.code).toBe(starter)
  })

  it.each([
    ['python', pythonLesson, edit(5), (h) => h.result.current.code, 'tutor = 1'],
    [
      'html',
      htmlLesson,
      { teacherEditApplyFiles: { index__dot__html: '<p>tutor</p>' }, teacherEditAppliedAt: 5 },
      (h) => h.result.current.files[0].content,
      '<p>tutor</p>',
    ],
  ])('lands on the task after arriving in My sandbox (%s)', (_name, lesson, sent, shown, want) => {
    let h = open(lesson())
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    h.updateStudent(sent)
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    const student = h.props().session.students[ANON]
    h.unmount()
    h = open(lesson(), { student })
    expect(shown(h)).toBe(want)
  })

  it('on a revisit is the newest code, not another task’s older code', () => {
    const h = open(pythonLesson())
    const moveTo = (currentTaskId) =>
      h.update({ currentTaskId, session: { ...h.props().session, currentTaskId } })
    moveTo('t2')
    type(h, 'older = 1')
    moveTo('t1')
    expect(h.result.current.code).toBe('older = 1')
    h.updateStudent(edit(5))
    moveTo('t2')
    moveTo('t1')
    expect(h.result.current.code).toBe('tutor = 1')
  })

  it('still lands when the child was away for it', () => {
    let h = open(pythonLesson())
    type(h, 'mine = 1')
    h = reload(h, pythonLesson(), { student: edit(Date.now() + 1) })
    expect(h.result.current.code).toBe('tutor = 1')
  })

  it('lands when made while away, though the child’s clock is ahead of the tutor’s', () => {
    let h = open(pythonLesson())
    type(h, 'mine = 1')
    h = reload(h, pythonLesson(), { student: edit(Date.now() - 60_000) })
    expect(h.result.current.code).toBe('tutor = 1')
  })

  it('lands when it is made while the child is here, whatever the clocks say', () => {
    const h = open(pythonLesson())
    type(h, 'mine = 1')
    h.updateStudent(edit(5))
    expect(h.result.current.code).toBe('tutor = 1')
  })

  it('waits for the class’s task, so it never lands on the first one', () => {
    writeStored(taskKey('t1'), { code: 'first = 1' })
    const h = renderStudentCodeState({
      lesson: pythonLesson(),
      currentTaskId: 't1',
      session: session({ currentTaskId: 't3', student: edit(5) }),
    })
    expect(readStored(taskKey('t1')).code).not.toBe('tutor = 1')
    h.update({ currentTaskId: 't3' })
    expect(h.result.current.code).toBe('tutor = 1')
    expect(readStored(taskKey('t3')).code).toBe('tutor = 1')
  })

  it('is not applied before the lesson has opened', () => {
    writeStored(taskKey('t1'), { code: 'first = 1' })
    renderStudentCodeState({
      lesson: pythonLesson(),
      currentTaskId: 't1',
      phase: 'waiting',
      session: session({ currentTaskId: 't3', student: edit(5) }),
    })
    expect(readStored(taskKey('t1')).code).toBe('first = 1')
  })
})

describe('a tutor’s reset made while the child was reloading or away', () => {
  const reset = (remoteResetAction) => ({ remoteResetAction, remoteResetPushedAt: 5 })

  /** Close the page, then open it again as the app does: the record before the lesson. */
  function reopen(h, student, currentTaskId, rest) {
    h.unmount()
    const next = open(pythonLesson(), { ...rest, student, currentTaskId, phase: 'loading' })
    next.update({ phase: 'lesson' })
    return next
  }
  function comeBack(student, currentTaskId, rest) {
    const h = open(pythonLesson())
    type(h, 'mine = 1')
    return reopen(h, student, currentTaskId, rest)
  }

  it.each(['starter', 'stage_0', 'complete'])('%s: the old save stays away', (action) => {
    const h = comeBack(reset(action))
    expect(h.result.current.code).not.toBe('mine = 1')
    expect(readStored(MARKS).tasks).toEqual({})
  })

  it.each(['reveal_live', 'reveal_stage_0'])('%s replaces nothing', (action) => {
    expect(comeBack(reset(action)).result.current.code).toBe('mine = 1')
  })

  it('leaves another task’s mark', () => {
    const h = comeBack(reset('starter'), 't3')
    expect(readStored(MARKS).tasks.t1).toBeDefined()
    h.update({ currentTaskId: 't1' })
    expect(h.result.current.code).toBe('mine = 1')
  })

  // The reset may have been of an earlier task: keep the work (a tutor can reset again).
  it.each([10, undefined])('made before this task started (%s): the work stays', (startedAt) => {
    const h = comeBack(reset('starter'), 't1', { currentTaskStartedAt: startedAt })
    expect(h.result.current.code).toBe('mine = 1')
    expect(readStored(taskKey('t1')).code).toBe('mine = 1')
  })

  it('does not undo what the child typed after seeing it', () => {
    let h = open(pythonLesson())
    h.updateStudent(reset('starter'))
    type(h, 'mine = 1')
    h = reopen(h, reset('starter'))
    expect(h.result.current.code).toBe('mine = 1')
  })

  it('once seen here, keeps the marks of the other tasks', () => {
    let h = open(pythonLesson())
    type(h, 'mine = 1')
    h.update({ currentTaskId: 't3' })
    h.updateStudent(reset('starter'))
    h = reopen(h, reset('starter'))
    expect(h.result.current.code).toBe('mine = 1')
  })
})

describe('a mark that cannot be saved', () => {
  it('leaves typing, resetting and reloading working as they did before', () => {
    const set = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (key, value) {
      if (key === MARKS) throw new DOMException('full', 'QuotaExceededError')
      return set.call(this, key, value)
    })
    let h = open(pythonLesson())
    const starter = h.result.current.code
    type(h, 'mine = 1')
    actSync(() => h.result.current.handleResetCode())
    h = reload(h, pythonLesson())
    expect(h.result.current.code).toBe(starter)
  })
})
