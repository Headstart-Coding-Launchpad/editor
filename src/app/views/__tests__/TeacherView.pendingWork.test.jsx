import React, { useRef } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFlushPendingSave } from '../../../modules/scratch/useFlushPendingSave.js'

// Push and Go Live read the tutor's Scratch work while the workspace may still be waiting to
// report its last edit (a one second debounce).
const captured = {}
const pending = { work: null }

vi.mock('firebase/firestore', () => ({ doc: vi.fn(() => ({})), getDoc: vi.fn() }))
vi.mock('../../../shared/firebase', () => ({ firestore: {} }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../../auth/useAuth', () => ({
  useAuth: () => ({ user: { uid: 't1' }, role: 'teacher' }),
}))
vi.mock('../../../shared/topicLibrary', () => ({ useTopicLibrary: () => ({ topics: [] }) }))
vi.mock('../../hooks/useClassRoster', () => ({
  useClassRoster: () => ({ roster: [], loading: false, error: null }),
  useClassList: () => [],
}))
vi.mock('../../hooks/useRosterWorkSaver', () => ({ useRosterWorkSaver: () => {} }))
vi.mock('../../hooks/useTypingHistory', () => ({ useTypingHistory: () => ({}) }))
vi.mock('../../../shared/roster/rosterService', () => ({
  addRosterEntry: vi.fn(),
  matchStudent: vi.fn(),
  setSessionClass: vi.fn(),
  unmatchStudent: vi.fn(),
}))
const commands = {}
let mockSession = null
vi.mock('../../hooks/usePeerHelp', async () => {
  const { peerHelpModuleMock } = await import('../../hooks/__tests__/peerHelpMock.js')
  return peerHelpModuleMock
})
vi.mock('../../hooks/useSession', () => ({
  useSession: () =>
    new Proxy(
      { session: mockSession, loading: false },
      {
        get(target, key) {
          if (key in target) return target[key]
          if (!commands[key]) commands[key] = vi.fn(async () => {})
          return commands[key]
        },
      }
    ),
}))
// The editor stands in for the Scratch workspace, with the real flush hook.
vi.mock('../teacher/TeacherEditorPanel', () => ({
  default: function MockEditor(props) {
    captured.editor = props
    const onStateChangeRef = useRef(null)
    onStateChangeRef.current = props.onChange
    useFlushPendingSave({
      readOnly: false,
      onStateChange: props.onChange,
      onStateChangeRef,
      pendingSyncRef: {
        get current() {
          return pending.work != null
        },
      },
      syncTimerRef: useRef(null),
      emit: useRef(() => {
        const work = pending.work
        pending.work = null
        onStateChangeRef.current?.(work)
      }).current,
    })
    return null
  },
}))
function capture(name) {
  return (props) => {
    captured[name] = props
    return null
  }
}
vi.mock('../../components/TaskNavigator', () => ({ default: capture('navigator') }))
vi.mock('../../components/TeacherSandboxBanner', () => ({ default: capture('banner') }))
vi.mock('../../components/TopBar', () => ({ default: () => null }))
vi.mock('../../components/StudentGrid', () => ({ default: () => null }))
vi.mock('../../components/ExplainerPanel', () => ({ default: () => null }))
vi.mock('../../components/TeacherTimers', () => ({ default: () => null }))
vi.mock('../teacher/TaskRatingPanel', () => ({ default: () => null }))
vi.mock('../teacher/CheckConditionsPanel', () => ({ default: () => null }))

import { getDoc } from 'firebase/firestore'
import TeacherView from '../TeacherView'

const lesson = {
  id: 'l',
  title: 'Scratch',
  type: 'scratch',
  sandboxStarter: JSON.stringify({ a: { v: 'starter' } }),
  tasks: [{ id: 1, title: 'Task' }],
}
const typed = { a: { v: 'typed just now' } }
const wire = JSON.stringify(typed)

beforeEach(() => {
  pending.work = null
  for (const key of Object.keys(commands)) delete commands[key]
  mockSession = { state: 'active', currentTaskId: 1, students: {} }
})

async function stage() {
  getDoc.mockResolvedValue({ exists: () => true, data: () => lesson })
  render(<TeacherView lessonId="l" />)
  await waitFor(() => expect(captured.editor?.task).toBeTruthy())
  await act(async () => {})
  act(() => captured.navigator.onSandbox())
  await waitFor(() => expect(captured.editor.isInSandbox).toBe(true))
}

describe('the tutor sandbox takes the edit still waiting to be reported', () => {
  it.each([
    ['onGoLive', () => commands.enterSandbox.mock.calls.at(-1)[0].code],
    ['onPush', () => commands.pushSandboxCode.mock.calls.at(-1)[0]],
  ])('%s', async (action, sent) => {
    await stage()
    pending.work = typed
    await act(async () => captured.banner[action]())
    expect(sent()).toBe(wire)
    // (After Go Live this mocked session never reaches the sandbox, so the panel reloads.)
    if (action === 'onPush') expect(captured.editor.liveState).toEqual(typed)
  })
})
