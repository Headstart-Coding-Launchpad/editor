import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LessonRoute from '../LessonRoute'
import ShortSoloRoute from '../ShortSoloRoute'

// Ticket 2105 card A (sketch OK'd by Ryan 23 Dec 2026): a child opens a lesson from a video,
// finishes it, and a small card under the celebration tells the grown-up beside them they can book
// a free taster. Nobody else sees it: not a live class, not staff, not solo without a video.
// Real route → StudentView → LessonCompleteScreen; only Firebase hooks and Pyodide are mocked.

const mocks = vi.hoisted(() => ({ session: null, auth: null }))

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
      title: 'Build a Talking Robot',
      type: 'python',
      tasks: [{ id: 1, title: 'Say hello', explainer: 'Go.', starterCode: 'print("hi")' }],
    })
  ),
  findSoloCompanion: vi.fn(() => Promise.resolve(null)),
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

const CARD = { name: 'For grown-ups' }
const appAt = (url) => (
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/lesson/:lessonId" element={<LessonRoute />} />
      <Route path="/go/:lessonId" element={<ShortSoloRoute />} />
    </Routes>
  </MemoryRouter>
)
async function finishLesson(url) {
  const user = userEvent.setup()
  render(appAt(url))
  await user.click(await screen.findByRole('button', { name: 'Next' }))
  await screen.findByRole('heading', { name: 'Lesson complete!' })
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

describe('the grown-ups card on a lesson opened from a video', { timeout: 20000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    mocks.auth = { user: null, role: null, loading: false }
    mocks.session = { session: null, loading: false, connected: true }
  })
  afterEach(cleanup)

  it('offers a free taster, tagged with the video, under the child’s own big button', async () => {
    await finishLesson('/lesson/robot?solo=true&video=talking-robot')
    const card = screen.getByRole('complementary', CARD)
    expect(card).toHaveTextContent(
      'Headstart Coding teaches live online coding lessons to small groups, ages 8 to 16. Your child can try one for free.'
    )
    const link = within(card).getByRole('link', { name: 'Book a free taster' })
    expect(link).toHaveAttribute(
      'href',
      'https://headstartcoding.co.uk/book-taster?utm_source=launchpad&utm_medium=video&utm_campaign=talking-robot'
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('button', { name: 'Keep playing with my code' })).toHaveClass(
      'lesson-complete__primary'
    )
  })

  it('keeps the video name through the short link, encoded', async () => {
    await finishLesson('/go/robot?video=Robots%20%26%20you')
    expect(screen.getByRole('link', { name: 'Book a free taster' }).getAttribute('href')).toMatch(
      /&utm_campaign=Robots%20%26%20you$/
    )
  })

  it.each([
    ['solo with no video', '/lesson/robot?solo=true'],
    ['an empty video name', '/lesson/robot?solo=true&video=%20'],
    ['the short link with no video', '/go/robot'],
  ])('is absent for %s', async (_, url) => {
    await finishLesson(url)
    expect(screen.queryByRole('complementary', CARD)).toBeNull()
  })

  it('is absent in a staff preview, even with a video name', async () => {
    mocks.auth = { user: { uid: 't' }, role: 'teacher', loading: false }
    await finishLesson('/lesson/robot?preview=true&solo=true&video=talking-robot')
    expect(screen.queryByRole('complementary', CARD)).toBeNull()
  })

  it('is absent in a live class, when it ends and going through again after, even with a video name', async () => {
    const user = userEvent.setup()
    const url = '/lesson/robot?video=talking-robot'
    liveClass('active')
    const { rerender } = render(appAt(url))
    expect(await screen.findByTestId('task-instructions')).toBeInTheDocument()
    expect(screen.queryByRole('complementary', CARD)).toBeNull()

    liveClass('ended')
    rerender(appAt(url))
    expect(await screen.findByRole('heading', { name: 'Session ended' })).toBeInTheDocument()
    expect(screen.queryByRole('complementary', CARD)).toBeNull()

    await user.click(screen.getByRole('button', { name: /go through the lesson again/i }))
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Lesson complete!' })
    expect(screen.queryByRole('complementary', CARD)).toBeNull()
  })
})
