import React from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const captured = {}

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(),
}))
vi.mock('../../../shared/firebase', () => ({ firestore: {} }))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../../auth/useAuth', () => ({
  useAuth: () => ({ user: { uid: 't1' }, role: 'teacher' }),
}))
vi.mock('../../../shared/topicLibrary', () => ({ useTopicLibrary: () => ({ topics: [] }) }))
// Class roster (Firestore listeners and the tutor-side saver) is covered by its own tests.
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

const sessionCommands = {}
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
          if (!sessionCommands[key]) sessionCommands[key] = vi.fn(async () => {})
          return sessionCommands[key]
        },
      }
    ),
}))

function capture(name) {
  return (props) => {
    captured[name] = props
    return null
  }
}
vi.mock('../teacher/TeacherEditorPanel', () => ({ default: capture('editor') }))
vi.mock('../../components/TaskNavigator', () => ({ default: capture('navigator') }))
vi.mock('../../components/TeacherSandboxBanner', () => ({ default: capture('sandboxBanner') }))
vi.mock('../../components/TopBar', () => ({
  default: ({ right }) => <header data-testid="top-bar">{right}</header>,
}))
// The calm top row renders the Rate control beside Countdown (rateControl).
vi.mock('../../components/TeacherSessionControls', () => ({
  default: (props) => {
    captured.sessionControls = props
    return <>{props.rateControl}</>
  },
}))
vi.mock('../../components/TeacherReportModal', () => ({ default: capture('report') }))
vi.mock('../teacher/BadgeSuggestionsPanel', async (importOriginal) => ({
  ...(await importOriginal()),
  default: capture('badgePanel'),
}))
vi.mock('../../../shared/lessonService', async (importOriginal) => ({
  ...(await importOriginal()),
  saveSessionReport: vi.fn(async () => {}),
}))
vi.mock('../../components/student-modal/PaneFocusDropdown', () => ({ default: () => null }))
vi.mock('../../components/StudentGrid', () => ({
  default: (props) => {
    captured.grid = props
    return null
  },
}))
vi.mock('../../components/ExplainerPanel', () => ({
  default: ({ title }) => <span data-testid="explainer">{title}</span>,
}))
vi.mock('../../components/TeacherTimers', () => ({ default: () => null }))
vi.mock('../teacher/TaskRatingPanel', () => ({
  default: (props) => {
    captured.rating = props
    return <span data-testid="task-rating" />
  },
}))
vi.mock('../teacher/CheckConditionsPanel', () => ({ default: () => null }))
vi.mock('../../pythonReload', async (importOriginal) => ({
  ...(await importOriginal()),
  reloadPage: vi.fn(),
}))

import { getDoc } from 'firebase/firestore'
import userEvent from '@testing-library/user-event'
import { reloadPage } from '../../pythonReload'
import TeacherView from '../TeacherView'

function turtleLesson() {
  return {
    id: 'turtle-lesson',
    title: 'Turtle',
    type: 'composed',
    sandboxStarter: 'turtle.circle(20)',
    tasks: [
      {
        id: 1,
        moduleType: 'turtle',
        title: 'Square',
        starterCode: 'turtle.forward(10)',
        codeStages: [{ label: 'Starter', role: 'starter', code: 'turtle.forward(10)' }],
      },
    ],
  }
}

async function renderTeacherView(lesson) {
  getDoc.mockResolvedValue({ exists: () => true, data: () => lesson })
  const view = render(<TeacherView lessonId={lesson.id} />)
  await waitFor(() => expect(captured.editor?.task).toBeTruthy())
  // The editor shows before the lesson-loaded effects (create the session, load the starter)
  // are sure to have run. A re-render in act runs them first, so no test races them.
  await act(async () => view.rerender(<TeacherView lessonId={lesson.id} />))
  return view
}

describe('TeacherView with a Python Turtle task', () => {
  beforeEach(() => {
    for (const key of Object.keys(captured)) delete captured[key]
    for (const key of Object.keys(sessionCommands)) delete sessionCommands[key]
    mockSession = { state: 'active', currentTaskId: 1, students: {} }
  })

  it('shows the turtle starter code as a string, not an HTML files object', async () => {
    await renderTeacherView(turtleLesson())
    // The starter code loads in an effect after the task is set, so wait for it.
    await waitFor(() => expect(captured.editor.liveState).toBe('turtle.forward(10)'))
  })

  it('stages, launches and pushes a turtle sandbox as code', async () => {
    const view = await renderTeacherView(turtleLesson())

    act(() => captured.navigator.onSandbox())
    await waitFor(() => expect(captured.editor.isInSandbox).toBe(true))
    expect(captured.editor.liveState).toBe('turtle.circle(20)')

    act(() => captured.editor.onChange('turtle.left(90)'))
    await waitFor(() => expect(captured.editor.liveState).toBe('turtle.left(90)'))

    await act(async () => captured.sandboxBanner.onGoLive())
    expect(sessionCommands.enterSandbox).toHaveBeenCalledWith({
      code: 'turtle.left(90)',
      previousTaskId: 1,
    })
    // The session is now in the sandbox: the banner (and its Push) stays on screen.
    mockSession = { state: 'sandbox', currentTaskId: 1, students: {} }
    await act(async () => view.rerender(<TeacherView lessonId="turtle-lesson" />))
    await waitFor(() => expect(captured.editor.liveState).toBe('turtle.left(90)'))

    await act(async () => captured.sandboxBanner.onPush())
    expect(sessionCommands.pushSandboxCode).toHaveBeenCalledWith('turtle.left(90)')
    expect(sessionCommands.pushSandboxFiles).not.toHaveBeenCalled()
  })
})

