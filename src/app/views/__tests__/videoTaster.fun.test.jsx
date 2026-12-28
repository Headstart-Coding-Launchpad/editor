import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LessonRoute from '../LessonRoute'
import { forgetClassEnded } from '../../hooks/useStudentPhase'

// Ticket 2105 (sketch OK'd by Ryan 24 Dec 2026): a lesson with the "Video taster" box ticked, done
// solo, ends on one big button for the grown-up beside the child: Book a free taster. A live class
// never sees it, and a lesson without the tick ends exactly as before.
// Real route -> StudentView -> LessonCompleteScreen; only Firebase hooks and Pyodide are mocked.

const mocks = vi.hoisted(() => ({ session: null, auth: null, videoTaster: undefined }))

vi.mock('../../../auth/useAuth', () => ({ useAuth: () => mocks.auth }))
vi.mock('../TeacherView', () => ({ default: () => <div>TeacherView</div> }))
vi.mock('../../../modules/python/pyodide', () => ({
  initPyodide: () => Promise.resolve(),
  isPyodideReady: () => true,
  runPython: vi.fn(() => Promise.resolve({ status: 'success' })),
  stopPython: vi.fn(),
  provideInput: vi.fn(),
  updateGpioInputs: vi.fn(),
  getStopCount: () => 0,
  isPythonRunning: () => false,
}))
vi.mock('../../../shared/lessonService', () => ({
  fetchLessonById: vi.fn(() =>
    Promise.resolve({
      id: 'robot',
      title: 'Robots & You',
      type: 'python',
      videoTaster: mocks.videoTaster,
      tasks: [{ id: 1, title: 'Say hello', explainer: 'Go.', starterCode: 'print("hi")' }],
    })
  ),
  findSoloCompanion: vi.fn(() => Promise.resolve({ id: 'robot-solo', title: 'Robot Challenge' })),
  applyLessonOverride: (lesson) => lesson,
}))
vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({
    storageAssets: [],
    folderAssets: [],
    loading: false,
    error: null,
    refresh: () => Promise.resolve(),
  }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({
    typeStorageAssets: [],
    defaultSprites: [],
    defaultBackdrops: [],
    loading: false,
    error: null,
  }),
}))
vi.mock('../../hooks/usePeerHelp', async () => {
  const { peerHelpModuleMock } = await import('../../hooks/__tests__/peerHelpMock.js')
  return peerHelpModuleMock
})
vi.mock('../../hooks/useSession', () => ({ useSession: () => mocks.session }))
vi.mock('../../hooks/useIdentity', () => ({
  useIdentity: () => ({
    // lastSessionTimestamp matches liveClass's createdAt: a student already in the class.
    identity: { anonymousId: 'student-1', displayName: 'Sam', lastSessionTimestamp: 456 },
    loaded: true,
    createIdentity: vi.fn(),
    updateTimestamp: vi.fn(),
    updateDisplayName: vi.fn(),
  }),
}))

const appAt = (url) => (
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/lesson/:lessonId" element={<LessonRoute />} />
    </Routes>
  </MemoryRouter>
)
const onTheEnd = () => screen.findByRole('heading', { name: 'Lesson complete!' })
async function finishLesson(url, first) {
  const user = userEvent.setup()
  render(appAt(url))
  if (first) await user.click(await screen.findByRole('button', { name: first }))
  await user.click(await screen.findByRole('button', { name: 'Next' }))
  await onTheEnd()
}
const tasterLink = () => screen.queryByRole('link', { name: 'Book a free taster' })
function expectTaster() {
  expect(screen.getByText('Want to make more? Go and get your grown-up!')).toBeInTheDocument()
  expect(tasterLink()).toHaveClass('lesson-complete__primary')
  expect(screen.queryByRole('button', { name: /playing|playground/i })).toBeNull()
  expect(screen.queryByRole('button', { name: /solo challenge/i })).toBeNull()
}
function expectUsualEnd() {
  expect(tasterLink()).toBeNull()
  expect(screen.queryByText(/grown-up/i)).toBeNull()
  expect(screen.getByRole('button', { name: 'Keep playing with my code' })).toHaveClass(
    'lesson-complete__primary'
  )
}
const liveClass = (state) => {
  mocks.session = {
    session: {
      lessonId: 'robot',
      state,
      createdAt: 456,
      currentTaskId: 1,
      students: { 'student-1': { displayName: 'Sam' } },
    },
    loading: false,
    connected: true,
    registerPresence: vi.fn(),
    joinSession: vi.fn(),
    writeStudentRun: vi.fn(),
    writeStudentCode: vi.fn(),
    writeStudentFiles: vi.fn(),
  }
}

