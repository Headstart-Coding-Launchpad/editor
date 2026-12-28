import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LessonRoute from '../../views/LessonRoute'
import RecordingControls from '../RecordingControls'
import ProtectedRoute from '../../../auth/ProtectedRoute'
import { useAuth } from '../../../auth/useAuth'
import { cuttingFile, newRecording, reachTask, startRecording } from '../recording'
import { readRecordings, writeRecordings } from '../recordingStore'

// Recording mode (Ryan, sketch OK 22 Dec 2026): the teacher presses Record lesson in the Admin
// preview; every control is in a pop-out window and the lesson window is exactly a child's solo
// view. Real LessonRoute, StudentView and pop-out page; only Firebase and Pyodide are mocked.

const mocks = vi.hoisted(() => ({ lesson: null }))
vi.mock('../../../auth/useAuth', () => ({ useAuth: vi.fn() }))
vi.mock('../../../modules/python/pyodide', () => ({
  initPyodide: vi.fn(() => Promise.resolve()),
  isPyodideReady: () => true,
  runPython: vi.fn(),
  stopPython: vi.fn(),
  provideInput: vi.fn(),
  updateGpioInputs: vi.fn(),
  getStopCount: () => 0,
  isPythonRunning: () => false,
}))
vi.mock('../../../shared/lessonService', () => ({
  fetchLessonById: vi.fn(() => Promise.resolve(mocks.lesson)),
  findSoloCompanion: vi.fn(() => Promise.resolve(null)),
  applyLessonOverride: (lesson) => lesson,
}))
vi.mock('../../reviewNotes/useReviewNotes', () => ({
  useReviewNotes: () => ({ notes: [], error: null }),
}))
vi.mock('../../hooks/usePeerHelp', async () => {
  const { peerHelpModuleMock } = await import('../../hooks/__tests__/peerHelpMock.js')
  return peerHelpModuleMock
})
vi.mock('../../hooks/useSession', () => ({
  useSession: () => ({ session: null, loading: false, connected: true }),
}))
vi.mock('../../hooks/useIdentity', () => {
  const value = {
    identity: { anonymousId: 'browser-1', displayName: 'Solo' },
    loaded: true,
    createIdentity: vi.fn(),
    updateTimestamp: vi.fn(),
    updateDisplayName: vi.fn(),
  }
  return { useIdentity: () => value }
})

const info = (id, title, mode) => ({
  id,
  title,
  taskType: 'information',
  explainer: `Read ${title}`,
  ...(mode ? { taskMode: mode } : null),
})
const LESSON = {
  id: 'loops-1',
  title: 'Loops',
  type: 'python',
  tasks: [
    { id: 2, title: 'Count to five', starterCode: 'print(1)' },
    info(1, 'Class chat', 'live'),
    info(3, 'Count in twos', 'solo'),
    info(4, 'Countdown'),
  ],
}

const staff = { user: { uid: 'a1' }, role: 'admin', loading: false }
function page(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/lesson/:lessonId" element={<LessonRoute />} />
        <Route
          path="/recording/:lessonId"
          element={
            <ProtectedRoute requiredRole="teacher">
              <RecordingControls />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>
  )
}
const openLesson = (query = '?preview=true') => page(`/lesson/loops-1${query}`)
const openPopout = () => within(page('/recording/loops-1').container)
const recordButton = () => screen.findByRole('button', { name: /Record lesson/ })

let popup
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  mocks.lesson = LESSON
  useAuth.mockReturnValue(staff)
  popup = { closed: false, focus: vi.fn() }
  vi.spyOn(window, 'open').mockImplementation(() => popup)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(window, 'close').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// Record lesson pressed: a clean start, waiting for Start recording in the pop-out.
async function setUp(user) {
  const lesson = openLesson()
  await user.click(await recordButton())
  await waitFor(() => expect(screen.queryByRole('button', { name: /Record lesson/ })).toBeNull())
  return within(lesson.container)
}
const startButton = { name: 'Start recording' }
async function record(user) {
  const lesson = await setUp(user)
  const popout = page('/recording/loops-1')
  await user.click(within(popout.container).getByRole('button', startButton))
  popout.unmount()
  return lesson
}

