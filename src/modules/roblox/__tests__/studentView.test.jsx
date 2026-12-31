import { render, screen, waitFor, renderHook } from '@testing-library/react'
import { useTaskRecording } from '../../../app/components/RecordingPartPlayer'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import StudentView from '../../../app/views/StudentView'
import TeacherEditorPanel from '../../../app/views/teacher/TeacherEditorPanel'

// A class can mix children on the Studio panel with children on the website, so the real
// StudentView must show a website child every step, code block, check line and hint, and run the
// lesson's quizzes as in any other lesson. Only Firebase-backed hooks are mocked.
const mocks = vi.hoisted(() => ({ session: null, identity: null }))

vi.mock('../../../shared/lessonService', () => ({
  fetchLessonById: vi.fn(() => Promise.resolve(null)),
  findSoloCompanion: vi.fn(() => Promise.resolve(null)),
  applyLessonOverride: (lesson, overrideTasks) =>
    overrideTasks ? { ...lesson, tasks: overrideTasks } : lesson,
}))
const noAssets = { loading: false, error: null, refresh: () => Promise.resolve() }
vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({ storageAssets: [], folderAssets: [], ...noAssets }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({
    typeStorageAssets: [],
    defaultSprites: [],
    defaultBackdrops: [],
    ...noAssets,
  }),
}))
vi.mock('../../../app/hooks/useSession', () => ({ useSession: () => mocks.session }))
vi.mock('../../../app/hooks/useIdentity', () => ({ useIdentity: () => mocks.identity }))

// A live session on task `currentTaskId`. Every writer useSession exposes is a spy.
function makeSession(currentTaskId) {
  const writers = new Map()
  const values = {
    session: {
      lessonId: 'speed-pads',
      state: 'active',
      createdAt: 456,
      currentTaskId,
      students: { 'student-1': { displayName: 'Sam' } },
    },
    loading: false,
    connected: true,
  }
  return new Proxy(values, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (typeof prop !== 'string' || prop === 'then') return undefined
      if (!writers.has(prop))
        writers.set(
          prop,
          vi.fn(() => Promise.resolve())
        )
      return writers.get(prop)
    },
  })
}

const STUDIO = {
  id: 1,
  moduleType: 'roblox',
  title: 'Make the pad speed you up',
  explainer: 'The pad sets your speed.',
  image: 'https://example.test/pad.png',
  steps: [
    { text: 'Open PadScript' },
    { text: 'Type this line on line 5:', code: 'if hit then\n    humanoid.WalkSpeed = 40\nend' },
    { text: 'Press Play', image: 'https://example.test/play.png' },
  ],
  checkIt: 'You zoom off the pad.',
  stuck: ['WalkSpeed has a capital W.'],
}
const LESSON = {
  id: 'speed-pads',
  title: 'Speed Pads',
  type: 'composed',
  sandboxStarter: 'print(1)',
  tasks: [
    STUDIO,
    {
      id: 2,
      title: 'Recap',
      taskType: 'quiz',
      quizType: 'multiple_choice',
      explainer: 'Which line makes you faster?',
      options: [
        { id: 'a', text: 'WalkSpeed = 40' },
        { id: 'b', text: 'JumpPower = 40' },
      ],
      check: { type: 'answer_equals', value: 'a' },
    },
  ],
}

function renderTask(taskId) {
  mocks.session = makeSession(taskId)
  return render(<StudentView lessonId={LESSON.id} lesson={LESSON} />)
}

beforeEach(() => {
  localStorage.clear()
  mocks.identity = {
    identity: { anonymousId: 'student-1', displayName: 'Sam', lastSessionTimestamp: 456 },
    loaded: true,
    createIdentity: vi.fn(),
    updateTimestamp: vi.fn(),
    updateDisplayName: vi.fn(),
  }
})

// A recorded lesson's ending waits for a pass, and a Roblox check never passes on the website.
it('offers the end of a recorded Roblox task without waiting for its check', () => {
  const task = {
    id: 1,
    check: { type: 'script_no_error', script: 'PadScript' },
    recordingPart: { start: 1, middle: 5, end: 9 },
  }
  const options = { task, recordingUrl: 'https://youtu.be/abcdefghijk', cs: {}, runWord: 'Run' }
  const player = (moduleCaps) =>
    renderHook(() => useTaskRecording({ ...options, moduleCaps })).result.current.props
  expect(player({ studioPanel: true, noRunSignal: true })).toMatchObject({ noRun: true })
  expect(player({ noRunSignal: true })).toMatchObject({ hasCheck: true, noRun: false })
})

describe('a Roblox lesson on the website', () => {
  it('shows a child the whole task, and nothing to run, edit or reset', async () => {
    const user = userEvent.setup()
    const { container } = renderTask(1)
    expect(await screen.findByText('Open PadScript')).toBeVisible()
    expect(screen.getByText('The pad sets your speed.')).toBeVisible()
    expect(container.querySelector('pre').textContent).toBe(STUDIO.steps[1].code)
    expect(screen.getByText('Check it: You zoom off the pad.')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Press Play' })).toHaveAttribute(
      'src',
      STUDIO.steps[2].image
    )
    expect(screen.getByText('WalkSpeed has a capital W.')).not.toBeVisible()
    await user.click(screen.getByText('Stuck? See a hint'))
    expect(screen.getByText('WalkSpeed has a capital W.')).toBeVisible()
    for (const name of [/^run/i, /^check$/i, /reset/i, /sandbox/i, /playground/i])
      expect(screen.queryByRole('button', { name })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(mocks.session.writeStudentRun).not.toHaveBeenCalled()
  })

  it('runs its quizzes as in any other lesson', async () => {
    const user = userEvent.setup()
    renderTask(2)
    await user.click(await screen.findByText('WalkSpeed = 40'))
    await waitFor(() =>
      expect(mocks.session.writeStudentRun).toHaveBeenCalledWith(
        'student-1',
        expect.objectContaining({ checkPassed: true })
      )
    )
  })

  it('shows the tutor the steps and hints, with no code tabs', () => {
    render(
      <TeacherEditorPanel
        lesson={{ ...LESSON, type: 'roblox' }}
        task={STUDIO}
        displayTaskId={1}
        teacherCodeTab="starter"
        setTeacherCodeTab={() => {}}
        hasStudents
        onSendStageToAll={() => {}}
        liveState=""
      />
    )
    expect(screen.getByText('What the student sees, in Roblox Studio')).toBeVisible()
    expect(screen.getByText('WalkSpeed has a capital W.')).toBeVisible()
    expect(
      screen.getByText(/Open a student who is in the panel to see their scripts/)
    ).toBeVisible()
    expect(screen.queryByText(/Read-only/)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
