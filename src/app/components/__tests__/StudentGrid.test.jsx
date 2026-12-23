import React from 'react'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import StudentGrid from '../StudentGrid'

vi.mock('../../../shared/TopicLibraryView', () => ({
  TopicLibraryDialog: () => <div data-testid="topic-library" />,
}))

vi.mock('../StudentModal', () => ({
  default: ({
    student,
    onClose,
    onPrev,
    onNext,
    hasPrev,
    hasNext,
    onSendVideoCallLink,
    onSetCopyCodeOverride,
    editHeld,
    onStopLive,
  }) => (
    <div data-testid="student-modal" data-edit-held={String(!!editHeld)}>
      <span data-testid="modal-name">{student.displayName}</span>
      <button onClick={onStopLive}>Stop Live</button>
      {hasPrev && <button onClick={onPrev}>Prev student</button>}
      {hasNext && <button onClick={onNext}>Next student</button>}
      {onSendVideoCallLink && (
        <button onClick={() => onSendVideoCallLink(student.anonymousId)}>
          Send video call link
        </button>
      )}
      {onSetCopyCodeOverride && (
        <button onClick={() => onSetCopyCodeOverride(student.anonymousId, 1, 'x')}>
          Edit Type this out
        </button>
      )}
      <button onClick={onClose}>Close modal</button>
    </div>
  ),
}))

const LESSON_WITH_CHECK = {
  type: 'python',
  tasks: [{ id: 1, title: 'Task 1', check: { type: 'output_contains', value: 'hello' } }],
}

const PYTHON_LESSON = {
  type: 'python',
  tasks: [{ id: 1, title: 'Task 1' }],
}

const ACTIVE_SESSION = { state: 'active', currentTaskId: 1 }

const STUDENTS = [
  {
    anonymousId: 's1',
    displayName: 'Alice',
    online: true,
    lastRunStatus: 'success',
    checkPassed: true,
  },
  {
    anonymousId: 's2',
    displayName: 'Bob',
    online: false,
    lastRunStatus: 'error',
    checkPassed: false,
  },
  { anonymousId: 's3', displayName: 'Carol', online: true, lastRunStatus: null, checkPassed: null },
]

// Opens a student's window the compact list's way: open their row, then its 👁 Open icon (on the
// name line, shown while the row is open).
async function openStudent(user, name) {
  const row = screen.getAllByTestId('student-row').find((el) => el.dataset.studentName === name)
  await user.click(within(row).getByTestId('row-main'))
  await user.click(within(row).getByRole('button', { name: `Open ${name}` }))
}

function mkProps(overrides = {}) {
  return {
    students: STUDENTS,
    lesson: PYTHON_LESSON,
    lessonId: 'lesson-1',
    session: ACTIVE_SESSION,
    onRename: vi.fn(),
    onRemove: vi.fn(),
    onGoLive: vi.fn(),
    onGoLiveForAll: vi.fn(),
    onStopLive: vi.fn(),
    onRemoteReset: vi.fn(),
    collapsed: false,
    onToggle: vi.fn(),
    ...overrides,
  }
}

describe('StudentGrid pause control visibility', () => {
  beforeEach(() => window.localStorage.removeItem('headstart_extra_class_tools'))

  it('hides Pause Coding by default', () => {
    render(<StudentGrid {...mkProps({ onTogglePaused: vi.fn() })} />)
    expect(screen.queryByText('Pause Coding')).not.toBeInTheDocument()
  })

  it('shows Pause Coding when extra class tools are on', () => {
    window.localStorage.setItem('headstart_extra_class_tools', '1')
    render(<StudentGrid {...mkProps({ onTogglePaused: vi.fn() })} />)
    expect(screen.getByText('Pause Coding')).toBeInTheDocument()
  })

  it('still shows Resume Coding while paused, even with the setting off', () => {
    render(
      <StudentGrid
        {...mkProps({
          onTogglePaused: vi.fn(),
          session: { ...ACTIVE_SESSION, isPaused: true },
        })}
      />
    )
    expect(screen.getByText('Resume Coding')).toBeInTheDocument()
  })
})

