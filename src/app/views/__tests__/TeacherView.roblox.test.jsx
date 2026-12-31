import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.setConfig({ testTimeout: 20_000 })

// A Roblox lesson on the tutor's page: the code before Start and in the top row, and the tools that
// need the work on the website hidden on a Roblox task, back on the quiz.
const captured = {}
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(),
  getDocs: vi.fn(async () => ({ docs: [] })),
  collection: vi.fn(() => ({})),
}))
vi.mock('firebase/database', () => ({
  ref: (_db, path) => ({ path }),
  set: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  update: vi.fn(async () => {}),
  serverTimestamp: () => 0,
  onValue: () => () => {},
  onDisconnect: () => ({ remove: async () => {}, set: async () => {} }),
  runTransaction: vi.fn(async (_ref, change) => ({ committed: change(null) !== undefined })),
}))
vi.mock('../../../shared/firebase', () => ({ firestore: {}, db: {} }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../../auth/useAuth', () => ({
  useAuth: () => ({ user: { uid: 't1' }, role: 'teacher' }),
}))
vi.mock('../../../shared/topicLibrary', async (importOriginal) => ({
  ...(await importOriginal()),
  useTopicLibrary: () => ({ topics: [] }),
}))
vi.mock('../../hooks/useClassRoster', () => ({
  useClassRoster: () => ({ roster: [], loading: false, error: null }),
  useClassList: () => [],
}))
vi.mock('../../hooks/useRosterWorkSaver', () => ({ useRosterWorkSaver: () => {} }))
vi.mock('../../hooks/useTypingHistory', () => ({ useTypingHistory: () => ({}) }))
vi.mock('../../hooks/useTeacherPresence', () => ({ useTeacherPresence: () => {} }))
vi.mock('../../hooks/usePeerHelp', async () => {
  const { peerHelpModuleMock } = await import('../../hooks/__tests__/peerHelpMock.js')
  return peerHelpModuleMock
})
let mockSession = null
vi.mock('../../hooks/useSession', () => ({
  useSession: () =>
    new Proxy(
      { session: mockSession, loading: false, serverTimeOffset: 0 },
      { get: (target, key) => (key in target ? target[key] : async () => {}) }
    ),
}))
vi.mock('../teacher/TeacherEditorPanel', () => ({ default: () => null }))
vi.mock('../../components/StudentGrid', () => ({
  default: (props) => {
    captured.grid = props
    return null
  },
}))

import { getDoc } from 'firebase/firestore'
import TeacherView from '../TeacherView'

const lesson = {
  title: 'Speed Pads',
  type: 'composed',
  tasks: [
    { id: 1, moduleType: 'roblox', title: 'Speed', steps: [{ text: 'Open PadScript' }] },
    {
      id: 2,
      taskType: 'quiz',
      title: 'Recap',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      check: { type: 'answer_equals', value: 'a' },
    },
  ],
}

async function open(session, data = lesson) {
  mockSession = { students: {}, classCode: 'KMTR', ...session }
  getDoc.mockResolvedValue({ exists: () => true, data: () => data })
  render(<TeacherView lessonId="pads" />)
  await waitFor(() => expect(captured.grid?.lesson?.title).toBe('Speed Pads'))
  await act(async () => {})
}
const inMenu = (menu, item) => {
  fireEvent.click(screen.getByRole('button', { name: menu }))
  return screen.queryByRole('button', { name: item })
}

describe('TeacherView in a Roblox lesson', () => {
  beforeEach(() => delete captured.grid)

  it('shows the code big before Start, with who has joined in order', async () => {
    const students = {
      a: { displayName: 'Leo', joinedAt: 9 },
      b: { displayName: 'Mia', joinedAt: 5, client: 'studio' },
    }
    await open({ state: 'waiting', currentTaskId: 1, students })
    expect(screen.getByRole('img', { name: 'Class code K M T R' })).toBeInTheDocument()
    expect(screen.getByText('Joined: Mia, Leo')).toBeInTheDocument()
    expect(screen.queryByTestId('class-code-chip')).toBeNull()
  })

  it('hides what cannot work on a Roblox task', async () => {
    await open({ state: 'active', currentTaskId: 1 })
    expect(screen.getByTestId('class-code-chip')).toHaveTextContent('Code K M T R')
    expect(screen.queryByRole('button', { name: 'Sandbox' })).toBeNull()
    expect(inMenu(/Class tools/, /Countdown/)).toBeNull()
    expect(inMenu(/^More/, /Go Live/)).toBeNull()
    for (const tool of ['onNudgeStudent', 'onNudgeAway', 'onShowIt']) {
      expect(captured.grid[tool]).toBeUndefined()
    }
    // Children on the website still get a written hint; the panel rows drop it themselves.
    expect(captured.grid.onSendHint).toBeTruthy()
    expect(captured.grid.classControls).toBeNull()
    expect(captured.grid.onSendMessage).toBeTruthy()
  })

  it('keeps a countdown that is already running within reach', async () => {
    const now = Date.now()
    const classCountdown = { startedAt: now, endsAt: now + 60_000, durationMs: 60_000 }
    await open({ state: 'active', currentTaskId: 1, classCountdown })
    expect(inMenu(/Class tools/, /Countdown/)).toBeInTheDocument()
  })

  it('has no Sandbox on a quiz when there is only Roblox to sandbox', async () => {
    await open({ state: 'active', currentTaskId: 2 })
    expect(screen.queryByRole('button', { name: 'Sandbox' })).toBeNull()
  })

  it('leaves Roblox out of the sandbox modules of a mixed lesson', async () => {
    const tasks = [...lesson.tasks, { id: 3, moduleType: 'python', title: 'Py' }]
    await open({ state: 'active', currentTaskId: 2 }, { ...lesson, tasks })
    fireEvent.click(screen.getByRole('button', { name: 'Sandbox' }))
    const options = screen.getByRole('combobox', { name: /Sandbox module/ }).options
    expect([...options].map((option) => option.value)).toEqual(['python'])
  })

  it('has them all back on the quiz', async () => {
    await open({ state: 'active', currentTaskId: 2 })
    expect(inMenu(/Class tools/, /Countdown/)).toBeInTheDocument()
    expect(captured.grid.onSendHint).toBeTruthy()
  })
})