describe('TeacherView ending a class with badges waiting', () => {
  it('still shows them after End Session', async () => {
    for (const key of Object.keys(sessionCommands)) delete sessionCommands[key]
    const attempt = (submission, passed, loggedAt) => ({ submission, passed, loggedAt })
    const live = {
      state: 'active',
      createdAt: 1,
      startedAt: 1,
      currentTaskId: 1,
      students: { alex: { displayName: 'Alex' } },
      attemptLog: {
        alex: {
          1: { a: attempt('x', false, 10), b: attempt('y', false, 11), c: attempt('z', true, 12) },
        },
      },
    }
    mockSession = live
    const view = await renderTeacherView(turtleLesson())
    sessionCommands.readSessionArchive = vi.fn(async () => null)
    sessionCommands.endSession = vi.fn(async () => {
      mockSession = { ...live, state: 'ended', students: null }
    })
    act(() => captured.sessionControls.onEndSession())
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }))
    await waitFor(() => expect(sessionCommands.endSession).toHaveBeenCalled())
    await act(async () => view.rerender(<TeacherView lessonId="turtle-lesson" />))
    expect(captured.badgePanel.suggestions.map((s) => [s.studentId, s.badgeId])).toEqual([
      ['alex', 'persistence'],
    ])
    expect(captured.badgePanel.students.map((s) => s.displayName)).toEqual(['Alex'])

    // Awarded from the panel now: the open report and its named export have it too.
    mockSession = {
      ...mockSession,
      badges: { alex: { persistence: { status: 'awarded', source: 'teacher', decidedAt: 30 } } },
    }
    await act(async () => view.rerender(<TeacherView lessonId="turtle-lesson" />))
    expect(captured.report.report.badgeSummary.persistence.awarded).toBe(1)
    expect(captured.report.namedBadgeRows.map((r) => r.student)).toEqual(['Alex'])
  })
})

describe('TeacherView watching one student', () => {
  beforeEach(() => {
    for (const key of Object.keys(captured)) delete captured[key]
    for (const key of Object.keys(sessionCommands)) delete sessionCommands[key]
  })

  it('starts watching without waiting for the broadcast clear, which is still sent first', async () => {
    mockSession = { state: 'active', currentTaskId: 1, students: {} }
    const sent = []
    // The clear never finishes: watching must start anyway.
    sessionCommands.setTeacherLive = vi.fn(() => {
      sent.push('clear')
      return new Promise(() => {})
    })
    sessionCommands.setActiveStudentView = vi.fn(async () => sent.push('watch'))
    await renderTeacherView(turtleLesson())
    sent.length = 0
    await act(async () => void captured.grid.onGoLive('s1'))
    expect(sent).toEqual(['clear', 'watch'])
    expect(sessionCommands.setTeacherLive).toHaveBeenCalledWith(null)
    expect(sessionCommands.setActiveStudentView).toHaveBeenCalledWith('s1')
  })
})

describe('TeacherView opening a session', () => {
  beforeEach(() => {
    for (const key of Object.keys(captured)) delete captured[key]
    for (const key of Object.keys(sessionCommands)) delete sessionCommands[key]
  })

  it.each([
    ['no node', null, 1],
    ['a node with no state', { students: { a: { currentCode: 'x' } } }, 1],
    ['a running session', { state: 'active', currentTaskId: 1, students: {} }, 0],
    ['an ended session', { state: 'ended', currentTaskId: 1, students: {} }, 0],
  ])('asks for a fresh session for %s: %#', async (_name, session, calls) => {
    mockSession = session
    await renderTeacherView(turtleLesson())
    expect(sessionCommands.createSessionIfAbsent?.mock.calls.length ?? 0).toBe(calls)
  })

  // Repair happens when the dashboard loads only: a stray write after an Admin close must not
  // reopen the session from a tutor tab left open.
  it('does not reopen a session removed while open, even if a stray write follows', async () => {
    mockSession = { state: 'active', currentTaskId: 1, students: {} }
    const lesson = turtleLesson()
    getDoc.mockResolvedValue({ exists: () => true, data: () => lesson })
    const view = render(<TeacherView lessonId={lesson.id} />)
    await waitFor(() => expect(captured.editor?.task).toBeTruthy())

    mockSession = null // Closed from Admin.
    view.rerender(<TeacherView lessonId={lesson.id} />)
    mockSession = { students: { a: { currentCode: 'x' } } } // A stale student write.
    await act(async () => view.rerender(<TeacherView lessonId={lesson.id} />))
    expect(sessionCommands.createSessionIfAbsent?.mock.calls.length ?? 0).toBe(0)
  })
})