describe('StudentGrid', () => {
  describe('expanded (default) state', () => {
    it('renders one compact row per student', () => {
      render(<StudentGrid {...mkProps()} />)
      expect(screen.getAllByTestId('student-row')).toHaveLength(3)
    })

    it('renders the display name of each student', () => {
      render(<StudentGrid {...mkProps()} />)
      expect(screen.getByText('Alice')).toBeInTheDocument()
      expect(screen.getByText('Bob')).toBeInTheDocument()
      expect(screen.getByText('Carol')).toBeInTheDocument()
    })

    it('shows an empty state message when no students are present', () => {
      render(<StudentGrid {...mkProps({ students: [] })} />)
      expect(screen.getByText('No students yet.')).toBeInTheDocument()
    })

    it('shows check count badges when the current task has a check', () => {
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK })} />)
      // Alice passed (s1); Bob's run crashed (s2), which counts as errored, not failed
      expect(screen.getByTitle('Students who passed the completion check')).toHaveTextContent('1')
      expect(
        screen.getByTitle('Students whose latest run crashed with an error')
      ).toHaveTextContent('1')
      expect(
        screen.queryByTitle('Students who failed the completion check')
      ).not.toBeInTheDocument()
    })

    // #242: the header counts follow the same rules as the cards' chips, so a tutor override
    // shows up in both places.
    it('counts a tutor override as passed even when the run failed the check', () => {
      const students = [
        {
          ...STUDENTS[1],
          lastRunStatus: 'success',
          checkPassed: false,
          checkOverridePushedAt: 1700000000000,
          checkOverridePassed: true,
        },
      ]
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK, students })} />)
      expect(screen.getByTitle('Students who passed the completion check')).toHaveTextContent('1')
      expect(
        screen.queryByTitle('Students who failed the completion check')
      ).not.toBeInTheDocument()
    })

    it('counts a tutor override to failed as failed even when the run passed the check', () => {
      const students = [
        {
          ...STUDENTS[0],
          checkPassed: true,
          checkOverridePushedAt: 1700000000000,
          checkOverridePassed: false,
        },
      ]
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK, students })} />)
      expect(screen.getByTitle('Students who failed the completion check')).toHaveTextContent('1')
      expect(
        screen.queryByTitle('Students who passed the completion check')
      ).not.toBeInTheDocument()
    })

    it('does not count a crashed run as errored once a tutor override is in place', () => {
      const students = [
        {
          ...STUDENTS[1],
          checkOverridePushedAt: 1700000000000,
          checkOverridePassed: true,
        },
      ]
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK, students })} />)
      expect(screen.getByTitle('Students who passed the completion check')).toHaveTextContent('1')
      expect(
        screen.queryByTitle('Students whose latest run crashed with an error')
      ).not.toBeInTheDocument()
    })

    it('counts a run that finished but failed the check as failed', () => {
      const students = STUDENTS.map((st) =>
        st.anonymousId === 's2' ? { ...st, lastRunStatus: 'success' } : st
      )
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK, students })} />)
      expect(screen.getByTitle('Students who failed the completion check')).toHaveTextContent('1')
      expect(
        screen.queryByTitle('Students whose latest run crashed with an error')
      ).not.toBeInTheDocument()
    })

    it('shows hints two or more students share, and outlines their cards on click', () => {
      const hint = (text) => ({ text, source: 'check', failStreak: 1, taskId: '1', at: 1 })
      const students = [
        { ...STUDENTS[0], checkPassed: false, studentHint: hint('Use **quotes**') },
        { ...STUDENTS[1], studentHint: hint('Use quotes') },
        { ...STUDENTS[2], lastRunStatus: 'success', studentHint: hint('Something else') },
      ]
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK, students })} />)
      expect(screen.getByTestId('common-hints')).toHaveTextContent('Common hints right now (1)')
      const row = within(screen.getByTestId('common-hints')).getByRole('button', {
        name: /Use quotes/,
      })
      expect(row).toHaveTextContent('2')
      expect(row).toHaveAttribute('title', 'Alice, Bob')
      expect(screen.getByTestId('common-hints')).not.toHaveTextContent('Something else')
      fireEvent.click(row)
      expect(row).toHaveAttribute('aria-pressed', 'true')
    })

    it('shows no common-hints strip when no hint is shared', () => {
      render(<StudentGrid {...mkProps({ lesson: LESSON_WITH_CHECK })} />)
      expect(screen.queryByTestId('common-hints')).not.toBeInTheDocument()
    })

    it('does not show check count badges during a teacher-started sandbox', () => {
      render(
        <StudentGrid
          {...mkProps({
            lesson: LESSON_WITH_CHECK,
            session: { state: 'sandbox', currentTaskId: 1 },
          })}
        />
      )
      expect(
        screen.queryByTitle('Students who failed the completion check')
      ).not.toBeInTheDocument()
    })

    it('does not show check count badges when the task has no check', () => {
      render(<StudentGrid {...mkProps()} />)
      expect(
        screen.queryByTitle('Students who passed the completion check')
      ).not.toBeInTheDocument()
    })
  })

  describe('request fullscreen all', () => {
    it('does not show the button when no handler is provided', () => {
      render(<StudentGrid {...mkProps()} />)
      expect(screen.queryByText('⛶ Fullscreen All')).not.toBeInTheDocument()
    })

    it('does not show the button when there are no students', () => {
      render(<StudentGrid {...mkProps({ students: [], onRequestFullscreenAll: vi.fn() })} />)
      expect(screen.queryByText('⛶ Fullscreen All')).not.toBeInTheDocument()
    })

    it('calls onRequestFullscreenAll from the ⋯ menu and shows confirmation', async () => {
      const user = userEvent.setup()
      const onRequestFullscreenAll = vi.fn()
      render(<StudentGrid {...mkProps({ onRequestFullscreenAll })} />)
      await user.click(screen.getByRole('button', { name: 'More class actions' }))
      await user.click(screen.getByText('⛶ Fullscreen All'))
      expect(onRequestFullscreenAll).toHaveBeenCalledTimes(1)
      expect(screen.getByText('✓ Fullscreen requested')).toBeInTheDocument()
    })
  })

  describe('nudge Away students (in the ⋯ menu)', () => {
    const withAway = STUDENTS.map((st) =>
      st.anonymousId === 's3' ? { ...st, windowFocused: false } : st
    )

    it('disables the item and shows no attention dot when nobody is Away', async () => {
      const user = userEvent.setup()
      render(<StudentGrid {...mkProps({ onNudgeAway: vi.fn() })} />)
      expect(screen.queryByText(/Nudge Away/)).not.toBeInTheDocument()
      const more = screen.getByRole('button', { name: 'More class actions' })
      expect(within(more).queryByTestId('dropdown-indicator')).not.toBeInTheDocument()
      await user.click(more)
      expect(screen.getByRole('button', { name: /Nudge Away \(0\)/ })).toBeDisabled()
    })

    it('shows the Away count and nudges when clicked, with a dot on ⋯', async () => {
      const user = userEvent.setup()
      const onNudgeAway = vi.fn()
      render(<StudentGrid {...mkProps({ students: withAway, onNudgeAway })} />)
      const more = screen.getByRole('button', { name: /More class actions \(something/ })
      expect(within(more).getByTestId('dropdown-indicator')).toBeInTheDocument()
      await user.click(more)
      await user.click(screen.getByText('🔔 Nudge Away (1)'))
      expect(onNudgeAway).toHaveBeenCalledTimes(1)
      expect(screen.getByText('✓ Nudged')).toBeInTheDocument()
    })
  })

  describe('header', () => {
    it('keeps the title line to Students (n), ⋯ and the collapse arrow; counts go in the row below', () => {
      render(
        <StudentGrid
          {...mkProps({
            lesson: LESSON_WITH_CHECK,
            onRequestFullscreenAll: vi.fn(),
            onNudgeAway: vi.fn(),
            onDecideBadge: vi.fn(),
            onOpenBadgeSuggestions: vi.fn(),
            topics: [{ id: 't1', title: 'Loops' }],
          })}
        />
      )
      expect(screen.getByText('Students')).toHaveTextContent('Students (3)')
      const header = screen.getByTestId('student-grid-header')
      expect(header.style.flexWrap).toBe('nowrap')
      expect(within(header).queryByText('⛶ Fullscreen All')).not.toBeInTheDocument()
      expect(
        within(header).queryByTitle('Students who passed the completion check')
      ).not.toBeInTheDocument()
      expect(within(header).getByRole('button', { name: 'More class actions' })).toBeInTheDocument()
      expect(within(header).getByTitle('Collapse Students')).toBeInTheDocument()
      const statusRow = screen.getByTestId('student-grid-status-row')
      expect(statusRow.style.flexWrap).toBe('wrap')
      // Fullscreen All is a class action in the ⋯ menu.
      expect(within(statusRow).queryByText('⛶ Fullscreen All')).not.toBeInTheDocument()
      expect(
        within(statusRow).getByTitle('Students who passed the completion check')
      ).toBeInTheDocument()
      // Everything else lives in the menu until it's opened.
      expect(screen.queryByText(/Suggestions \(/)).not.toBeInTheDocument()
      expect(screen.queryByText('☑ Select')).not.toBeInTheDocument()
      expect(screen.queryByText('📖 Reference')).not.toBeInTheDocument()
    })

    it('lists Nudge Away, Suggestions, Select and Reference in the ⋯ menu', async () => {
      const user = userEvent.setup()
      render(
        <StudentGrid
          {...mkProps({
            onNudgeAway: vi.fn(),
            onDecideBadge: vi.fn(),
            onOpenBadgeSuggestions: vi.fn(),
            badgeSuggestions: { suggestions: [], pendingCountByStudent: {} },
            topics: [{ id: 't1', title: 'Loops' }],
          })}
        />
      )
      await user.click(screen.getByRole('button', { name: 'More class actions' }))
      expect(screen.getByText('🔔 Nudge Away (0)')).toBeInTheDocument()
      expect(screen.getByText('🏅 Suggestions (0)')).toBeInTheDocument()
      expect(screen.getByText('☑ Select')).toBeInTheDocument()
      expect(screen.getByText('📖 Reference')).toBeInTheDocument()
    })

    it('opens the topic library from 📖 Reference', async () => {
      const user = userEvent.setup()
      render(<StudentGrid {...mkProps({ topics: [{ id: 't1', title: 'Loops', content: '' }] })} />)
      await user.click(screen.getByRole('button', { name: 'More class actions' }))
      await user.click(screen.getByText('📖 Reference'))
      expect(screen.queryByText('📖 Reference')).not.toBeInTheDocument()
      expect(screen.getByTestId('topic-library')).toBeInTheDocument()
    })

    it('has no ⋯ menu when there is nothing to put in it', () => {
      render(<StudentGrid {...mkProps()} />)
      expect(screen.queryByRole('button', { name: /More class actions/ })).not.toBeInTheDocument()
    })
  })

  describe('share requests', () => {
    const sharing = STUDENTS.map((st) =>
      st.anonymousId === 's1' ? { ...st, shareRequestedAt: 5 } : st
    )

    it('prompts the tutor with Review / Not now for a student who wants to share', async () => {
      const user = userEvent.setup()
      const onDeclineShare = vi.fn()
      render(
        <StudentGrid
          {...mkProps({ students: sharing, onReadPendingShare: vi.fn(), onDeclineShare })}
        />
      )
      const banner = screen.getByTestId('share-request-banner')
      expect(banner).toHaveTextContent('Alice wants to share')
      expect(banner).toHaveAttribute('title', 'Alice wants to share their work with the class')
      await user.click(within(banner).getByRole('button', { name: 'Not now' }))
      expect(onDeclineShare).toHaveBeenCalledWith('s1')
      await user.click(within(banner).getByRole('button', { name: 'Review' }))
      expect(screen.getByTestId('modal-name')).toHaveTextContent('Alice')
    })

    it('shows no prompt when nobody wants to share', () => {
      render(<StudentGrid {...mkProps({ onReadPendingShare: vi.fn() })} />)
      expect(screen.queryByTestId('share-request-banner')).not.toBeInTheDocument()
    })
  })

  describe('collapsed state', () => {
    function renderCollapsed(studentOverrides = {}) {
      return render(
        <StudentGrid
          {...mkProps({ collapsed: true, lesson: LESSON_WITH_CHECK, ...studentOverrides })}
        />
      )
    }

    it('opens from a labelled Show button or a tap anywhere on the rail', async () => {
      const user = userEvent.setup()
      const onToggle = vi.fn()
      renderCollapsed({ onToggle })
      await user.click(screen.getByRole('button', { name: 'Show the students panel' }))
      expect(onToggle).toHaveBeenCalledTimes(1)
      await user.click(screen.getByText('joined'))
      expect(onToggle).toHaveBeenCalledTimes(2)
    })

    it('shows the total student count badge', () => {
      renderCollapsed()
      expect(screen.getByText('3')).toBeInTheDocument()
      expect(screen.getByText('joined')).toBeInTheDocument()
    })

    it('shows the run count', () => {
      renderCollapsed()
      // Alice and Bob have run (lastRunStatus != null)
      expect(screen.getByText('2')).toBeInTheDocument()
      expect(screen.getByText('run')).toBeInTheDocument()
    })

    it('shows passed and errored counts when task has a check', () => {
      renderCollapsed()
      expect(screen.getByText('passed')).toBeInTheDocument()
      expect(screen.getByText('errored')).toBeInTheDocument()
    })
  })

  describe('expand and modal navigation', () => {
    it('renders StudentModal for the student when their row is opened and Open is clicked', async () => {
      const user = userEvent.setup()
      render(<StudentGrid {...mkProps()} />)
      await openStudent(user, 'Alice')
      expect(screen.getByTestId('student-modal')).toBeInTheDocument()
      expect(screen.getByTestId('modal-name')).toHaveTextContent('Alice')
    })

    // Next / Prev follow the list's order: Bob is offline, so he is last.
    it('advances to the next student in the list when Next is clicked in the modal', async () => {
      const user = userEvent.setup()
      render(<StudentGrid {...mkProps()} />)
      await openStudent(user, 'Alice')
      expect(screen.getByTestId('modal-name')).toHaveTextContent('Alice')
      await user.click(screen.getByRole('button', { name: 'Next student' }))
      expect(screen.getByTestId('modal-name')).toHaveTextContent('Carol')
    })

    it('moves to the previous student in the list when Prev is clicked in the modal', async () => {
      const user = userEvent.setup()
      render(<StudentGrid {...mkProps()} />)
      await openStudent(user, 'Bob')
      await user.click(screen.getByRole('button', { name: 'Prev student' }))
      expect(screen.getByTestId('modal-name')).toHaveTextContent('Carol')
    })

    it('closes the modal when Close is clicked', async () => {
      const user = userEvent.setup()
      render(<StudentGrid {...mkProps()} />)
      await openStudent(user, 'Alice')
      expect(screen.getByTestId('student-modal')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Close modal' }))
      expect(screen.queryByTestId('student-modal')).not.toBeInTheDocument()
    })

    it('threads onSendVideoCallLink through to the expanded StudentModal', async () => {
      const user = userEvent.setup()
      const onSendVideoCallLink = vi.fn()
      render(<StudentGrid {...mkProps({ onSendVideoCallLink })} />)
      await openStudent(user, 'Alice')
      await user.click(screen.getByRole('button', { name: 'Send video call link' }))
      expect(onSendVideoCallLink).toHaveBeenCalledWith('s1')
    })

    it('threads onSetCopyCodeOverride through to the expanded StudentModal', async () => {
      const user = userEvent.setup()
      const onSetCopyCodeOverride = vi.fn()
      render(<StudentGrid {...mkProps({ onSetCopyCodeOverride })} />)
      await openStudent(user, 'Alice')
      await user.click(screen.getByRole('button', { name: 'Edit Type this out' }))
      expect(onSetCopyCodeOverride).toHaveBeenCalledWith('s1', 1, 'x')
    })
  })

  // A solid green 0 beside a solid red 0 rendered whenever the task had a check, whether
  // or not anyone had passed or failed - the electronics status strip in the two colours
  // the quiz fix is reclaiming.
  describe('check counters', () => {
    const withCheck = {
      type: 'python',
      tasks: [{ id: 1, title: 'T', check: { type: 'output_contains', value: 'hi' } }],
    }
    const session = { state: 'active', currentTaskId: 1 }

    it('hides both counters while nobody has passed or failed', () => {
      const students = [{ anonymousId: 's1', displayName: 'A', online: true, lastRunStatus: null }]
      render(<StudentGrid students={students} lesson={withCheck} session={session} />)
      expect(screen.queryByTitle(/passed the completion check/i)).not.toBeInTheDocument()
      expect(screen.queryByTitle(/failed the completion check/i)).not.toBeInTheDocument()
    })

    it('shows only the counter that has a value', () => {
      const students = [
        {
          anonymousId: 's1',
          displayName: 'A',
          online: true,
          lastRunStatus: 'success',
          checkPassed: true,
        },
      ]
      render(<StudentGrid students={students} lesson={withCheck} session={session} />)
      expect(screen.getByTitle(/passed the completion check/i)).toBeInTheDocument()
      expect(screen.queryByTitle(/failed the completion check/i)).not.toBeInTheDocument()
    })
  })
})

describe('StudentGrid live badges', () => {
  it('shows Suggestions with its count in the ⋯ menu (with a dot) and opens the panel', async () => {
    const user = userEvent.setup()
    const onOpenBadgeSuggestions = vi.fn()
    render(
      <StudentGrid
        {...mkProps({
          onOpenBadgeSuggestions,
          badgeSuggestions: { suggestions: [{}, {}], pendingCountByStudent: {} },
        })}
      />
    )
    const more = screen.getByRole('button', { name: /More class actions \(something/ })
    expect(within(more).getByTestId('dropdown-indicator')).toBeInTheDocument()
    await user.click(more)
    expect(screen.getByText('🏅 Suggestions (2)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Badge suggestions: 2 pending' }))
    expect(onOpenBadgeSuggestions).toHaveBeenCalled()
  })

  it('hides the Suggestions button outside a live session with nothing pending', () => {
    render(
      <StudentGrid
        {...mkProps({
          session: { state: 'waiting' },
          onOpenBadgeSuggestions: vi.fn(),
          badgeSuggestions: { suggestions: [] },
        })}
      />
    )
    expect(screen.queryByText(/Suggestions \(/)).not.toBeInTheDocument()
  })

  it('select mode awards a badge to several students with one bulkId', async () => {
    const user = userEvent.setup()
    const onDecideBadge = vi.fn(async () => ({ committed: true }))
    render(<StudentGrid {...mkProps({ onDecideBadge })} />)
    await user.click(screen.getByRole('button', { name: 'More class actions' }))
    await user.click(screen.getByRole('button', { name: '☑ Select' }))
    const award = screen.getByRole('button', { name: '🏅 Award badge' })
    expect(award).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'All' }))
    expect(screen.getByText('3 selected')).toBeInTheDocument()
    await user.click(award)
    expect(
      screen.getByRole('dialog', { name: /Award badge · Alice, Bob, Carol/ })
    ).toBeInTheDocument()
    await user.click(screen.getByTestId('badge-option-helpful_coder'))
    await user.click(screen.getByTestId('badge-award-confirm'))
    expect(onDecideBadge).toHaveBeenCalledTimes(3)
    const bulkIds = new Set(onDecideBadge.mock.calls.map((call) => call[2].bulkId))
    expect(bulkIds.size).toBe(1)
    expect([...bulkIds][0]).toMatch(/^bulk-helpful_coder-/)
    expect(onDecideBadge.mock.calls[0][2].source).toBe('manual')
  })

  it('has no select mode without a badge writer', () => {
    render(<StudentGrid {...mkProps()} />)
    expect(screen.queryByRole('button', { name: '☑ Select' })).not.toBeInTheDocument()
  })
})

