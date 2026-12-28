import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@codemirror/view'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LessonRoute from '../../views/LessonRoute'
import RecordingLesson from '../RecordingLesson'
import ProtectedRoute from '../../../auth/ProtectedRoute'
import { useAuth } from '../../../auth/useAuth'
import { runPython, stopPython } from '../../../modules/python/pyodide'
import { fetchLessonById } from '../../../shared/lessonService'
import { cuttingFile, newRecording, reachTask, startRecording } from '../recording'
import { readRecordings, writeRecordings } from '../recordingStore'

// Recording mode (Ryan, sketch OK 28 Dec 2026): the teacher presses Record lesson in the Admin
// preview; every control is in a strip above the lesson, which is a page of its own in a frame and
// exactly a child's solo view. Real LessonRoute, StudentView, strip and framed page (rendered
// beside it, as jsdom loads no frames); only Firebase and Pyodide are mocked.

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
              <RecordingLesson />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>
  )
}
const openLesson = (query = '?preview=true') => page(`/lesson/loops-1${query}`)
const openFrame = () => within(page('/recording/loops-1').container)
const findStrip = async () =>
  within(await screen.findByRole('region', { name: 'Recording controls' }))
// Both parts of the window, as after a reload.
async function reopen() {
  openLesson()
  const strip = await findStrip()
  return { strip, lesson: openFrame() }
}
const recordButton = () => screen.findByRole('button', { name: /Record lesson/ })

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  mocks.lesson = LESSON
  useAuth.mockReturnValue(staff)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// Record lesson pressed: a clean start, waiting for Start recording in the strip.
async function setUp(user) {
  openLesson()
  await user.click(await recordButton())
  const strip = await findStrip()
  expect(screen.queryByRole('button', { name: /Record lesson/ })).toBeNull()
  return { strip, lesson: openFrame() }
}
const startButton = { name: 'Start recording' }
async function record(user) {
  const both = await setUp(user)
  await user.click(both.strip.getByRole('button', startButton))
  return both
}
async function stop(user, strip) {
  await user.click(strip.getByRole('button', { name: '■ Stop' }))
  await user.click(strip.getByRole('button', { name: 'Stop now' }))
}

