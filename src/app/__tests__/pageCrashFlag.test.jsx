// A whole-page crash on a child's screen in a live class: the tutor's card must say "Screen error"
// (students/{id}/health), the same as a pane-level crash. Real App route boundary and real
// StudentView; ShowItPanel (outside every pane boundary) throws on demand to crash the page.
import { render, screen, waitFor, act, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import StudentView from '../views/StudentView'

const mocks = vi.hoisted(() => ({
  session: null,
  identity: null,
  crash: false,
  rerender: null,
  viewProps: {},
}))

vi.mock('../../auth/AuthContext', () => ({ AuthProvider: ({ children }) => children }))
vi.mock('../views/LessonRoute', () => ({
  default: function Route() {
    const [, setTick] = useState(0)
    useEffect(() => {
      mocks.rerender = () => setTick((n) => n + 1)
    }, [])
    return <StudentView lessonId={LESSON.id} lesson={LESSON} {...mocks.viewProps} />
  },
}))
vi.mock('../views/LandingPage', () => ({
  default: function Landing() {
    if (mocks.crash) throw new Error('boom')
    return <p>Home</p>
  },
}))
vi.mock('../components/ShowItPanel', () => ({
  default: function ShowItPanel() {
    if (mocks.crash) throw new Error('boom')
    return null
  },
}))

vi.mock('../../modules/python/pyodide', () => ({
  initPyodide: () => Promise.resolve(),
  isPyodideReady: () => true,
  runPython: () => Promise.resolve({ status: 'success' }),
  stopPython: vi.fn(),
  provideInput: vi.fn(),
  updateGpioInputs: vi.fn(),
  getStopCount: () => 0,
  isPythonRunning: () => false,
}))

vi.mock('../../shared/lessonService', () => ({
  fetchLessonById: vi.fn(() => Promise.resolve(null)),
  findSoloCompanion: vi.fn(() => Promise.resolve(null)),
  applyLessonOverride: (lesson, overrideTasks) =>
    overrideTasks ? { ...lesson, tasks: overrideTasks } : lesson,
}))

vi.mock('../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({
    storageAssets: [],
    folderAssets: [],
    loading: false,
    error: null,
    refresh: () => Promise.resolve(),
  }),
}))

vi.mock('../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({
    typeStorageAssets: [],
    defaultSprites: [],
    defaultBackdrops: [],
    loading: false,
    error: null,
  }),
}))

vi.mock('../hooks/usePeerHelp', async () => {
  const { peerHelpModuleMock } = await import('../hooks/__tests__/peerHelpMock.js')
  return peerHelpModuleMock
})
vi.mock('../hooks/useSession', () => ({
  // Like the real hook, no session key (solo, preview) means no session.
  useSession: (key) => (key ? mocks.session : makeSession(null)),
}))
vi.mock('../hooks/useIdentity', () => ({ useIdentity: () => mocks.identity }))

// A session whose writers are spies made on first access.
function makeSession(session) {
  const writers = new Map()
  const values = { session, loading: false, connected: true }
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

const LESSON = {
  id: 'loops-python',
  title: 'Loops',
  type: 'python',
  tasks: [{ id: 1, title: 'Repeat with a loop', starterCode: 'print(1)' }],
}

function open(viewProps = {}) {
  mocks.viewProps = viewProps
  mocks.identity = {
    identity: { anonymousId: 'student-1', displayName: 'Sam', lastSessionTimestamp: 456 },
    loaded: true,
    createIdentity: vi.fn(),
    updateTimestamp: vi.fn(),
    updateDisplayName: vi.fn(),
  }
  mocks.session = makeSession({
    lessonId: LESSON.id,
    state: 'active',
    createdAt: 456,
    currentTaskId: 1,
    students: { 'student-1': { displayName: 'Sam', online: true } },
  })
  window.location.hash = `#/lesson/${LESSON.id}`
  return render(<App />)
}

const health = () => mocks.session.writeStudentHealth.mock.calls.map(([, value]) => value)
const joined = () => waitFor(() => expect(mocks.session.registerPresence).toBeDefined())
const editor = () => waitFor(() => expect(document.querySelector('.cm-content')).toBeTruthy())

function crash() {
  mocks.crash = true
  act(() => mocks.rerender())
}

describe('a whole-page crash is flagged to the tutor', { timeout: 20000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    mocks.crash = false
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("writes 'screen_error' once; the child sees the same card; Try again clears it", async () => {
    open()
    await editor()
    crash()
    expect(screen.getByText('Something went wrong.')).toBeInTheDocument()
    expect(health().filter((v) => v === 'screen_error')).toHaveLength(1)
    expect(health().at(-1)).toBe('screen_error')

    mocks.crash = false
    await userEvent.setup().click(screen.getByRole('button', { name: /Try again/ }))
    await editor()
    expect(health().at(-1)).toBe('ok')
  })

  it("a reloaded page writes 'ok' again", async () => {
    open()
    await editor()
    crash()
    cleanup()
    mocks.crash = false
    open() // a fresh page
    await editor()
    expect(health()).not.toContain('screen_error')
    expect(health().at(-1)).toBe('ok')
  })

  it.each([
    ['solo', { forceSolo: true }],
    ['preview', { previewMode: true }],
    ["the tutor's presentation window", { teacherPresentation: true }],
  ])('%s writes nothing', async (_name, props) => {
    open(props)
    await joined()
    await waitFor(() => expect(mocks.rerender).toBeTruthy())
    crash()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(health()).not.toContain('screen_error')
  })

  it('a crash on another page after leaving the class writes nothing', async () => {
    open()
    await editor()
    mocks.crash = true
    await act(async () => {
      window.location.hash = '#/'
    })
    await screen.findByRole('alert')
    expect(health()).not.toContain('screen_error')
  })

  it('a writer that throws neither loops nor changes what the child sees', async () => {
    open()
    await editor()
    mocks.session.writeStudentHealth.mockClear()
    mocks.session.writeStudentHealth.mockImplementation(() => {
      throw new Error('write failed')
    })
    crash()
    expect(screen.getByText('Something went wrong.')).toBeInTheDocument()
    expect(mocks.session.writeStudentHealth).toHaveBeenCalledTimes(1)
  })
})