describe('StudentGrid joining students', () => {
  const JOINING = [
    { tempId: 't1', typedName: 'Jamie', joinedAt: 1 },
    { tempId: 't2', typedName: '', joinedAt: 2 },
  ]

  it('lists joining students by the name they are typing, or Someone when empty', () => {
    render(<StudentGrid {...mkProps({ joiningStudents: JOINING })} />)
    const list = screen.getByRole('region', { name: 'Students joining' })
    expect(within(list).getByText('Jamie')).toBeInTheDocument()
    expect(within(list).getByText('Someone')).toBeInTheDocument()
    expect(within(list).getAllByText('(typing…)')).toHaveLength(2)
    expect(screen.getByText('2 joining…')).toBeInTheDocument()
  })

  it('lists joining students in the empty state too', () => {
    render(<StudentGrid {...mkProps({ students: [], joiningStudents: JOINING.slice(0, 1) })} />)
    expect(screen.getByRole('region', { name: 'Students joining' })).toHaveTextContent('Jamie')
    expect(screen.queryByText('No students yet.')).not.toBeInTheDocument()
  })

  it('Pull in opens an editor prefilled with the typed name and admits with the edited name', async () => {
    const user = userEvent.setup()
    const onAdmitJoining = vi.fn().mockResolvedValue(undefined)
    render(<StudentGrid {...mkProps({ joiningStudents: JOINING, onAdmitJoining })} />)

    await user.click(screen.getByRole('button', { name: 'Pull in Jamie' }))
    const input = screen.getByRole('textbox', { name: 'Name to join with' })
    expect(input).toHaveValue('Jamie')
    expect(input).toHaveAttribute('maxLength', '30')

    await user.clear(input)
    await user.type(input, '  Jamie B  ')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(onAdmitJoining).toHaveBeenCalledTimes(1)
    expect(onAdmitJoining).toHaveBeenCalledWith('t1', 'Jamie B')
    expect(screen.queryByRole('textbox', { name: 'Name to join with' })).not.toBeInTheDocument()
  })

  it('cannot admit with an empty name, and Cancel closes the editor', async () => {
    const user = userEvent.setup()
    const onAdmitJoining = vi.fn()
    render(<StudentGrid {...mkProps({ joiningStudents: JOINING, onAdmitJoining })} />)

    await user.click(screen.getByRole('button', { name: 'Pull in Someone' }))
    expect(screen.getByRole('textbox', { name: 'Name to join with' })).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox', { name: 'Name to join with' })).not.toBeInTheDocument()
    expect(onAdmitJoining).not.toHaveBeenCalled()
  })

  it('Hide names masks the typed names', async () => {
    const user = userEvent.setup()
    render(<StudentGrid {...mkProps({ joiningStudents: JOINING })} />)
    await user.click(screen.getByRole('button', { name: 'Hide names' }))
    const list = screen.getByRole('region', { name: 'Students joining' })
    expect(within(list).queryByText('Jamie')).not.toBeInTheDocument()
    expect(within(list).getAllByText('Someone')).toHaveLength(2)
  })

  it('shows no Pull in button without an admit handler', () => {
    render(<StudentGrid {...mkProps({ joiningStudents: JOINING })} />)
    expect(screen.queryByRole('button', { name: /Pull in/ })).not.toBeInTheDocument()
  })
})

