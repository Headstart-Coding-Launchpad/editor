// Ryan, 9 Dec: "Code should ideally never be lost. When a child goes forward a task and then
// back, they keep the newest code." In a live lesson a code task the child has already been on
// in this run loads the newest code (the last task of its module the child was on); a task not
// reached yet starts as before (starter or carryCodeFrom). Solo keeps its own-save rule.
import { describe, expect, it, vi } from 'vitest'
import {
  actSync,
  fileKey,
  readStored,
  renderStudentCodeState,
  taskKey,
  writeStored,
} from '../../../test/studentCodeStateHarness'
import {
  EMPTY_ARCADE_DESIGN,
  arcadeLesson,
  htmlFile,
  htmlLesson,
  normalisedArcadeDesign,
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

// As StudentView's handleSoloNavigate: save the task being left, then move.
function goTo(h, taskId) {
  actSync(() => h.result.current.saveCurrentWork())
  h.update({ currentTaskId: taskId })
}

describe.each([
  ['python', pythonLesson],
  ['turtle', turtleLesson],
])('newest code follows the child — %s', (_type, lesson) => {
  it('going back to a task brings the newest code, and forward again keeps it', () => {
    const h = renderStudentCodeState({ lesson: lesson(), currentTaskId: 't1' })
    actSync(() => h.result.current.handleCodeChange('print("one")'))
    goTo(h, 't3')
    // Not reached yet in this run: the starter, as today.
    expect(h.result.current.code).toBe('# t3 starter')
    actSync(() => h.result.current.handleCodeChange('print("newest")'))
    goTo(h, 't1')
    expect(h.result.current.code).toBe('print("newest")')
    actSync(() => h.result.current.handleCodeChange('print("newest 2")'))
    goTo(h, 't3')
    expect(h.result.current.code).toBe('print("newest 2")')
    // Each task keeps its own save; leaving t1 saved the newest code to it.
    expect(readStored(taskKey('t1')).code).toBe('print("newest 2")')
  })

  it('a task not reached yet still carries from carryCodeFrom', () => {
    const h = renderStudentCodeState({ lesson: lesson(), currentTaskId: 't1' })
    actSync(() => h.result.current.handleCodeChange('print("one")'))
    goTo(h, 't2')
    expect(h.result.current.code).toBe('print("one")')
  })

  it('an information task in between does not lose the newest code', () => {
    const l = lesson()
    l.tasks.splice(2, 0, { id: 'info', title: 'Read', taskType: 'information' })
    const h = renderStudentCodeState({ lesson: l, currentTaskId: 't1' })
    goTo(h, 't3')
    actSync(() => h.result.current.handleCodeChange('print("newest")'))
    goTo(h, 'info')
    expect(h.result.current.code).toBe('')
    goTo(h, 't1')
    expect(h.result.current.code).toBe('print("newest")')
  })

  it('solo is unchanged: going back restores that task’s own save', () => {
    const h = renderStudentCodeState({ lesson: lesson(), currentTaskId: 't1', phase: 'solo' })
    actSync(() => h.result.current.handleCodeChange('print("one")'))
    goTo(h, 't3')
    actSync(() => h.result.current.handleCodeChange('print("three")'))
    goTo(h, 't1')
    expect(h.result.current.code).toBe('print("one")')
  })
})

describe('newest code follows the child — html and arcade', () => {
  it('html carries the newest files back, file by file', () => {
    const h = renderStudentCodeState({ lesson: htmlLesson(), currentTaskId: 't1' })
    goTo(h, 't2')
    actSync(() => h.result.current.handleFileChange('index.html', '<h1>newest</h1>'))
    goTo(h, 't1')
    // t2's style.css is what it carried from t1 (t2 carries from t1).
    expect(h.result.current.files).toEqual([
      htmlFile('<h1>newest</h1>'),
      htmlFile('p {}', 'style.css', 'css'),
    ])
    expect(readStored(fileKey('t2', 'index.html')).content).toBe('<h1>newest</h1>')
  })

  it('arcade brings the newest code with the design it was made with', () => {
    const l = arcadeLesson()
    delete l.tasks[1].carryCodeFrom
    const h = renderStudentCodeState({ lesson: l, currentTaskId: 't1' })
    goTo(h, 't2')
    actSync(() => h.result.current.handleCodeChange('player = 7'))
    actSync(() => h.result.current.handleArcadeDesignChange(normalisedArcadeDesign('mine')))
    goTo(h, 't1')
    expect(h.result.current.code).toBe('player = 7')
    expect(h.result.current.arcadeDesign).toEqual(normalisedArcadeDesign('mine'))
  })

  it('a composed lesson follows the newest code per module, never across modules', () => {
    const l = {
      id: 'lesson-1',
      type: 'composed',
      title: 'composed',
      tasks: [
        { id: 'c1', title: 'P1', moduleType: 'python', starterCode: '# c1' },
        { id: 'c2', title: 'T1', moduleType: 'turtle', starterCode: '# c2' },
        { id: 'c3', title: 'P2', moduleType: 'python', starterCode: '# c3' },
      ],
    }
    const h = renderStudentCodeState({ lesson: l, currentTaskId: 'c1' })
    actSync(() => h.result.current.handleCodeChange('a = 1'))
    goTo(h, 'c2')
    actSync(() => h.result.current.handleCodeChange('t = 1'))
    goTo(h, 'c3')
    expect(h.result.current.code).toBe('# c3')
    actSync(() => h.result.current.handleCodeChange('a = 3'))
    goTo(h, 'c1')
    expect(h.result.current.code).toBe('a = 3')
    goTo(h, 'c2')
    expect(h.result.current.code).toBe('t = 1')
  })
})

// Code review, 9 Dec: fallbacks, repeat loads, borrowed code left unedited, Arcade art, resets.
describe('newest code follows the child — edge cases', () => {
  const leaveCalls = (h) =>
    h.writers.logAttempt.mock.calls.filter(([, , payload]) => payload?.auto === 'leave')

  it('5 -> 3 unedited -> 5 keeps the newest code, and 3 keeps its own save', () => {
    const h = renderStudentCodeState({ lesson: pythonLesson(), currentTaskId: 't1' })
    actSync(() => h.result.current.handleCodeChange('print("one")'))
    goTo(h, 't3')
    actSync(() => h.result.current.handleCodeChange('print("newest")'))
    goTo(h, 't1')
    expect(h.result.current.code).toBe('print("newest")')
    // The editor syncing the loaded code back is not an edit (and saves nothing).
    actSync(() => h.result.current.handleCodeChange('print("newest")'))
    goTo(h, 't3')
    expect(h.result.current.code).toBe('print("newest")')
    goTo(h, 't1')
    expect(h.result.current.code).toBe('print("newest")')
    // Never edited on t1, so its save is still the child's own t1 code.
    goTo(h, 't3')
    expect(readStored(taskKey('t1')).code).toBe('print("one")')
  })

  it('borrowed code left unedited is not auto-checked or logged for the older task', () => {
    const check = { type: 'code', operator: 'contains', value: 'for', hint: 'Use a loop' }
    const l = pythonLesson()
    l.tasks[0] = { ...l.tasks[0], check, codeStages: undefined }
    const h = renderStudentCodeState({ lesson: l, currentTaskId: 't1' })
    actSync(() => h.result.current.handleCodeChange('x = 1'))
    goTo(h, 't3')
    actSync(() => h.result.current.handleCodeChange('for i in range(3): pass'))
    goTo(h, 't1')
    actSync(() => h.result.current.autoCheckOnLeave())
    expect(leaveCalls(h)).toEqual([])
    // Once the child edits it, it is theirs: checked and saved as usual.
    actSync(() => h.result.current.handleCodeChange('for i in range(4): pass'))
    actSync(() => h.result.current.autoCheckOnLeave())
    expect(leaveCalls(h)).toHaveLength(1)
  })

  it('falls back to the revisited task’s own save when the newest save is missing', () => {
    const h = renderStudentCodeState({ lesson: pythonLesson(), currentTaskId: 't1' })
    actSync(() => h.result.current.handleCodeChange('print("one")'))
    goTo(h, 't3')
    actSync(() => h.result.current.handleCodeChange('print("newest")'))
    localStorage.removeItem(taskKey('t3'))
    h.update({ currentTaskId: 't1' })
    expect(h.result.current.code).toBe('print("one")')
  })

  it('a repeat load of the current task is not a revisit (first visit stays the starter)', () => {
    writeStored(taskKey('t3'), { code: 'print("old run")' })
    const h = renderStudentCodeState({ lesson: pythonLesson(), currentTaskId: 't1' })
    goTo(h, 't3')
    expect(h.result.current.code).toBe('# t3 starter')
    h.update({ phase: 'waiting' })
    h.update({ phase: 'lesson' })
    expect(h.result.current.code).toBe('# t3 starter')
  })

  it('leaving the personal sandbox on a first visit opens the starter, not the sandbox or an old save', () => {
    writeStored(taskKey('t1'), { code: 'print("old run")' })
    const h = renderStudentCodeState({ lesson: pythonLesson(), currentTaskId: 't1' })
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    actSync(() => h.result.current.handleCodeChange('print("sandbox")'))
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    expect(h.result.current.code).toBe('print("start")')
  })

  it('leaving the personal sandbox after editing the task brings the edit back', () => {
    const h = renderStudentCodeState({ lesson: pythonLesson(), currentTaskId: 't1' })
    actSync(() => h.result.current.handleCodeChange('print("mine")'))
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    actSync(() => h.result.current.handleCodeChange('print("sandbox")'))
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    expect(h.result.current.code).toBe('print("mine")')
  })

  it('html: a file the newest task lacks comes from the revisited task’s own save', () => {
    const l = htmlLesson()
    l.tasks[1] = { ...l.tasks[1], starterFiles: [htmlFile('<p>t2</p>')] }
    delete l.tasks[1].carryCodeFrom
    const h = renderStudentCodeState({ lesson: l, currentTaskId: 't1' })
    actSync(() => h.result.current.handleFileChange('style.css', 'p { color: red }'))
    goTo(h, 't2')
    actSync(() => h.result.current.handleFileChange('index.html', '<h1>newest</h1>'))
    goTo(h, 't1')
    expect(h.result.current.files).toEqual([
      htmlFile('<h1>newest</h1>'),
      htmlFile('p { color: red }', 'style.css', 'css'),
    ])
    // An echo of the loaded file is not an edit: t1's own index.html save is kept.
    actSync(() => h.result.current.handleFileChange('index.html', '<h1>newest</h1>'))
    goTo(h, 't2')
    expect(readStored(fileKey('t1', 'index.html')).content).toBe('<p>start</p>')
  })

  it('arcade: the newest design comes as it is, so a deleted sprite stays deleted', () => {
    // t2 carries from t1 (whose starter art is the "starter" sprite).
    const h = renderStudentCodeState({ lesson: arcadeLesson(), currentTaskId: 't1' })
    goTo(h, 't2')
    actSync(() => h.result.current.handleCodeChange('player = 8'))
    actSync(() => h.result.current.handleArcadeDesignChange(EMPTY_ARCADE_DESIGN))
    goTo(h, 't1')
    expect(h.result.current.code).toBe('player = 8')
    expect(h.result.current.arcadeDesign).toEqual(EMPTY_ARCADE_DESIGN)
    goTo(h, 't2')
    expect(h.result.current.arcadeDesign).toEqual(EMPTY_ARCADE_DESIGN)
  })

  it('a tutor reset after the load still wins', () => {
    const h = renderStudentCodeState({ lesson: pythonLesson(), currentTaskId: 't1' })
    goTo(h, 't3')
    actSync(() => h.result.current.handleCodeChange('print("newest")'))
    goTo(h, 't1')
    expect(h.result.current.code).toBe('print("newest")')
    h.updateStudent({ remoteResetPushedAt: 1, remoteResetAction: 'stage_0' })
    expect(h.result.current.code).toBe('# stage 0')
    h.updateStudent({ remoteResetPushedAt: 2, remoteResetAction: 'starter' })
    expect(h.result.current.code).toBe('print("start")')
  })
})
