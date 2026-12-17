import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentCard from '../StudentCard'
import StudentModal from '../StudentModal'
import { buildStageOptions } from '../../../shared/taskUtils'
import binary from '../../../activities/binary/definition.js'

// Tools opens on six plain actions; More tools unfolds the rest (sketch OK'd 17 Dec 2026).
function openToolsNow(scope = screen) {
  fireEvent.click(scope.getByRole('button', { name: /^Tools/ }))
  const more = screen.queryByRole('button', { name: 'More tools' })
  if (more) fireEvent.click(more)
}

// Teacher surfaces for hosted activity tasks (plan step 2.3): the card summary and device
// badge from currentAnswer, the modal's read-only/editable activity view, starter/complete
// reset options, and the Go Live restriction on quiz and activity tasks.

vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/TopicLibraryView', () => ({
  TopicLibraryDialog: () => <div data-testid="topic-library-dialog" />,
}))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
  InlineMarkdown: ({ content }) => <span>{content}</span>,
}))
vi.mock('../../../shared/CodeEditor', () => ({
  CodeEditor: ({ value }) => <textarea data-testid="code-editor" readOnly value={value ?? ''} />,
}))

const BINARY = {
  id: 1,
  title: 'Make numbers',
  taskType: 'activity',
  activityType: 'binary',
  mode: 'make_number',
  bits: 4,
  items: [
    { id: 'a', target: 5 },
    { id: 'b', target: 2 },
  ],
}
const LESSON = { type: 'python', tasks: [BINARY, { id: 2, title: 'Code task' }] }
const SESSION = { state: 'active', currentTaskId: 1 }
const HALF_DONE = JSON.stringify({
  v: 1,
  items: { a: { bits: '0101', carries: '' }, b: { bits: '0000', carries: '' } },
})

const STUDENT = {
  anonymousId: 'student-1',
  displayName: 'Jamie',
  online: true,
  checkPassed: null,
  lastRunStatus: null,
  currentAnswer: HALF_DONE,
  currentCode: '',
  currentOutput: '',
  currentFiles: null,
}

function modalProps(overrides = {}, student = {}) {
  return {
    student: { ...STUDENT, ...student },
    lesson: LESSON,
    session: SESSION,
    isLive: false,
    isLiveForAll: false,
    onGoLive: vi.fn(),
    onGoLiveForAll: vi.fn(),
    onStopLive: vi.fn(),
    onClose: vi.fn(),
    hasPrev: false,
    hasNext: false,
    onPrev: vi.fn(),
    onNext: vi.fn(),
    onRemoteReset: vi.fn(),
    onRequestTeacherStage: vi.fn(),
    ...overrides,
  }
}