// The old Needs you strip is folded into the compact list: help rows sit at the top with I'm on
// it, and Finished (N) replaces its names line.
describe('StudentGrid help rows (was the needs-you strip)', () => {
  const helpStudents = [
    ...STUDENTS,
    { anonymousId: 's4', displayName: 'Dan', online: true, needsHelp: true },
  ]
  const names = () => screen.getAllByTestId('student-row').map((row) => row.dataset.studentName)

  // I'm on it keeps the card on top, saying You're helping (sketch OK'd 17 Dec 2026).
  it('puts a help request first, opens the student, and keeps it there on I am on it', async () => {
    const props = mkProps({ students: helpStudents, lesson: LESSON_WITH_CHECK })
    render(<StudentGrid {...props} />)
    expect(names()[0]).toBe('Dan')
    const row = screen.getAllByTestId('student-row')[0]
    expect(within(row).getByTestId('row-status')).toHaveTextContent('Needs help')
    fireEvent.click(within(row).getByRole('button', { name: 'Help Dan' }))
    expect(props.onGoLive).toHaveBeenCalledWith('s4')
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }))
    fireEvent.click(within(row).getByRole('button', { name: /on it/ }))
    expect(names()[0]).toBe('Dan')
    expect(row).toHaveTextContent("You're helping")
    expect(screen.getByTestId('finished-filter')).toHaveTextContent('Finished (1)')
  })

  it('does not call anyone Stuck outside a live session', () => {
    const stuck = STUDENTS.map((st) =>
      st.anonymousId === 's3'
        ? {
            ...st,
            lastRunStatus: 'success',
            checkPassed: false,
            studentHint: { text: 'x', failStreak: 4, taskId: '1' },
          }
        : st
    )
    render(
      <StudentGrid
        {...mkProps({
          students: stuck,
          lesson: LESSON_WITH_CHECK,
          session: { state: 'sandbox', currentTaskId: 1 },
        })}
      />
    )
    expect(screen.getByTestId('student-grid').textContent).not.toMatch(/Stuck/)
  })
})