describe('TeacherView task slide', () => {
  beforeEach(() => {
    for (const key of Object.keys(captured)) delete captured[key]
    for (const key of Object.keys(sessionCommands)) delete sessionCommands[key]
    mockSession = { state: 'active', currentTaskId: 1, students: {} }
  })

  function explainerLesson() {
    const task = (id, title) => ({
      id,
      moduleType: 'turtle',
      title,
      explainer: `About ${title}`,
      starterCode: '',
      codeStages: [{ label: 'Starter', role: 'starter', code: '' }],
    })
    return {
      id: 'explainer-lesson',
      title: 'Explainers',
      type: 'composed',
      tasks: [task(1, 'One'), task(2, 'Two'), task(3, 'Three')],
    }
  }

  function enteringPanel() {
    return screen
      .getAllByTestId('explainer')
      .map((node) => node.closest('.task-slide-panel'))
      .find((panel) => panel.classList.contains('task-slide-panel--entering'))
  }

  it('slides the explainer forward to a later task and back to an earlier one', async () => {
    await renderTeacherView(explainerLesson())
    expect(enteringPanel()).toHaveTextContent('One')

    act(() => captured.navigator.onTaskSelect(3))
    await waitFor(() => expect(enteringPanel()).toHaveTextContent('Three'))
    expect(enteringPanel()).toHaveClass('task-slide-panel--forward')

    act(() => captured.navigator.onTaskSelect(2))
    await waitFor(() => expect(enteringPanel()).toHaveTextContent('Two'))
    expect(enteringPanel()).toHaveClass('task-slide-panel--backward')
  })
})

describe('TeacherView task rating', () => {
  beforeEach(() => {
    for (const key of Object.keys(captured)) delete captured[key]
    for (const key of Object.keys(sessionCommands)) delete sessionCommands[key]
    mockSession = {
      state: 'active',
      currentTaskId: 1,
      students: {},
      taskRatingLog: { 1: { rating: 4, whatWorkedWell: '', whatDidntWork: '' } },
    }
  })

  // The rating used to be an inline panel in <main> that squeezed or clipped the
  // task workspace; it now lives in the top bar and opens as a popover.
  it('renders the rating control in the top bar, not inside the centre column', async () => {
    await renderTeacherView(turtleLesson())

    const rating = screen.getByTestId('task-rating')
    expect(screen.getByTestId('top-bar').contains(rating)).toBe(true)
    expect(screen.getByRole('main').contains(rating)).toBe(false)
    expect(captured.rating.taskId).toBe(1)
    expect(captured.rating.existingRating).toEqual({
      rating: 4,
      whatWorkedWell: '',
      whatDidntWork: '',
    })
    expect(captured.rating.onSave).toBe(sessionCommands.setTaskRating)
  })

  it('hides the rating control in the sandbox', async () => {
    await renderTeacherView(turtleLesson())

    act(() => captured.navigator.onSandbox())
    await waitFor(() => expect(captured.editor.isInSandbox).toBe(true))
    expect(screen.queryByTestId('task-rating')).not.toBeInTheDocument()
  })
})

// The tutor window with no lesson: the shared not-found card, with the lesson id and a tutor's
// way back (never the student join screen), and a real retry when the load itself failed.
describe('TeacherView with no lesson', () => {
  it('a missing lesson shows the not-found card with the lesson id and the tutor code screen', async () => {
    getDoc.mockResolvedValue({ exists: () => false, data: () => null })
    render(<TeacherView lessonId="zzzz-nope" />)

    expect(await screen.findByRole('heading', { name: 'Hmm, no lesson there' })).toBeInTheDocument()
    expect(screen.getByText('Lesson: zzzz-nope')).toBeInTheDocument()
    const back = screen.getByRole('link', { name: 'Back to Teacher Dashboard' })
    expect(back).toHaveAttribute('href', '#/?teacher=true')
    expect(screen.queryByRole('link', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('a failed load says so, not "check the code", and Try again retries', async () => {
    getDoc.mockRejectedValue(new Error('offline'))
    render(<TeacherView lessonId="python-1-1" />)

    expect(
      await screen.findByText(
        'Something went wrong loading the lesson. Check your internet and try again.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(/Check the code/)).not.toBeInTheDocument()
    expect(screen.getByText('Lesson: python-1-1')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
  })
})
