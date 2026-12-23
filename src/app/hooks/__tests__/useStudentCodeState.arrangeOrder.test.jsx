// A code_arrange board's sync effect runs before the hook loads the task it moved to (child
// effects first), while the slot still holds the previous task's files.
import { render } from '@testing-library/react'
import { act } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { useStudentCodeState } from '../useStudentCodeState'
import CodeArrangeTaskContainer from '../../../activities/code_arrange/CodeArrangeTaskContainer'
import { CODE_ARRANGE_SLOTS_FILENAME } from '../../../activities/code_arrange/definition'
import { getEffectiveLessonForTask } from '../../../shared/composedLesson'
import {
  IDENTITY,
  LESSON_ID,
  fileKey,
  makeSession,
  makeWriters,
  readStored,
  writeStored,
} from '../../../test/studentCodeStateHarness'
import { htmlLesson } from '../../../test/fixtures/studentCodeStateLessons'
import { HTML_CODE_ARRANGE_TASK } from '../../../test/fixtures/legacyActivityTasks'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

afterEach(() => localStorage.clear())

const ARRANGE = HTML_CODE_ARRANGE_TASK
const lesson = htmlLesson({ tasks: [htmlLesson().tasks[0], ARRANGE] })
const writers = makeWriters()
let cs

function Screen({ taskId }) {
  cs = useStudentCodeState({
    ...writers,
    badgeSignalWriters: writers,
    lessonId: LESSON_ID,
    lesson: getEffectiveLessonForTask(lesson, taskId),
    currentTaskId: taskId,
    viewingTaskId: null,
    phase: 'solo',
    identity: IDENTITY,
    effectiveIdentity: IDENTITY,
    session: makeSession(),
    connected: true,
    teacherPresentation: false,
    previewMode: false,
  })
  if (taskId !== ARRANGE.id) return null
  return (
    <CodeArrangeTaskContainer
      task={ARRANGE}
      cs={cs}
      currentTaskId={taskId}
      viewingTaskId={null}
      lesson={lesson}
    />
  )
}

it('never saves the previous task’s files under a task with a saved board', () => {
  const save = (name, content) => writeStored(fileKey(ARRANGE.id, name), { content })
  save('index.html', '<h1>Hello</h1>')
  save('style.css', 'mine {}')
  save(CODE_ARRANGE_SLOTS_FILENAME, JSON.stringify({ L1: 'L1', L2: 'L2' }))
  const view = render(<Screen taskId="t1" />)
  act(() => cs.handleFileChange('style.css', 'task one {}'))

  act(() => cs.resetForTaskChange())
  view.rerender(<Screen taskId={ARRANGE.id} />)

  expect(readStored(fileKey(ARRANGE.id, 'style.css')).content).toBe('mine {}')
  expect(cs.files.find((f) => f.name === 'style.css').content).toBe('mine {}')
  expect(readStored(fileKey(ARRANGE.id, 'index.html')).content).toContain('<p>Welcome')
})