describe('StudentGrid: screen health (R3)', () => {
  it('counts Python stuck and screen errors in the header, and leads the row note', () => {
    const students = [
      { ...STUDENTS[0], health: 'python_stuck' },
      {
        ...STUDENTS[1],
        anonymousId: 's2',
        displayName: 'Bob',
        online: true,
        health: 'screen_error',
      },
    ]
    render(<StudentGrid {...mkProps({ students })} />)
    expect(screen.getByText('1 Python stuck')).toBeInTheDocument()
    expect(screen.getByText('1 screen error')).toBeInTheDocument()
    const notes = screen.getAllByTestId('row-health').map((note) => note.textContent)
    expect(notes).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Python stuck: they see Reload'),
        expect.stringContaining('Screen error: they see Try again'),
      ])
    )
  })

  it('counts over the class rows, leaving offline students out like the offline count', () => {
    const students = [
      { ...STUDENTS[0], health: 'python_stuck' },
      { ...STUDENTS[1], anonymousId: 's2', online: false, health: 'python_stuck' },
    ]
    render(<StudentGrid {...mkProps({ students })} />)
    expect(screen.getByText('1 Python stuck')).toBeInTheDocument()
  })

  // Third review (10 Nov): the header counts exactly the rows that show a chip, so the Finished
  // filter hiding a stuck row takes it out of the count too.
  it('counts only the rows on screen: the header always matches the chips', () => {
    const students = [STUDENTS[0], { ...STUDENTS[2], health: 'python_stuck' }]
    render(
      <StudentGrid {...mkProps({ students, lesson: LESSON_WITH_CHECK, session: ACTIVE_SESSION })} />
    )
    expect(screen.getByText('1 Python stuck')).toBeInTheDocument()
    expect(screen.getAllByTestId('row-health')).toHaveLength(1)
    fireEvent.click(within(screen.getByTestId('finished-filter')).getByRole('button'))
    expect(screen.queryAllByTestId('row-health')).toHaveLength(0)
    expect(screen.queryByText(/Python stuck$/)).not.toBeInTheDocument()
  })
})