describe('StudentCard on an activity task', () => {
  it("summarises the student's activity state", () => {
    render(<StudentCard student={STUDENT} lesson={LESSON} session={SESSION} />)
    expect(screen.getByTestId('activity-summary')).toHaveTextContent('1/2 correct')
    expect(screen.queryByTitle('Last run')).not.toBeInTheDocument()
  })

  // Sketch OK'd 3 Dec 2026: "N got · M missed" with the missed words under it, live in the round.
  it('shows a falling words round as got and missed, with the missed words', () => {
    const task = { ...BINARY, activityType: 'keyboard', mode: 'falling_words', bits: undefined }
    const round = { cleared: 8, missed: 4, done: false, missedByWord: [0, 2, 1, 1] }
    render(
      <StudentCard
        student={{ ...STUDENT, currentAnswer: JSON.stringify({ v: 1, items: { round } }) }}
        lesson={{ ...LESSON, tasks: [{ ...task, words: ['moon', 'galaxy', 'meteor', 'saturn'] }] }}
        session={SESSION}
      />
    )
    expect(screen.getByTestId('activity-summary')).toHaveTextContent(
      'playing · 8 got · 4 missedgalaxy, meteor, saturn'
    )
  })

  // Sketch OK'd 17 Dec 2026: an amber "Not clicked in" or green "Clicked in" label on the tile.
  it('says whether the student has clicked into a keyboard task', () => {
    const task = {
      ...BINARY,
      activityType: 'keyboard',
      mode: 'find_key',
      bits: undefined,
      items: [{ id: 'a', key: 'Backspace' }],
    }
    const answer = (keysOn) => JSON.stringify({ v: 1, keysOn, items: { a: {} } })
    const { rerender } = render(
      <StudentCard
        student={{ ...STUDENT, currentAnswer: answer(false) }}
        lesson={{ ...LESSON, tasks: [task] }}
        session={SESSION}
      />
    )
    expect(screen.getByTestId('card-keys-on')).toHaveTextContent('Not clicked in')
    expect(screen.getByTestId('card-keys-on')).toHaveClass('card-summary-keys--off')
    rerender(
      <StudentCard
        student={{ ...STUDENT, currentAnswer: answer(true) }}
        lesson={{ ...LESSON, tasks: [task] }}
        session={SESSION}
      />
    )
    expect(screen.getByTestId('card-keys-on')).toHaveTextContent('Clicked in')
    expect(screen.getByTestId('card-keys-on')).not.toHaveClass('card-summary-keys--off')
  })

  it('says not started before any answer arrives', () => {
    render(
      <StudentCard
        student={{ ...STUDENT, currentAnswer: null }}
        lesson={LESSON}
        session={SESSION}
      />
    )
    expect(screen.getByTestId('activity-summary')).toHaveTextContent('Not started')
  })

  it('shows the marked result once submitted, and the device badge', () => {
    const touchAnswer = JSON.stringify({
      v: 1,
      device: { touch: true },
      items: {},
    })
    const lesson = {
      type: 'python',
      tasks: [
        {
          id: 1,
          title: 'Mouse',
          taskType: 'activity',
          activityType: 'mouse',
          targets: [{ id: 'star', label: 'star', x: 0.5, y: 0.5 }],
          items: [{ id: 'a', action: 'click', target: 'star' }],
        },
      ],
    }
    render(
      <StudentCard
        student={{
          ...STUDENT,
          currentAnswer: touchAnswer,
          lastRunStatus: 'submitted',
          checkPassed: false,
        }}
        lesson={lesson}
        session={SESSION}
      />
    )
    expect(screen.getByTestId('activity-device')).toHaveTextContent('Touch screen')
    expect(screen.getByLabelText('Failed')).toBeInTheDocument()
  })
})