describe('recording mode', { timeout: 20000 }, () => {
  it('times nothing until Start recording is pressed; the task then on screen is the first', async () => {
    const user = userEvent.setup()
    const { strip, lesson } = await setUp(user)
    expect(strip.getByText(/Not recording yet/)).toBeInTheDocument()
    expect(strip.queryByRole('timer')).toBeNull()
    expect(strip.queryByRole('button', { name: /your go|Stop/i })).toBeNull()

    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await lesson.findByText(/Task 2 of 3/)
    const pressed = Date.now()
    await user.click(strip.getByRole('button', startButton))
    expect(strip.getByRole('timer')).toHaveTextContent('0:00')
    expect(strip.getByText('Task 2 of 3 · Count in twos')).toBeInTheDocument()

    const [rec] = readRecordings('loops-1')
    expect(rec.startedAt).toBeGreaterThanOrEqual(pressed)
    expect(rec.visits).toEqual([{ taskId: 3, at: rec.startedAt }])
    const file = JSON.parse(cuttingFile(rec))
    expect(file.recordPressedMs).toBe(rec.startedAt)
    expect(file.tasks).toMatchObject([{ taskId: 3, startMs: rec.startedAt, startSeconds: 0 }])
  })

  it('Cancel before Start keeps nothing and gives the preview back', async () => {
    const user = userEvent.setup()
    const { strip } = await setUp(user)
    await user.click(strip.getByRole('button', { name: 'Cancel' }))
    expect(readRecordings('loops-1')).toEqual([])
    expect(await recordButton()).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Recording controls' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Recording times|Carry on/ })).toBeNull()
  })

  it('still waits for Start after a reload or Carry on recording', async () => {
    const user = userEvent.setup()
    const { lesson } = await setUp(user)
    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await lesson.findByText(/Task 2 of 3/)
    cleanup()
    const again = await reopen()
    expect(await again.lesson.findByText(/Task 2 of 3/)).toBeInTheDocument()
    expect(again.strip.getByRole('button', startButton)).toBeInTheDocument()
    cleanup()
    sessionStorage.clear()
    openLesson()
    await user.click(await screen.findByRole('button', { name: /Carry on recording/ }))
    expect((await findStrip()).getByRole('button', startButton)).toBeInTheDocument()
    expect(await openFrame().findByText(/Task 2 of 3/)).toBeInTheDocument()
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
  })

  it("shows the child's solo screen and nothing else, while the strip holds the controls", async () => {
    // What a child gets in solo, to compare with.
    const child = openLesson('?solo=true')
    await screen.findByText(/Task 1 of 3/)
    await waitFor(() => expect(child.container.textContent).toContain('print(1)'))
    const childText = child.container.textContent
    const childButtons = within(child.container)
      .getAllByRole('button')
      .map((b) => b.outerHTML)
    child.unmount()

    const user = userEvent.setup()
    const { strip, lesson } = await record(user)
    const frame = screen.getByTitle('The lesson')
    expect(frame.getAttribute('src')).toContain('#/recording/loops-1')
    const next = await lesson.findByRole('button', { name: 'Next' })
    const filmed = next.closest('body > div')
    await waitFor(() => expect(filmed.textContent).toBe(childText))
    expect(
      within(filmed)
        .getAllByRole('button')
        .map((b) => b.outerHTML)
    ).toEqual(childButtons)

    expect(strip.getByText('Task 1 of 3 · Count to five')).toBeInTheDocument()
    await user.click(strip.getByRole('button', { name: 'Your go' }))
    await user.click(next)
    await strip.findByText('Task 2 of 3 · Count in twos')

    // Stop asks first, in the strip; a double press lands on Keep going.
    await user.click(strip.getByRole('button', { name: '■ Stop' }))
    await user.click(strip.getByRole('button', { name: 'Keep going' }))
    expect(readRecordings('loops-1')[0].stoppedAt).toBeNull()
    await stop(user, strip)
    expect(await strip.findByText(/Recording finished/)).toBeInTheDocument()
    expect(strip.getByRole('button', { name: /Download for cutting/ })).toBeInTheDocument()
    expect(strip.getByRole('button', { name: /Copy list/ })).toBeInTheDocument()
    expect(lesson.getByText(/Task 2 of 3/)).toBeInTheDocument() // as it was, to the last frame
    const [rec] = readRecordings('loops-1')
    expect(rec.visits.map((v) => v.taskId)).toEqual([2, 3])
    expect(Object.keys(rec.goes)).toEqual(['2'])

    await user.click(strip.getByRole('button', { name: 'Back to the preview' }))
    await user.click(await screen.findByRole('button', { name: 'Recording times' }))
    expect((await findStrip()).getByText(/Recording finished/)).toBeInTheDocument()
    expect(screen.queryByTitle('The lesson')).toBeNull()
  })

  it('keeps the times over a reload of the window and comes back on the same task', async () => {
    const user = userEvent.setup()
    const { lesson } = await record(user)
    await user.click(await lesson.findByRole('button', { name: 'Next' }))
    await lesson.findByText(/Task 2 of 3/)
    cleanup()
    const again = await reopen()
    expect(await again.lesson.findByText(/Task 2 of 3/)).toBeInTheDocument()
    expect(again.strip.getByRole('timer')).toBeInTheDocument()
    expect(readRecordings('loops-1')[0].visits).toHaveLength(2)
  })

  it('ends a recording never stopped, a minute after the last thing it saw', async () => {
    const user = userEvent.setup()
    const startedAt = Date.now() - 7 * 60 * 60 * 1000
    const rec = startRecording(newRecording(LESSON, 'loops-1', startedAt), startedAt)
    writeRecordings('loops-1', [reachTask(rec, 3, startedAt + 60000)])
    openLesson()
    await user.click(await screen.findByRole('button', { name: 'Recording times' }))
    const strip = await findStrip()
    expect(strip.getByText('Recording finished · 2:00')).toBeInTheDocument()
    expect(strip.queryByRole('button', { name: /Stop/ })).toBeNull()
    expect(strip.getByRole('row', { name: /Count in twos 1:00/ })).toBeInTheDocument()
    await user.click(strip.getByRole('button', { name: 'Delete' }))
    expect(readRecordings('loops-1')).toEqual([])
    expect(await recordButton()).toBeInTheDocument()
  })

  // The Fun moment of Restart task: a fluffed take, one press, and the task is as it was.
  describe('Restart task', () => {
    const TASKS = [
      { id: 1, title: 'Hello', starterCode: 'print("hi")' },
      { id: 11, title: 'Louder', carryCodeFrom: 1, starterCode: 'print("other")' },
      info(3, 'The end'),
    ]
    const editor = () => EditorView.findFromDOM(document.querySelector('.cm-content'))
    const shown = () => editor()?.state.doc.toString()
    const type = (code) =>
      act(async () => {
        const view = editor()
        const changes = { from: 0, to: view.state.doc.length, insert: code }
        view.dispatch({ changes, userEvent: 'input.type' })
      })
    const showing = (code) => waitFor(() => expect(shown()).toBe(code))
    const next = async (user, lesson, label) => {
      await user.click(await lesson.findByRole('button', { name: 'Next' }))
      await lesson.findByText(label)
    }
    const restart = { name: /Restart task/ }

    it('puts the carried code back, keeps earlier work, and marks the take to cut', async () => {
      mocks.lesson = { ...LESSON, tasks: TASKS }
      const user = userEvent.setup()
      const { strip, lesson } = await record(user)
      await showing('print("hi")')
      await type('print("HI")')
      await next(user, lesson, /Task 2 of 3/)
      await showing('print("HI")')
      fetchLessonById.mockClear()

      await user.click(strip.getByRole('button', { name: 'Your go' }))
      for (const fluff of ['print("oops")', 'print("oops again")']) {
        await type(fluff)
        await user.click(strip.getByRole('button', restart))
        await showing('print("HI")')
      }
      expect(window.confirm).not.toHaveBeenCalled()
      expect(lesson.getByText(/Task 2 of 3/)).toBeInTheDocument()
      expect(strip.getByRole('status')).toHaveTextContent(/^Started again at 0:/)
      expect(fetchLessonById).not.toHaveBeenCalled()

      // The task before it keeps its own code; back on it, Restart task restarts that one.
      await user.click(lesson.getByRole('button', { name: 'Previous' }))
      await lesson.findByText(/Task 1 of 3/)
      await showing('print("HI")')
      await user.click(strip.getByRole('button', restart))
      await showing('print("hi")')
      expect(lesson.getByText(/Task 1 of 3/)).toBeInTheDocument()

      await stop(user, strip)
      expect(strip.getByText(/Cut out \(you restarted the task\)/)).toBeInTheDocument()
      expect(strip.getAllByText(/^\d · (Hello|Louder), 0:\d\d to 0:\d\d$/)).toHaveLength(3)
      const [rec] = readRecordings('loops-1')
      expect(JSON.parse(cuttingFile(rec)).cuts.map((c) => c.taskId)).toEqual([1, 11, 1])
      await showing('print("hi")') // Stop does not restart anything
    })

    it('puts an activity back to its start, and is not there before Start', async () => {
      const quiz = {
        id: 5,
        title: 'Quick quiz',
        taskType: 'quiz',
        quizType: 'multiple_choice',
        options: [
          { id: 'a', text: 'Red' },
          { id: 'b', text: 'Blue' },
        ],
        check: { type: 'answer_is', value: 'b' },
      }
      mocks.lesson = { ...LESSON, tasks: [quiz] }
      const user = userEvent.setup()
      const { strip, lesson } = await setUp(user)
      expect(strip.queryByRole('button', restart)).toBeNull()
      await user.click(strip.getByRole('button', startButton))
      const red = () => lesson.findByRole('radio', { name: /Red/ })
      await user.click(await red())
      await waitFor(async () => expect(await red()).toBeChecked())
      await user.click(strip.getByRole('button', restart))
      await waitFor(async () => expect(await red()).not.toBeChecked())
    })

    it('stops a program still running, and its late result never lands', async () => {
      mocks.lesson = { ...LESSON, tasks: TASKS }
      const user = userEvent.setup()
      const { strip, lesson } = await record(user)
      await showing('print("hi")')
      let finish
      runPython.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
      await type('while True: pass')
      await user.click(lesson.getByRole('button', { name: /Run/ }))
      await waitFor(() => expect(runPython).toHaveBeenCalled())
      stopPython.mockImplementation(() => finish({ status: 'stopped' }))
      await user.click(strip.getByRole('button', restart))
      await showing('print("hi")')
      expect(stopPython).toHaveBeenCalled()
      await next(user, lesson, /Task 2 of 3/)
      await showing('print("hi")')
    })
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

  it('saves no student work', async () => {
    const user = userEvent.setup()
    const { lesson } = await record(user)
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
    openFrame()
    expect(screen.getByText('login page')).toBeInTheDocument()
    cleanup()
    // A child's anonymous sign-in has a user but no role.
    useAuth.mockReturnValue({ user: { uid: 'kid' }, role: null, loading: false })
    openFrame()
    expect(screen.getByRole('alert')).toHaveTextContent('You need a tutor account')
  })
})