describe('recording mode', { timeout: 20000 }, () => {
  it('times nothing until Start recording is pressed; the task then on screen is the first', async () => {
    const user = userEvent.setup()
    const lesson = await setUp(user)
    const popout = openPopout()
    expect(popout.getByText(/Nothing is timed until you do/)).toBeInTheDocument()
    expect(popout.queryByRole('timer')).toBeNull()
    expect(popout.queryByRole('button', { name: /your go|Stop/ })).toBeNull()

    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await lesson.findByText(/Task 2 of 3/)
    const pressed = Date.now()
    await user.click(popout.getByRole('button', startButton))
    expect(popout.getByRole('timer')).toHaveTextContent('0:00')
    expect(popout.getByText('Task 2 of 3 · Count in twos')).toBeInTheDocument()

    const [rec] = readRecordings('loops-1')
    expect(rec.startedAt).toBeGreaterThanOrEqual(pressed)
    expect(rec.visits).toEqual([{ taskId: 3, at: rec.startedAt }])
    const file = JSON.parse(cuttingFile(rec))
    expect(file.recordPressedMs).toBe(rec.startedAt)
    expect(file.tasks).toMatchObject([{ taskId: 3, startMs: rec.startedAt, startSeconds: 0 }])
  })

  it('Cancel before Start keeps nothing and gives the preview back', async () => {
    const user = userEvent.setup()
    const lesson = await setUp(user)
    await user.click(openPopout().getByRole('button', { name: 'Cancel' }))
    expect(readRecordings('loops-1')).toEqual([])
    expect(window.close).toHaveBeenCalled()
    expect(await lesson.findByRole('button', { name: /Record lesson/ })).toBeInTheDocument()
    expect(lesson.queryByRole('button', { name: /Recording times|Carry on/ })).toBeNull()
  })

  it('still waits for Start after a reload, Alt+Shift+R or Carry on recording', async () => {
    const user = userEvent.setup()
    const lesson = await setUp(user)
    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await lesson.findByText(/Task 2 of 3/)
    await user.keyboard('{Alt>}{Shift>}{r}{/Shift}{/Alt}')
    expect(window.open).toHaveBeenCalledTimes(2)
    cleanup()
    expect(await within(openLesson().container).findByText(/Task 2 of 3/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Record lesson/ })).toBeNull()
    cleanup()
    sessionStorage.clear()
    const other = within(openLesson().container)
    await user.click(await other.findByRole('button', { name: /Carry on recording/ }))
    expect(await other.findByText(/Task 2 of 3/)).toBeInTheDocument()
    expect(openPopout().getByRole('button', startButton)).toBeInTheDocument()
  })

  it('never lists one that was not started: a new one replaces it, and 6 hours forget it', async () => {
    const user = userEvent.setup()
    writeRecordings('loops-1', [newRecording(LESSON, 'loops-1', Date.now() - 60000)])
    await setUp(user)
    expect(readRecordings('loops-1')).toHaveLength(1)
    cleanup()
    sessionStorage.clear()
    const old = newRecording(LESSON, 'loops-1', Date.now() - 7 * 60 * 60 * 1000)
    writeRecordings('loops-1', [old])
    openLesson()
    await recordButton()
    expect(screen.queryByRole('button', { name: /Recording times|Carry on/ })).toBeNull()
    expect(openPopout().getByText(/No recording yet/)).toBeInTheDocument()
  })

  it("shows the child's solo screen and nothing else, while the pop-out holds the controls", async () => {
    // What a child gets in solo, to compare with.
    const child = openLesson('?solo=true')
    await screen.findByText(/Task 1 of 3/)
    await waitFor(() => expect(child.container.textContent).toContain('print(1)'))
    const childText = child.container.textContent
    const childButtons = screen.getAllByRole('button').map((b) => b.outerHTML)
    child.unmount()

    const user = userEvent.setup()
    const lesson = await record(user)
    expect(window.open.mock.calls[0][0]).toContain('#/recording/loops-1')
    await lesson.findByText(/Task 1 of 3/)
    await waitFor(() => expect(document.body.textContent).toBe(childText))
    expect(screen.getAllByRole('button').map((b) => b.outerHTML)).toEqual(childButtons)

    const popout = openPopout()
    expect(popout.getByText('Task 1 of 3 · Count to five')).toBeInTheDocument()
    await user.click(popout.getByRole('button', { name: /your go/ }))
    await user.click(lesson.getByRole('button', { name: 'Next' }))
    await popout.findByText('Task 2 of 3 · Count in twos')

    await user.click(popout.getByRole('button', { name: 'Stop' }))
    expect(await popout.findByText(/Recording finished/)).toBeInTheDocument()
    expect(popout.getByRole('button', { name: /Download for cutting/ })).toBeInTheDocument()
    expect(popout.getByRole('button', { name: /Copy list/ })).toBeInTheDocument()
    expect(await lesson.findByRole('button', { name: /Record lesson/ })).toBeInTheDocument()
    const [rec] = readRecordings('loops-1')
    expect(rec.visits.map((v) => v.taskId)).toEqual([2, 3])
    expect(Object.keys(rec.goes)).toEqual(['2'])
  })

  it('keeps the times over a reload of the lesson window and comes back on the same task', async () => {
    const user = userEvent.setup()
    const lesson = await record(user)
    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await lesson.findByText(/Task 2 of 3/)
    cleanup()
    const again = within(openLesson().container)
    expect(await again.findByText(/Task 2 of 3/)).toBeInTheDocument()
    expect(again.queryByRole('button', { name: /Record lesson|timing run/ })).toBeNull()
    expect(readRecordings('loops-1')[0].visits).toHaveLength(2)
  })

  it('Alt+Shift+R brings a closed pop-out back; another tab offers to carry on', async () => {
    const user = userEvent.setup()
    await record(user)
    await user.keyboard('{Alt>}{Shift>}{r}{/Shift}{/Alt}')
    expect(window.open).toHaveBeenCalledTimes(2)
    cleanup()
    sessionStorage.clear()
    openLesson()
    await user.click(await screen.findByRole('button', { name: /Carry on recording/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /timing run/ })).toBeNull())
    expect(readRecordings('loops-1')).toHaveLength(1)
  })

  it('ends a recording never stopped, a minute after the last thing it saw', async () => {
    const startedAt = Date.now() - 7 * 60 * 60 * 1000
    const rec = startRecording(newRecording(LESSON, 'loops-1', startedAt), startedAt)
    writeRecordings('loops-1', [reachTask(rec, 3, startedAt + 60000)])
    const popout = openPopout()
    expect(popout.getByText('Recording finished · 2:00')).toBeInTheDocument()
    expect(popout.queryByRole('button', { name: 'Stop' })).toBeNull()
    expect(popout.getByRole('row', { name: /Count in twos 1:00/ })).toBeInTheDocument()
    await userEvent.setup().click(popout.getByRole('button', { name: 'Delete' }))
    expect(readRecordings('loops-1')).toEqual([])
  })

  it('tells you Alt+Shift+R needs focus outside a preview or game', async () => {
    await record(userEvent.setup())
    expect(openPopout().getByText(/not inside a preview or game/)).toBeInTheDocument()
  })

  it('Record lesson in a second tab hands an OBS recording still going to the new one', async () => {
    const user = userEvent.setup()
    await record(user)
    const [first] = readRecordings('loops-1')
    writeRecordings('loops-1', [{ ...first, obs: true }])
    cleanup()
    sessionStorage.clear()
    await setUp(user)
    const [second, old] = readRecordings('loops-1')
    expect(second).toMatchObject({ startedAt: null, obs: true })
    expect(old).toMatchObject({ id: first.id, stoppedAt: second.id })
    // Not once that one was stopped: OBS was stopped with it.
    writeRecordings('loops-1', [old])
    cleanup()
    sessionStorage.clear()
    await setUp(user)
    expect(readRecordings('loops-1')[0].obs).toBeFalsy()
  })

  it('says so and does not record when the pop-out is blocked', async () => {
    window.open.mockImplementation(() => null)
    openLesson()
    await userEvent.setup().click(await recordButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(/blocked the recording window/)
    expect(readRecordings('loops-1')).toEqual([])
  })

  it('saves no student work', async () => {
    const user = userEvent.setup()
    const lesson = await record(user)
    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await act(() => new Promise((r) => setTimeout(r, 50)))
    const keys = Object.keys(localStorage).filter((k) => !k.startsWith('headstart_recordings_'))
    expect(keys.filter((k) => k.includes('loops-1'))).toEqual([])
  })

  it('children never reach it: solo has no Record button and both pages need a sign-in', async () => {
    useAuth.mockReturnValue({ user: null, role: null, loading: false })
    openLesson('?solo=true')
    await screen.findByText(/Task 1 of 3/)
    expect(screen.queryByRole('button', { name: /Record/ })).toBeNull()
    cleanup()
    openLesson()
    expect(screen.getByText('login page')).toBeInTheDocument()
    cleanup()
    openPopout()
    expect(screen.getByText('login page')).toBeInTheDocument()
    cleanup()
    // A child's anonymous sign-in has a user but no role.
    useAuth.mockReturnValue({ user: { uid: 'kid' }, role: null, loading: false })
    openPopout()
    expect(screen.getByRole('alert')).toHaveTextContent('You need a tutor account')
  })
})