describe('StudentModal on an activity task', () => {
  it("shows the student's activity read-only, without code tools or student Go Live", () => {
    render(<StudentModal {...modalProps({ onRemoteRun: vi.fn() })} />)
    // The tutor's view follows the student to question 2; the tutor-only picker opens question 1.
    fireEvent.click(screen.getByRole('button', { name: 'Item 1, done' }))
    const four = screen.getByRole('switch', { name: 'Bits 4 column' })
    expect(four).toHaveAttribute('aria-checked', 'true')
    expect(four).toBeDisabled()
    // Take over every screen lives in the Live ▾ (Deep Review U7): no Live ▾ here.
    expect(screen.queryByRole('button', { name: /^Live/ })).not.toBeInTheDocument()
    const more = screen.queryByRole('button', { name: /^Tools/ })
    if (more) fireEvent.click(more)
    expect(screen.queryByRole('button', { name: /Go Live for All/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Run their code' })).not.toBeInTheDocument()
    // Support is a section of the open More menu now.
    expect(screen.getByRole('region', { name: 'Support' })).toBeInTheDocument()
    expect(screen.queryByText('Reveal')).not.toBeInTheDocument()
  })

  it('still lets the teacher stop a broadcast that is already running', () => {
    const onStopLive = vi.fn()
    render(<StudentModal {...modalProps({ isLive: true, isLiveForAll: true, onStopLive })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Stop Live' }))
    expect(onStopLive).toHaveBeenCalled()
  })

  it('lets the teacher edit the activity and pushes the serialised state', () => {
    const onTeacherAnswerEdit = vi.fn()
    render(<StudentModal {...modalProps({ onTeacherAnswerEdit })} />)
    openToolsNow()
    fireEvent.click(screen.getByRole('button', { name: '✏️ Edit answers' }))
    // Question 1 is already right, so the tutor's view is on question 2: make 2. (The tutor-only
    // picker can open any question; students have no in-task navigation.)
    expect(screen.getByRole('button', { name: 'Item 1, done' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: 'Bits 2 column' }))
    const solved = {
      v: 1,
      items: { a: { bits: '0101', carries: '' }, b: { bits: '0010', carries: '' } },
    }
    expect(onTeacherAnswerEdit).toHaveBeenLastCalledWith('student-1', {
      answer: JSON.stringify(solved),
      passed: true,
    })
    expect(binary.grade(BINARY, solved).passed).toBe(true)
    // The teacher's edit shows immediately.
    expect(screen.getByRole('switch', { name: 'Bits 2 column' })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('pushes a partial edit unmarked', () => {
    const onTeacherAnswerEdit = vi.fn()
    render(<StudentModal {...modalProps({ onTeacherAnswerEdit })} />)
    openToolsNow()
    fireEvent.click(screen.getByRole('button', { name: '✏️ Edit answers' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Bits 8 column' }))
    expect(onTeacherAnswerEdit).toHaveBeenLastCalledWith('student-1', {
      answer: expect.any(String),
      passed: null,
    })
  })

  it('offers Start again / Complete as the reset stages', () => {
    render(<StudentModal {...modalProps()} />)
    expect(buildStageOptions(BINARY, 'python')).toEqual([
      { value: 'starter', label: 'Start again' },
      { value: 'complete', label: 'Complete (show answers)' },
    ])
    openToolsNow()
    expect(screen.getByText('Choose what they see first')).toBeInTheDocument()
  })
})

describe('Go Live restriction', () => {
  it('does not offer Go Live for All on a quiz task', () => {
    const lesson = {
      type: 'python',
      tasks: [
        {
          id: 1,
          title: 'Quiz',
          taskType: 'quiz',
          quizType: 'multiple_choice',
          options: [{ id: 'a', text: 'A' }],
        },
      ],
    }
    render(<StudentModal {...modalProps({ lesson })} />)
    // Take over every screen lives in the Live ▾ (Deep Review U7): no Live ▾ here.
    expect(screen.queryByRole('button', { name: /^Live/ })).not.toBeInTheDocument()
    const more = screen.queryByRole('button', { name: /^Tools/ })
    if (more) fireEvent.click(more)
    expect(screen.queryByRole('button', { name: /Go Live for All/ })).not.toBeInTheDocument()
  })

  it('still offers Go Live for All on a code task', () => {
    const onGoLiveForAll = vi.fn()
    render(
      <StudentModal
        {...modalProps({ onGoLiveForAll, session: { ...SESSION, currentTaskId: 2 } })}
      />
    )
    const header = screen.getByRole('dialog')
    // Its one home is the Live ▾ (Deep Review U7), no longer Tools too.
    fireEvent.click(within(header).getByRole('button', { name: /^Live/ }))
    fireEvent.click(
      within(header).getByRole('button', { name: '📡 Take over every screen (Go Live for All)' })
    )
    expect(onGoLiveForAll).toHaveBeenCalled()
  })

  it('also offers "Show to class (keep coding)", which broadcasts in panel mode', () => {
    const onGoLiveForAll = vi.fn()
    render(
      <StudentModal
        {...modalProps({ onGoLiveForAll, session: { ...SESSION, currentTaskId: 2 } })}
      />
    )
    const header = screen.getByRole('dialog')
    // One tap in the header now, not in More.
    fireEvent.click(within(header).getByRole('button', { name: /Show to class/ }))
    expect(onGoLiveForAll).toHaveBeenCalledWith('panel')
  })
})