describe('StudentGrid live view after a connection drop', () => {
  async function openAlice(overrides = {}) {
    const user = userEvent.setup()
    const props = mkProps({ connected: true, onRestoreLive: vi.fn(), ...overrides })
    const view = render(<StudentGrid {...props} />)
    await openStudent(user, 'Alice')
    const update = (connected, activeStudentView) =>
      view.rerender(
        <StudentGrid
          {...props}
          connected={connected}
          session={{ ...ACTIVE_SESSION, activeStudentView }}
        />
      )
    const held = () => screen.getByTestId('student-modal').dataset.editHeld
    const rerender = (extra) => view.rerender(<StudentGrid {...props} {...extra} />)
    return { user, props, update, held, rerender }
  }

  // The card is the confirmed live view, then the connection drops.
  async function dropped(overrides) {
    const card = await openAlice(overrides)
    card.update(true, 's1')
    card.update(false, 's1')
    return card
  }
  afterEach(() => vi.useRealTimers())

  it('sets the live view again once reconnected, holding Edit until it is back', async () => {
    const { props, update, held } = await openAlice()
    update(true, 's1')
    expect(held()).toBe('false')

    update(false, 's1')
    expect(held()).toBe('true')
    expect(props.onRestoreLive).not.toHaveBeenCalled()

    update(true, null)
    expect(props.onRestoreLive).toHaveBeenCalledWith('s1')
    expect(held()).toBe('true')

    update(true, 's1')
    expect(held()).toBe('false')
  })

  it('restores again when the server clears the view after the reconnect', async () => {
    const { props, update } = await dropped()
    update(true, 's1')
    props.onRestoreLive.mockClear()
    update(true, null)
    expect(props.onRestoreLive).toHaveBeenCalledWith('s1')
  })

  it('does not restore without a drop, over another view, or after the card is closed', async () => {
    const { user, props, update, held } = await openAlice()
    update(true, 's1')
    update(true, null)
    update(false, 's2')
    update(true, 's2')
    await user.click(screen.getByRole('button', { name: 'Close modal' }))
    update(true, null)
    expect(props.onRestoreLive).not.toHaveBeenCalled()
  })

  it('does not hold Edit when Stop Live clears the view without a drop', async () => {
    const { props, update, held } = await openAlice()
    update(true, 's1')
    update(true, null)
    expect(held()).toBe('false')
    expect(props.onRestoreLive).not.toHaveBeenCalled()
  })

  it('does not take the view back unless the card held it while connected', async () => {
    const { props, update } = await openAlice()
    update(true, 's1')
    update(true, 's2') // a second window took it
    update(false, 's2')
    update(true, null)
    expect(props.onRestoreLive).not.toHaveBeenCalled()
  })

  it('stops restoring once another window has the view after the reconnect', async () => {
    const { props, update, held } = await dropped()
    update(true, 's2')
    update(true, null)
    expect(props.onRestoreLive).not.toHaveBeenCalled()
    expect(held()).toBe('true')
  })

  it('ends the restore window after the view has been back for a while', async () => {
    const { props, update, held } = await dropped()
    vi.useFakeTimers()
    update(true, 's1')
    act(() => vi.advanceTimersByTime(60000))
    update(true, null)
    expect(props.onRestoreLive).not.toHaveBeenCalled()
    expect(held()).toBe('false')
  })

  it('restores after a second drop, when the first came before the card was live', async () => {
    const { props, update, held } = await openAlice()
    update(false, null) // the view was never confirmed
    update(true, null)
    expect(props.onRestoreLive).not.toHaveBeenCalled()
    update(true, 's1')
    update(false, 's1')
    update(true, null)
    expect(props.onRestoreLive).toHaveBeenCalledWith('s1')
    update(true, 's1')
    expect(held()).toBe('false')
  })

  it("does not undo the tutor's own Stop Live during the restore window", async () => {
    const { user, props, update, held } = await dropped()
    update(true, 's1')
    await user.click(screen.getByRole('button', { name: 'Stop Live' }))
    update(true, null)
    expect(props.onRestoreLive).not.toHaveBeenCalled()
    expect(held()).toBe('false')
  })

  it.each([
    ['ended', { session: { ...ACTIVE_SESSION, state: 'ended' } }],
    ['restarted', { session: { ...ACTIVE_SESSION, createdAt: 2 } }],
    ['without the student', { students: STUDENTS.filter((st) => st.anonymousId !== 's1') }],
  ])('never restores into a session that is %s', async (_name, after) => {
    const { props, rerender } = await dropped()
    rerender({ connected: true, ...after })
    expect(props.onRestoreLive).not.toHaveBeenCalled()
  })

  it('logs a rejected restore and tries again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const onRestoreLive = vi.fn(() => Promise.reject(new Error('nope')))
    const { update } = await dropped({ onRestoreLive })
    vi.useFakeTimers()
    update(true, null)
    for (let i = 0; i < 5; i++) await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(onRestoreLive).toHaveBeenCalledTimes(3)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
