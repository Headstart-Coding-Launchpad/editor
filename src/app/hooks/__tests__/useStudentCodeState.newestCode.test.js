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
} from '../../../test/studentCodeStateHarness'
import {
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