describe('the end of a video taster lesson', { timeout: 20000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    forgetClassEnded()
    mocks.auth = { user: null, role: null, loading: false }
    mocks.session = { session: null, loading: false, connected: true }
    mocks.videoTaster = true
  })
  afterEach(cleanup)

  it('has one big button for the grown-up, tagged with the lesson title, and a way back', async () => {
    await finishLesson('/lesson/robot?solo=true')
    expectTaster()
    expect(
      screen.getByText(
        'For grown-ups: Headstart Coding teaches live online coding lessons to small groups, ages 8 to 16. The taster session is free.'
      )
    ).toBeInTheDocument()
    expect(tasterLink()).toHaveAttribute(
      'href',
      'https://headstartcoding.co.uk/book-taster?utm_source=launchpad&utm_medium=video&utm_campaign=Robots%20%26%20You'
    )
    expect(tasterLink()).toHaveAttribute('target', '_blank')
    expect(tasterLink()).toHaveAttribute('rel', 'noopener noreferrer')

    await userEvent.click(screen.getByRole('button', { name: 'Go through the lesson again' }))
    expect(await screen.findByTestId('task-instructions')).toBeInTheDocument()
  })

  it('shows after Go Solo on a plain link, even with an old ended class still stored', async () => {
    liveClass('ended')
    mocks.session.session.createdAt = 1
    await finishLesson('/lesson/robot', 'Start Solo')
    expectTaster()
  })

  it('shows in a staff preview, as the child will see it', async () => {
    mocks.auth = { user: { uid: 't' }, role: 'teacher', loading: false }
    await finishLesson('/lesson/robot?preview=true')
    expectTaster()
  })

  it.each([undefined, false])('is not there when videoTaster is %s', async (videoTaster) => {
    mocks.videoTaster = videoTaster
    await finishLesson('/lesson/robot?solo=true')
    expectUsualEnd()
    expect(await screen.findByRole('button', { name: /solo challenge/i })).toBeInTheDocument()
  })

  it('is never there in a live class, when it ends, or going through again after it', async () => {
    const user = userEvent.setup()
    liveClass('active')
    const { rerender } = render(appAt('/lesson/robot'))
    expect(await screen.findByTestId('task-instructions')).toBeInTheDocument()
    expect(tasterLink()).toBeNull()

    liveClass('ended')
    rerender(appAt('/lesson/robot'))
    expect(await screen.findByRole('heading', { name: 'Session ended' })).toBeInTheDocument()
    expect(tasterLink()).toBeNull()

    await user.click(screen.getByRole('button', { name: /go through the lesson again/i }))
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await onTheEnd()
    expectUsualEnd()
  })

  it.each(['waiting', 'active'])(
    'is not there when a class (%s) ends before the child has named themselves',
    async (state) => {
      liveClass(state)
      mocks.session.session.createdAt = 789
      const { rerender } = render(appAt('/lesson/robot'))
      expect(await screen.findByRole('textbox')).toBeInTheDocument()

      liveClass('ended')
      mocks.session.session.createdAt = 789
      rerender(appAt('/lesson/robot'))
      await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
      await onTheEnd()
      expectUsualEnd()
    }
  )

  it('is not there on the Solo Challenge opened from Session ended', async () => {
    liveClass('active')
    const first = render(appAt('/lesson/robot'))
    await screen.findByTestId('task-instructions')
    liveClass('ended')
    first.rerender(appAt('/lesson/robot'))
    await userEvent.click(await screen.findByRole('button', { name: /solo challenge/i }))
    first.unmount()

    await finishLesson('/lesson/robot-solo?solo=true')
    expectUsualEnd()
  })
})
