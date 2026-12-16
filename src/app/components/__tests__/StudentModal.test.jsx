import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import StudentModal from '../StudentModal'
import { onFlushPendingWork } from '../../../shared/flushPendingWork'

const editorSpy = vi.hoisted(() => ({ onSelectionChange: null, onPick: null, highlights: [] }))
vi.mock('../../../shared/CodeEditor', () => ({
  CodeEditor: ({ value, onChange, readOnly, onSelectionChange, onPick, teacherHighlights }) => (
    Object.assign(editorSpy, { onSelectionChange, onPick, highlights: teacherHighlights ?? [] }),
    (
      <textarea
        data-testid="code-editor"
        value={value ?? ''}
        readOnly={readOnly}
        onChange={(event) => onChange?.(event.target.value)}
      />
    )
  ),
}))

const scratchExternalStateSpy = vi.fn()
// What the mock workspace holds back until its reader asks (Scratch debounces its saves).
const scratchEdit = vi.hoisted(() => ({ onStateChange: null, pending: null }))
vi.mock('../../../modules/scratch/ScratchWorkspace.jsx', () => ({
  default: function MockScratchWorkspace({ externalState, waitingNote, onStateChange }) {
    scratchExternalStateSpy(externalState)
    scratchEdit.onStateChange = onStateChange
    React.useEffect(
      () =>
        onFlushPendingWork(() => {
          if (scratchEdit.pending) onStateChange?.(scratchEdit.pending)
          scratchEdit.pending = null
        }),
      [onStateChange]
    )
    return <div data-testid="scratch-workspace">{waitingNote}</div>
  },
  SPRITE_TYPES: [],
}))

vi.mock('../IframePreview', () => ({
  default: () => <div data-testid="iframe-preview" />,
}))

vi.mock('../QuizTask', () => ({
  default: ({ task, selectedAnswer, onSelectAnswer, disabled }) => (
    <div data-testid="quiz-task" data-disabled={String(!!disabled)}>
      <span>{task?.title}</span>
      <span data-testid="quiz-selected">{selectedAnswer}</span>
      {onSelectAnswer && (
        <button type="button" onClick={() => onSelectAnswer({ b1: 'pri' }, null)}>
          mock-edit
        </button>
      )}
    </div>
  ),
}))

vi.mock('../OutputPanel', () => ({
  default: ({ output, inputPrompt, inputReadOnly, mirroredInputValue }) => (
    <div data-testid="output-panel">
      {output}
      {inputPrompt !== null && inputPrompt !== undefined && (
        <div
          data-testid="output-panel-input-prompt"
          data-readonly={inputReadOnly ? 'true' : 'false'}
        >
          {mirroredInputValue}
        </div>
      )}
    </div>
  ),
}))

vi.mock('../ExplainerPanel', () => ({
  default: ({ content }) => <div data-testid="explainer-panel">{content}</div>,
}))

vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/TopicLibraryView', () => ({
  TopicLibraryDialog: ({ topicType }) => (
    <div data-testid="topic-library-dialog" data-topic-type={topicType} />
  ),
}))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))

const BASE_STUDENT = {
  anonymousId: 'student-1',
  displayName: 'Jamie',
  online: true,
  checkPassed: false,
  currentCode: 'print("hello")',
  currentOutput: 'hello',
  lastRunStatus: 'success',
  currentFiles: null,
  currentAnswer: null,
  currentActivity: null,
  currentActiveFile: null,
  currentSelection: null,
}

const PYTHON_LESSON = {
  type: 'python',
  tasks: [{ id: 1, title: 'Task 1' }],
}

const SCRATCH_LESSON = {
  type: 'scratch',
  tasks: [{ id: 1, title: 'Scratch Task', starterBlocks: { sprite1: { blocks: [] } } }],
}

const ACTIVE_SESSION = { state: 'active', currentTaskId: 1 }

function mkProps(overrides = {}, studentOverrides = {}) {
  return {
    student: { ...BASE_STUDENT, ...studentOverrides },
    lesson: PYTHON_LESSON,
    session: ACTIVE_SESSION,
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
    ...overrides,
  }
}

const CODE_ARRANGE_LESSON = {
  type: 'python',
  tasks: [
    {
      id: 1,
      title: 'Arrange Task',
      taskType: 'code_arrange',
      moduleType: 'python',
      lines: [
        { id: 'L1', parts: [{ type: 'slot', id: 'L1', code: 'print(1)' }] },
        { id: 'L2', parts: [{ type: 'slot', id: 'L2', code: 'print(2)' }] },
      ],
      distractors: [{ id: 'D1', code: 'print(99)' }],
    },
  ],
}

describe('code_arrange tasks', () => {
  it("renders the tile board matching the student's assembled code, not a raw code editor", () => {
    render(
      <StudentModal
        {...mkProps({ lesson: CODE_ARRANGE_LESSON }, { currentCode: 'print(1)\nprint(2)' })}
      />
    )

    expect(screen.queryByTestId('code-editor')).not.toBeInTheDocument()
    // Both tiles are placed in their slots — the distractor stays in the pool.
    expect(screen.getAllByText('print(1)')).toHaveLength(1)
    expect(screen.getAllByText('print(2)')).toHaveLength(1)
    expect(screen.getByText('print(99)')).toBeInTheDocument()
  })

  it('shows empty slots when the student has not placed any tiles yet', () => {
    render(<StudentModal {...mkProps({ lesson: CODE_ARRANGE_LESSON }, { currentCode: '' })} />)

    expect(screen.queryByTestId('code-editor')).not.toBeInTheDocument()
    expect(screen.getAllByText('Empty line')).toHaveLength(2)
  })

  it('shows the live code editor, not the stale tile board, once the session is in sandbox mode', () => {
    render(
      <StudentModal
        {...mkProps(
          { lesson: CODE_ARRANGE_LESSON, session: { state: 'sandbox', currentTaskId: 1 } },
          { currentCode: 'print("free code")' }
        )}
      />
    )

    expect(screen.getByTestId('code-editor')).toBeInTheDocument()
    expect(screen.queryByText('print(1)')).not.toBeInTheDocument()
  })
})

// "Edit answers" on a code_arrange task: the tutor places a tile and the student's slots update.
describe('tutor edit of a code_arrange board', () => {
  it('pushes the new tile placement to the student', () => {
    const onTeacherAnswerEdit = vi.fn()
    render(
      <StudentModal
        {...mkProps(
          { lesson: CODE_ARRANGE_LESSON, onTeacherAnswerEdit },
          { currentCodeArrangeSlots: { L1: 'L2' } }
        )}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: '✏️ Edit answers' }))
    fireEvent.click(screen.getByText('print(1)'))
    fireEvent.click(screen.getByTestId('code-arrange-slot-L2'))
    expect(onTeacherAnswerEdit).toHaveBeenCalledWith('student-1', {
      codeArrangeSlots: { L1: 'L2', L2: 'L1' },
    })
  })
})

// On an arrange board the only edit is the tile arranger, not the plain code Edit.
describe('Edit on a code_arrange task', () => {
  it('offers no plain code Edit, only the tile arranger', () => {
    render(
      <StudentModal
        {...mkProps({
          lesson: CODE_ARRANGE_LESSON,
          onRequestTeacherEdit: vi.fn(),
          onTeacherAnswerEdit: vi.fn(),
        })}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    const codeEdit = screen
      .getAllByRole('button')
      .filter((b) => b.textContent.startsWith('✏') && !b.textContent.includes('Edit answers'))
    expect(codeEdit).toHaveLength(0)
  })
})

// Tutor tile highlights: "👀 Highlight tiles" turns a tap on a blank into a highlight for the
// student (with the note typed so far), a second tap removes it, and Clear all removes them all.
describe('tutor tile highlights', () => {
  const slots = { L1: 'D1', L2: 'L2' }
  function highlightProps(extra = {}, student = {}) {
    return mkProps(
      {
        lesson: CODE_ARRANGE_LESSON,
        onPushTileHighlight: vi.fn(),
        onRemoveTileHighlights: vi.fn(),
        onClearTileHighlights: vi.fn(),
        ...extra,
      },
      { currentCodeArrangeSlots: slots, ...student }
    )
  }

  it('highlights a tapped blank with the note, without editing the student’s tiles', () => {
    const props = highlightProps({ onTeacherAnswerEdit: vi.fn() })
    render(<StudentModal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: '👀 Highlight tiles' }))
    fireEvent.change(screen.getByLabelText('Note for the next highlighted tile'), {
      target: { value: 'Is this line needed?' },
    })
    fireEvent.click(screen.getByTestId('code-arrange-slot-L1'))
    expect(props.onPushTileHighlight).toHaveBeenCalledWith('student-1', {
      taskId: 1,
      targetId: 'L1',
      tileId: 'D1',
      note: 'Is this line needed?',
      replaceIds: [],
    })
    expect(props.onTeacherAnswerEdit).not.toHaveBeenCalled()
  })

  it('removes a highlight on a second tap and clears all from the bar', () => {
    const props = highlightProps(
      {},
      {
        teacherTileHighlights: {
          h1: { taskId: '1', targetId: 'L1', tileId: 'D1', note: null, createdAt: 1 },
        },
      }
    )
    render(<StudentModal {...props} />)
    expect(screen.getByTestId('code-arrange-slot-L1')).toHaveAttribute(
      'data-tutor-highlight',
      'true'
    )
    expect(screen.getByTestId('tile-highlight-bar')).toHaveTextContent('1 tile highlighted')
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: '👀 Highlight tiles' }))
    fireEvent.click(screen.getByTestId('code-arrange-slot-L1'))
    expect(props.onRemoveTileHighlights).toHaveBeenCalledWith('student-1', ['h1'])
    fireEvent.click(screen.getByTestId('tile-highlight-clear-all'))
    expect(props.onClearTileHighlights).toHaveBeenCalledWith('student-1')
  })

  it('hides a highlight whose tile the student has moved', () => {
    render(
      <StudentModal
        {...highlightProps(
          {},
          {
            currentCodeArrangeSlots: { L1: 'L1', L2: 'L2' },
            teacherTileHighlights: {
              h1: { taskId: '1', targetId: 'L1', tileId: 'D1', note: null, createdAt: 1 },
            },
          }
        )}
      />
    )
    expect(screen.getByTestId('code-arrange-slot-L1')).not.toHaveAttribute('data-tutor-highlight')
    expect(screen.queryByTestId('tile-highlight-bar')).not.toBeInTheDocument()
  })

  it('offers no tile highlights on an ordinary code task', () => {
    render(<StudentModal {...mkProps({ onPushTileHighlight: vi.fn() })} />)
    expect(screen.queryByTestId('tile-highlight-toggle')).not.toBeInTheDocument()
  })
})

describe('StudentModal', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    [
      'HTML',
      {
        type: 'html',
        tasks: [
          {
            id: 1,
            title: 'HTML task',
            starterFiles: [{ name: 'index.html', type: 'html', content: '<p>Hello</p>' }],
          },
        ],
      },
    ],
    [
      'ArcadeKit',
      { type: 'arcade', tasks: [{ id: 1, title: 'Arcade task', starterCode: 'game.run()' }] },
    ],
    ['Electronics', { type: 'electronics', tasks: [{ id: 1, title: 'Circuit task' }] }],
    [
      'a composed ArcadeKit task',
      {
        type: 'composed',
        tasks: [{ id: 1, moduleType: 'arcade', title: 'Arcade task', starterCode: 'game.run()' }],
      },
    ],
  ])('offers teacher live editing for %s workspaces', async (_name, lesson) => {
    const user = userEvent.setup()
    const onRequestTeacherEdit = vi.fn()
    render(<StudentModal {...mkProps({ lesson, onRequestTeacherEdit })} />)

    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    await user.click(screen.getByRole('button', { name: /Edit Code/i }))

    expect(onRequestTeacherEdit).toHaveBeenCalledWith('student-1')
  })

  it("passes a composed lesson's per-task module type to the topic library", async () => {
    const user = userEvent.setup()
    const lesson = {
      type: 'composed',
      tasks: [{ id: 1, moduleType: 'python', title: 'Python task' }],
    }
    render(
      <StudentModal
        {...mkProps({ lesson, topics: [{ id: 't1', title: 'Loops' }], onSendToTopic: vi.fn() })}
      />
    )

    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    await user.click(screen.getByRole('button', { name: /Send Topic/ }))

    expect(screen.getByTestId('topic-library-dialog')).toHaveAttribute('data-topic-type', 'python')
  })

  it('renders the student display name', () => {
    render(<StudentModal {...mkProps()} />)
    expect(screen.getByText('Jamie')).toBeInTheDocument()
  })

  it('names each highlight mark (✅ ❌ ❓ 💡 ⭐) for the tutor', () => {
    render(<StudentModal {...mkProps({ isLive: true })} />)
    expect(screen.getByRole('button', { name: 'Mark as right' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Mark as a mistake' })).toHaveAttribute(
      'title',
      'Mark as a mistake'
    )
    expect(screen.getByRole('button', { name: 'Mark as great work' })).toBeInTheDocument()
  })

  // Fun moment (sketch OK'd 2 Dec 2026, "one toolbar, no Highlight / Pin switch"): the tutor taps
  // a spot, then one ready message, and it is sent at once, in the words they say in class.
  it('sends a ready message at once to the spot the tutor tapped, with no mode to pick first', async () => {
    const { act } = await import('@testing-library/react')
    const onAddHighlight = vi.fn()
    const code = 'for turn in range(3):\nprint(turn)\n'
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight }, { currentCode: code })} />)
    expect(screen.queryByRole('button', { name: '📌 Pin' })).not.toBeInTheDocument()
    // The student typing moves the mirror's cursor: that is not the tutor's tap.
    act(() => editorSpy.onSelectionChange({ from: 2, to: 2 }))
    fireEvent.click(screen.getByRole('button', { name: /Indent/ }))
    expect(screen.getByRole('menuitem', { name: /Just indent this line/ })).toBeDisabled()
    act(() => editorSpy.onPick(code.indexOf('turn)') + 1))
    expect(editorSpy.highlights.filter((h) => h.pending)).toEqual([
      expect.objectContaining({ kind: 'pin' }),
    ])
    fireEvent.click(screen.getByRole('menuitem', { name: /Just indent this line/ }))
    expect(onAddHighlight).toHaveBeenCalledWith('student-1', {
      file: expect.anything(),
      from: code.indexOf('print'),
      to: code.indexOf('print'),
      emoji: '➡️',
      note: 'Just indent this line',
      kind: 'pin',
    })
    expect(editorSpy.highlights.filter((h) => h.pending)).toEqual([])
  })

  it('marks every line of a drag with an indent message', async () => {
    const { act } = await import('@testing-library/react')
    const onAddHighlight = vi.fn()
    const code = 'if ok:\nprint(1)\nprint(2)\n'
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight }, { currentCode: code })} />)
    act(() =>
      editorSpy.onSelectionChange(
        { from: code.indexOf('print'), to: code.length - 3 },
        { user: true }
      )
    )
    fireEvent.click(screen.getByRole('button', { name: /Indent/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Just indent this line/ }))
    expect(onAddHighlight.mock.calls.map(([, entry]) => entry.from)).toEqual([
      code.indexOf('print(1)'),
      code.indexOf('print(2)'),
    ])
  })

  it('pins a tap away from an old range at once (a touch selection arrives after the tap)', async () => {
    const { act } = await import('@testing-library/react')
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight: vi.fn() })} />)
    act(() => editorSpy.onSelectionChange({ from: 0, to: 5 }))
    act(() => editorSpy.onPick(10))
    expect(editorSpy.highlights.filter((h) => h.pending)).toEqual([
      expect.objectContaining({ kind: 'pin', from: 10 }),
    ])
  })

  it('does not bring a sent range back when the student types (the mirror only maps it)', async () => {
    const { act } = await import('@testing-library/react')
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight: vi.fn() })} />)
    act(() => editorSpy.onSelectionChange({ from: 0, to: 5 }))
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    act(() => editorSpy.onSelectionChange({ from: 1, to: 6 }, { user: false }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('highlights a dragged selection (the click that ends a drag is not a pin)', async () => {
    const { act } = await import('@testing-library/react')
    const onAddHighlight = vi.fn()
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight })} />)
    act(() => editorSpy.onSelectionChange({ from: 0, to: 5 }))
    act(() => editorSpy.onPick(5))
    expect(editorSpy.highlights.filter((h) => h.pending)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: /Symbols/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Take that bracket out/ }))
    expect(onAddHighlight).toHaveBeenCalledWith('student-1', {
      file: expect.anything(),
      from: 0,
      to: 5,
      emoji: '🔣',
      note: 'Take that bracket out',
    })
  })

  it("sends the tutor's own words as a 📌 pin at a spot (words needed) or a marked highlight", async () => {
    const { act } = await import('@testing-library/react')
    const onAddHighlight = vi.fn()
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight })} />)
    const send = screen.getByRole('button', { name: 'Send' })
    act(() => editorSpy.onPick(6))
    expect(send).toBeDisabled()
    const words = screen.getByLabelText('Your own words')
    expect(words).toHaveAttribute('maxLength', '80')
    fireEvent.change(words, { target: { value: 'Just add a comma' } })
    fireEvent.click(send)
    expect(onAddHighlight).toHaveBeenLastCalledWith(
      'student-1',
      expect.objectContaining({ from: 6, to: 6, emoji: '📌', kind: 'pin' })
    )
    act(() => editorSpy.onSelectionChange({ from: 0, to: 5 }))
    fireEvent.click(screen.getByRole('button', { name: 'Ask a question about this' }))
    expect(send).toBeEnabled()
    fireEvent.click(send)
    expect(onAddHighlight).toHaveBeenLastCalledWith('student-1', {
      file: expect.anything(),
      from: 0,
      to: 5,
      emoji: '❓',
      note: null,
    })
  })

  it('marks the tapped spot in the mirror until it is sent or cleared', async () => {
    const { act } = await import('@testing-library/react')
    render(<StudentModal {...mkProps({ isLive: true, onAddHighlight: vi.fn() })} />)
    const pending = () => editorSpy.highlights.filter((h) => h.pending)
    act(() => editorSpy.onPick(5))
    expect(pending()).toEqual([expect.objectContaining({ kind: 'pin', from: 5, to: 5 })])
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(pending()).toEqual([])
  })

  it('sends the pin where the marker now is after the student typed before the spot', async () => {
    const { act } = await import('@testing-library/react')
    const onAddHighlight = vi.fn()
    const props = mkProps({ isLive: true, onAddHighlight })
    const { rerender } = render(<StudentModal {...props} />)
    act(() => editorSpy.onPick(6))
    // The student types "# " at the start of the mirrored code before the tutor sends it.
    const typed = { ...props.student, currentCode: '# print("hello")' }
    rerender(<StudentModal {...props} student={typed} />)
    expect(editorSpy.highlights.filter((h) => h.pending)).toEqual([
      expect.objectContaining({ from: 8, to: 8 }),
    ])
    fireEvent.click(screen.getByRole('button', { name: /More/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Something is missing/ }))
    expect(onAddHighlight).toHaveBeenCalledWith(
      'student-1',
      expect.objectContaining({ from: 8, to: 8, kind: 'pin' })
    )
  })

  it.each([
    ['pin', (at) => editorSpy.onPick(at), 0],
    ['drag highlight', (at) => editorSpy.onSelectionChange({ from: at, to: at + 5 }), 5],
  ])('keeps an unsent %s on its code over several small updates', async (_, mark, width) => {
    const { act } = await import('@testing-library/react')
    const code = (...lines) => ['x = 1', ...lines].join('\n')
    const [a, b, c] = ['print("a")', 'print("b")', 'print("c")']
    const steps = [
      code(a, b, c),
      code('if x:', a, b, c),
      code('if x:', `    ${a}`, b, c),
      code('if x:', `    ${a}`, `    ${b}`, c),
      code('if x:', `    ${a}`, `    ${b}`, `    ${c}`),
    ]
    const props = mkProps({ isLive: true, onAddHighlight: vi.fn() }, { currentCode: steps[0] })
    const { rerender } = render(<StudentModal {...props} />)
    act(() => mark(steps[0].indexOf(b)))
    for (const currentCode of steps.slice(1)) {
      rerender(<StudentModal {...props} student={{ ...props.student, currentCode }} />)
    }
    fireEvent.change(screen.getByLabelText('Your own words'), { target: { value: 'Here' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    const from = steps.at(-1).indexOf(b)
    expect(props.onAddHighlight).toHaveBeenCalledWith(
      'student-1',
      expect.objectContaining({ from, to: from + width })
    )
  })

  it('keeps the bar two fixed 30px rows', () => {
    render(<StudentModal {...mkProps({ isLive: true })} />)
    const rows = [...screen.getByTestId('highlight-composer').children]
    expect(rows.map((row) => row.style.height)).toEqual(['30px', '30px'])
  })

  it('hides the loop and colon messages on an HTML task', async () => {
    const lesson = {
      type: 'html',
      tasks: [
        { id: 1, title: 'HTML', starterFiles: [{ name: 'index.html', content: '<p>Hi</p>' }] },
      ],
    }
    render(<StudentModal {...mkProps({ isLive: true, lesson })} />)
    fireEvent.click(screen.getByRole('button', { name: /Where it goes/ }))
    expect(screen.getByRole('menuitem', { name: /Add it here/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Not inside the loop/ })).not.toBeInTheDocument()
  })

  it('shows the loop and colon messages on a Python task', () => {
    render(<StudentModal {...mkProps({ isLive: true })} />)
    fireEvent.click(screen.getByRole('button', { name: /Where it goes/ }))
    expect(screen.getByRole('menuitem', { name: /Not inside the loop/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Symbols/ }))
    expect(screen.getByRole('menuitem', { name: /Just add a colon/ })).toBeInTheDocument()
  })

  it('forgets a selected range when the task changes before it is sent', async () => {
    const { act } = await import('@testing-library/react')
    const twoTasks = { ...PYTHON_LESSON, tasks: [...PYTHON_LESSON.tasks, { id: 2, title: 'T2' }] }
    const props = mkProps({ isLive: true, lesson: twoTasks, onAddHighlight: vi.fn() })
    const { rerender } = render(<StudentModal {...props} />)
    act(() => editorSpy.onSelectionChange({ from: 0, to: 5 }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled()
    rerender(<StudentModal {...props} session={{ ...ACTIVE_SESSION, currentTaskId: 2 }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    expect(props.onAddHighlight).not.toHaveBeenCalled()
  })

  it('renders the presence badge', () => {
    render(<StudentModal {...mkProps()} />)
    expect(screen.getByText('Online')).toBeInTheDocument()
  })

  it('renders the check badge when checkPassed is true', () => {
    render(<StudentModal {...mkProps({}, { checkPassed: true })} />)
    expect(screen.getByText('✅ Check passed')).toBeInTheDocument()
  })

  it('does not render the check badge when checkPassed is false', () => {
    render(<StudentModal {...mkProps()} />)
    expect(screen.queryByText('✅ Check passed')).not.toBeInTheDocument()
  })

  describe('watching a student mid-input()', () => {
    it('mirrors the pending prompt and typed-so-far value as read-only', () => {
      render(
        <StudentModal {...mkProps({}, { currentInputPrompt: 'Name?', currentInput: 'Jam' })} />
      )

      const mirrored = screen.getByTestId('output-panel-input-prompt')
      expect(mirrored).toHaveTextContent('Jam')
      expect(mirrored).toHaveAttribute('data-readonly', 'true')
    })

    it('shows nothing extra when the student has no pending input() prompt', () => {
      render(<StudentModal {...mkProps()} />)
      expect(screen.queryByTestId('output-panel-input-prompt')).not.toBeInTheDocument()
    })
  })

  describe('live badge', () => {
    // Watching one student is the normal state of the modal (the Online dot says it), so it
    // has no chip of its own; only a broadcast does.
    it('shows no LIVE chip just for watching (isLive alone)', () => {
      render(<StudentModal {...mkProps({ isLive: true })} />)
      expect(screen.queryByText(/LIVE/)).not.toBeInTheDocument()
    })

    it('shows LIVE FOR ALL when both isLive and isLiveForAll are true', () => {
      render(<StudentModal {...mkProps({ isLive: true, isLiveForAll: true })} />)
      expect(screen.getByText(/LIVE FOR ALL/)).toBeInTheDocument()
    })

    it('does not show the LIVE badge when isLive is false', () => {
      render(<StudentModal {...mkProps()} />)
      expect(screen.queryByText(/LIVE/)).not.toBeInTheDocument()
    })
  })

  describe('closing the modal', () => {
    it('calls onClose when the close button is clicked', async () => {
      const user = userEvent.setup()
      const props = mkProps()
      render(<StudentModal {...props} />)
      await user.click(screen.getByRole('button', { name: /close/i }))
      expect(props.onClose).toHaveBeenCalledOnce()
    })

    it('calls onClose when the Escape key is pressed', async () => {
      const user = userEvent.setup()
      const props = mkProps()
      render(<StudentModal {...props} />)
      await user.keyboard('{Escape}')
      expect(props.onClose).toHaveBeenCalledOnce()
    })

    it('does not close when the overlay backdrop is clicked; the Close button does', () => {
      const props = mkProps()
      render(<StudentModal {...props} />)
      fireEvent.click(screen.getByRole('dialog'))
      expect(props.onClose).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(props.onClose).toHaveBeenCalledOnce()
    })

    it('Done sends the blocks moved a moment before, still waiting to be saved', async () => {
      const user = userEvent.setup()
      const onCommitTeacherEdit = vi.fn()
      const props = mkProps({
        lesson: SCRATCH_LESSON,
        onRequestTeacherEdit: vi.fn(),
        onCommitTeacherEdit,
      })
      const { rerender } = render(<StudentModal {...props} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: /Edit Blocks/i }))
      rerender(
        <StudentModal
          {...props}
          student={{ ...props.student, teacherEditRequestedAt: 1, teacherEditAcceptedAt: 2 }}
        />
      )
      scratchEdit.onStateChange({ sprite1: { blocks: ['old'] } })
      scratchEdit.pending = { sprite1: { blocks: ['latest'] } }
      fireEvent.click(screen.getByRole('button', { name: 'Done Editing' }))
      expect(onCommitTeacherEdit).toHaveBeenCalledWith('student-1', {
        code: JSON.stringify({ sprite1: { blocks: ['latest'] } }),
      })
    })

    describe('while actively editing student work', () => {
      async function renderEditing() {
        const user = userEvent.setup()
        const onRequestTeacherEdit = vi.fn()
        const onCommitTeacherEdit = vi.fn()
        const onCancelTeacherEdit = vi.fn()
        const props = mkProps({ onRequestTeacherEdit, onCommitTeacherEdit, onCancelTeacherEdit })
        const { rerender } = render(<StudentModal {...props} />)

        await user.click(screen.getByRole('button', { name: /^Tools/ }))
        await user.click(screen.getByRole('button', { name: /Edit Code/i }))

        // Student accepts the edit request, moving teacherEditState to 'editing'.
        rerender(
          <StudentModal
            {...props}
            student={{
              ...props.student,
              teacherEditRequestedAt: 1,
              teacherEditAcceptedAt: 2,
            }}
          />
        )

        return { props, onCommitTeacherEdit, onCancelTeacherEdit }
      }

      it('auto-saves the edit (commits, does not cancel) when the Close button is clicked', async () => {
        const { props, onCommitTeacherEdit, onCancelTeacherEdit } = await renderEditing()

        fireEvent.click(screen.getByRole('button', { name: 'Close' }))

        expect(onCommitTeacherEdit).toHaveBeenCalledWith('student-1', {
          code: BASE_STUDENT.currentCode,
        })
        expect(onCancelTeacherEdit).not.toHaveBeenCalled()
        expect(props.onClose).toHaveBeenCalledOnce()
      })

      it('commits the latest typed code, not the code from when editing began, on Escape', async () => {
        const { props, onCommitTeacherEdit } = await renderEditing()

        const editors = screen.getAllByTestId('code-editor')
        const editor = editors.find((element) => !element.readOnly)
        fireEvent.change(editor, { target: { value: 'print("edited by teacher")' } })
        fireEvent.keyDown(window, { key: 'Escape' })

        expect(onCommitTeacherEdit).toHaveBeenCalledWith('student-1', {
          code: 'print("edited by teacher")',
        })
        expect(props.onClose).toHaveBeenCalledOnce()
      })

      it('auto-saves the edit (commits, does not cancel) when Escape is pressed', async () => {
        const user = userEvent.setup()
        const { props, onCommitTeacherEdit, onCancelTeacherEdit } = await renderEditing()

        await user.keyboard('{Escape}')

        expect(onCommitTeacherEdit).toHaveBeenCalledWith('student-1', {
          code: BASE_STUDENT.currentCode,
        })
        expect(onCancelTeacherEdit).not.toHaveBeenCalled()
        expect(props.onClose).toHaveBeenCalledOnce()
      })
    })

    it('cancels (does not commit) when closing while only a pending edit request', async () => {
      const user = userEvent.setup()
      const onRequestTeacherEdit = vi.fn()
      const onCommitTeacherEdit = vi.fn()
      const onCancelTeacherEdit = vi.fn()
      const props = mkProps({ onRequestTeacherEdit, onCommitTeacherEdit, onCancelTeacherEdit })
      render(<StudentModal {...props} />)

      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: /Edit Code/i }))

      fireEvent.click(screen.getByRole('button', { name: 'Close' }))

      expect(onCancelTeacherEdit).toHaveBeenCalledWith('student-1')
      expect(onCommitTeacherEdit).not.toHaveBeenCalled()
      expect(props.onClose).toHaveBeenCalledOnce()
    })
  })

  describe('navigation buttons', () => {
    it('disables the Prev button when hasPrev is false', () => {
      render(<StudentModal {...mkProps({ hasPrev: false })} />)
      expect(screen.getByTitle('Previous student')).toBeDisabled()
    })

    it('enables the Prev button when hasPrev is true', () => {
      render(<StudentModal {...mkProps({ hasPrev: true })} />)
      expect(screen.getByTitle('Previous student')).not.toBeDisabled()
    })

    it('calls onPrev when Prev button is clicked', async () => {
      const user = userEvent.setup()
      const props = mkProps({ hasPrev: true })
      render(<StudentModal {...props} />)
      await user.click(screen.getByTitle('Previous student'))
      expect(props.onPrev).toHaveBeenCalledOnce()
    })

    it('calls onNext when Next button is clicked', async () => {
      const user = userEvent.setup()
      const props = mkProps({ hasNext: true })
      render(<StudentModal {...props} />)
      await user.click(screen.getByTitle('Next student'))
      expect(props.onNext).toHaveBeenCalledOnce()
    })
  })

  describe('remote reset stage options', () => {
    const LESSON_WITH_STAGES = {
      type: 'python',
      tasks: [
        {
          id: 1,
          title: 'Task 1',
          completeCode: 'print("done")',
          codeStages: [{ label: 'Stage 1', code: 'x = 1' }],
        },
      ],
    }

    it('offers the stages in the Support menu when stages are available', async () => {
      const user = userEvent.setup()
      render(<StudentModal {...mkProps({ lesson: LESSON_WITH_STAGES })} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      expect(screen.getByText('Set stage')).toBeInTheDocument()
    })

    it('opens the stage dropdown and shows stage options when clicked', async () => {
      const user = userEvent.setup()
      render(<StudentModal {...mkProps({ lesson: LESSON_WITH_STAGES })} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      expect(screen.getByRole('button', { name: 'Starter' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Stage 1' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Complete' })).toBeInTheDocument()
    })

    it('requests student consent and shows waiting state when a stage is selected', async () => {
      const user = userEvent.setup()
      const onRequestTeacherStage = vi.fn()
      const props = mkProps({ lesson: LESSON_WITH_STAGES, onRequestTeacherStage })
      render(<StudentModal {...props} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: 'Starter' }))
      expect(onRequestTeacherStage).toHaveBeenCalledWith('student-1', 'starter')
      expect(screen.getByText(/Waiting for Jamie/i)).toBeInTheDocument()
      expect(props.onRemoteReset).not.toHaveBeenCalled()
    })

    it('applies stage change and calls onRemoteReset when student accepts', async () => {
      const user = userEvent.setup()
      const onRequestTeacherStage = vi.fn()
      const onClearTeacherStage = vi.fn()
      const props = mkProps({
        lesson: LESSON_WITH_STAGES,
        onRequestTeacherStage,
        onClearTeacherStage,
      })
      const { rerender } = render(<StudentModal {...props} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: 'Starter' }))
      rerender(
        <StudentModal
          {...props}
          student={{ ...props.student, teacherStageRequestedAt: 1, teacherStageAcceptedAt: 2 }}
        />
      )
      expect(props.onRemoteReset).toHaveBeenCalledWith('student-1', 'starter')
      expect(onClearTeacherStage).toHaveBeenCalledWith('student-1')
    })
  })

  describe('reveal solution', () => {
    const LESSON_WITH_COMPLETE_STAGE = {
      type: 'python',
      tasks: [
        {
          id: 1,
          title: 'Task 1',
          codeStages: [
            { role: 'support', label: 'Hint', code: 'x = 1' },
            { role: 'complete', label: 'Complete', code: 'print("done")' },
          ],
        },
      ],
    }

    it('records the support reveal and pushes the remote reset when solution is revealed', async () => {
      const user = userEvent.setup()
      const props = mkProps({
        lesson: LESSON_WITH_COMPLETE_STAGE,
        onRevealSupportStage: vi.fn(),
      })
      render(<StudentModal {...props} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: /^Reveal solution$/i }))

      expect(props.onRevealSupportStage).toHaveBeenCalledWith('student-1', 1, 1, {
        source: 'teacher',
        stageLabel: 'Complete',
      })
      expect(props.onRemoteReset).toHaveBeenCalledWith('student-1', 'reveal_stage_1')
    })

    it('sets and shows the "every task" reference for this student', async () => {
      const user = userEvent.setup()
      const props = mkProps({ lesson: LESSON_WITH_COMPLETE_STAGE, onSetAutoReveal: vi.fn() })
      const { rerender } = render(<StudentModal {...props} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      expect(screen.getByText('Show on every task')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'First hint' }))
      expect(props.onSetAutoReveal).toHaveBeenCalledWith('student-1', 'first')

      rerender(<StudentModal {...props} student={{ ...props.student, autoRevealStage: 'first' }} />)
      expect(screen.getByText(/Every task: First hint/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: 'Off' }))
      expect(props.onSetAutoReveal).toHaveBeenLastCalledWith('student-1', null)
    })
  })

  describe('video call link', () => {
    it('does not show the Send Video Call Link item when onSendVideoCallLink is not provided', async () => {
      const user = userEvent.setup()
      // onSendMessage keeps the More dropdown itself present so we can assert the
      // video-call item specifically is absent (with no handlers at all, More itself doesn't render).
      render(<StudentModal {...mkProps({ onSendMessage: vi.fn() })} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      expect(screen.queryByRole('button', { name: /Send Video Call Link/ })).not.toBeInTheDocument()
    })

    it('calls onSendVideoCallLink with the student anonymousId when clicked', async () => {
      const user = userEvent.setup()
      const onSendVideoCallLink = vi.fn()
      render(<StudentModal {...mkProps({ onSendVideoCallLink })} />)
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: /Send Video Call Link/ }))
      expect(onSendVideoCallLink).toHaveBeenCalledWith('student-1')
    })

    it('offers the send for a named student still in the waiting room', async () => {
      const user = userEvent.setup()
      const onSendVideoCallLink = vi.fn()
      render(
        <StudentModal
          {...mkProps({
            onSendVideoCallLink,
            session: { ...ACTIVE_SESSION, state: 'waiting', videoCallLink: 'https://zoom.us/j/1' },
          })}
        />
      )
      await user.click(screen.getByRole('button', { name: /^Tools/ }))
      await user.click(screen.getByRole('button', { name: /Send Video Call Link/ }))
      expect(onSendVideoCallLink).toHaveBeenCalledWith('student-1')
    })
  })

  describe('Scratch lessons', () => {
    it('renders the Scratch workspace when opening the modal', () => {
      render(
        <StudentModal
          {...mkProps(
            {
              lesson: SCRATCH_LESSON,
              session: ACTIVE_SESSION,
            },
            {
              currentCode: JSON.stringify({ sprite1: { blocks: [] } }),
              currentOutput: JSON.stringify({ x: 0, y: 0 }),
            }
          )}
        />
      )

      expect(screen.getByTestId('scratch-workspace')).toBeInTheDocument()
    })

    it.each([
      [{ currentCode: '', online: true }, 'Waiting for their blocks…'],
      [{ currentCode: '', online: false }, 'Student offline'],
      [{ currentCode: JSON.stringify({ sprite1: { blocks: [] } }), online: true }, ''],
    ])('says what the blocks mirror is waiting for: %#', (student, note) => {
      render(<StudentModal {...mkProps({ lesson: SCRATCH_LESSON }, student)} />)
      expect(screen.getByTestId('scratch-workspace').textContent).toBe(note)
    })

    // `student` is a live RTDB-fed object that updates on every throttled cursor/
    // block-drag tick while being watched — far more often than currentCode itself
    // changes. ScratchWorkspace's "load external state" effect is keyed on object
    // identity, so a fresh parse every render would reload the mirrored Blockly
    // workspace on every tick, stomping the live block-drag mirror's moveTo().
    it('keeps the same externalState reference across renders while currentCode is unchanged, and only recomputes when it changes', () => {
      scratchExternalStateSpy.mockClear()
      const props = mkProps(
        { lesson: SCRATCH_LESSON, session: ACTIVE_SESSION },
        {
          currentCode: JSON.stringify({ sprite1: { blocks: [] } }),
          currentCursor: { target: 'stage', x: 1, y: 2, at: 100 },
        }
      )
      const { rerender } = render(<StudentModal {...props} />)
      const first = scratchExternalStateSpy.mock.calls.at(-1)[0]

      // Unrelated update (a live cursor tick) with the same currentCode.
      rerender(
        <StudentModal
          {...mkProps(
            { lesson: SCRATCH_LESSON, session: ACTIVE_SESSION },
            {
              currentCode: JSON.stringify({ sprite1: { blocks: [] } }),
              currentCursor: { target: 'stage', x: 5, y: 9, at: 200 },
            }
          )}
        />
      )
      const second = scratchExternalStateSpy.mock.calls.at(-1)[0]
      expect(second).toBe(first)

      // A genuine code update.
      rerender(
        <StudentModal
          {...mkProps(
            { lesson: SCRATCH_LESSON, session: ACTIVE_SESSION },
            {
              currentCode: JSON.stringify({
                sprite1: { blocks: [{ type: 'event_whenflagclicked' }] },
              }),
              currentCursor: { target: 'stage', x: 5, y: 9, at: 200 },
            }
          )}
        />
      )
      const third = scratchExternalStateSpy.mock.calls.at(-1)[0]
      expect(third).not.toBe(first)
    })
  })
})

describe('StudentModal — teacher pane highlight/force', () => {
  it('does not render the Focus section when onPushTeacherPaneCommand is not provided', async () => {
    const user = userEvent.setup()
    render(<StudentModal {...mkProps({ onDecideBadge: vi.fn() })} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.queryByRole('region', { name: 'Focus' })).not.toBeInTheDocument()
  })

  it('offers only Instructions for a Python lesson, and pushes a highlight command for that student', async () => {
    const user = userEvent.setup()
    const onPushTeacherPaneCommand = vi.fn()
    render(<StudentModal {...mkProps({ onPushTeacherPaneCommand })} />)

    // Focus is a section of the More menu now, not its own header button.
    expect(screen.queryByRole('button', { name: /^Focus/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('region', { name: 'Focus' })).toBeInTheDocument()
    expect(screen.getByText('Instructions')).toBeInTheDocument()
    expect(screen.queryByText('Breadboard')).not.toBeInTheDocument()
    expect(screen.queryByText('Blocks')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Highlight/ }))
    expect(onPushTeacherPaneCommand).toHaveBeenCalledWith('student-1', {
      mode: 'highlight',
      panes: ['instructions'],
    })
  })

  it('pushes a force command with the checked panes for a Scratch lesson', async () => {
    const user = userEvent.setup()
    const onPushTeacherPaneCommand = vi.fn()
    render(
      <StudentModal
        {...mkProps(
          {
            lesson: SCRATCH_LESSON,
            onPushTeacherPaneCommand,
          },
          {
            currentCode: JSON.stringify({ sprite1: { blocks: [] } }),
          }
        )}
      />
    )

    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    await user.click(screen.getByText('Blocks'))
    await user.click(screen.getByRole('button', { name: /Switch to this/ }))

    expect(onPushTeacherPaneCommand).toHaveBeenCalledWith('student-1', {
      mode: 'force',
      panes: expect.arrayContaining(['instructions', 'blocks']),
    })
  })

  it('does not render the Focus control on an Information task', () => {
    const infoLesson = {
      type: 'python',
      tasks: [{ id: 1, title: 'Info', taskType: 'information' }],
    }
    render(<StudentModal {...mkProps({ lesson: infoLesson, onPushTeacherPaneCommand: vi.fn() })} />)
    expect(screen.queryByRole('region', { name: 'Focus' })).not.toBeInTheDocument()
    const more = screen.queryByRole('button', { name: /^Tools/ })
    if (more) fireEvent.click(more)
    expect(screen.queryByRole('region', { name: 'Focus' })).not.toBeInTheDocument()
  })
})

describe('pending workspace share', () => {
  const SNAPSHOT = {
    lessonType: 'python',
    taskId: 1,
    code: 'print("frozen")',
    files: {},
    output: '',
    runStatus: null,
  }

  function shareProps(studentOverrides = {}) {
    return mkProps(
      {
        onReadPendingShare: vi.fn(() => Promise.resolve(SNAPSHOT)),
        onApproveShare: vi.fn(() => Promise.resolve()),
        onDeclineShare: vi.fn(() => Promise.resolve()),
      },
      { shareRequestedAt: 1700000000000, shareRequestOrigin: 'student', ...studentOverrides }
    )
  }

  // Showing the frozen snapshot beside the live workspace invited approving one
  // while reading the other. Only the snapshot is what the class receives.
  it('replaces the live workspace with the frozen request', async () => {
    render(<StudentModal {...shareProps()} />)

    expect(await screen.findByText(/wants to share with the class/i)).toBeInTheDocument()
    expect(screen.getByText(/not their live work/i)).toBeInTheDocument()
    // The live body renders this student's own run output; the preview does not
    // (the snapshot has none), so it marks whether the live workspace is shown.
    expect(screen.queryByTestId('output-panel')).not.toBeInTheDocument()
    expect(screen.queryByText('hello')).not.toBeInTheDocument()
  })

  it('restores the live workspace once there is no pending request', () => {
    render(<StudentModal {...shareProps({ shareRequestedAt: null })} />)

    expect(screen.queryByText(/wants to share with the class/i)).not.toBeInTheDocument()
    expect(screen.getByTestId('output-panel')).toBeInTheDocument()
    expect(screen.getByTestId('code-editor')).toBeInTheDocument()
  })

  it('shows the live workspace when sharing is not wired up at all', () => {
    render(<StudentModal {...mkProps()} />)
    expect(screen.getByTestId('output-panel')).toBeInTheDocument()
  })

  it('takes over while waiting for a teacher-requested snapshot', () => {
    render(
      <StudentModal
        {...shareProps({ shareRequestedAt: null, shareSnapshotRequestedAt: 1700000000001 })}
      />
    )
    expect(screen.getByText(/preparing a share/i)).toBeInTheDocument()
    expect(screen.queryByTestId('output-panel')).not.toBeInTheDocument()
  })
})

describe('StudentModal item progress', () => {
  it('shows the slots-filled count in the header for a code arrange task', () => {
    render(
      <StudentModal
        {...mkProps({ lesson: CODE_ARRANGE_LESSON }, { currentCodeArrangeSlots: { L1: 'L2' } })}
      />
    )
    expect(screen.getByTestId('item-progress')).toHaveTextContent('1/2 slots filled')
  })
  it('lets the teacher edit a typed fill-in-the-gaps answer and pushes it to the student', async () => {
    const onTeacherAnswerEdit = vi.fn()
    const lesson = {
      type: 'python',
      tasks: [
        {
          id: 1,
          title: 'Blanks',
          taskType: 'quiz',
          quizType: 'fill_blank',
          mode: 'type',
          text: 'Use ___ to show text',
          blanks: [{ id: 'b1', answer: 'print' }],
        },
      ],
    }
    render(<StudentModal {...mkProps({ lesson, onTeacherAnswerEdit })} />)
    expect(screen.getByTestId('quiz-task')).toHaveAttribute('data-disabled', 'true')
    expect(screen.queryByRole('button', { name: 'mock-edit' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: '✏️ Edit answers' }))
    expect(screen.getByTestId('quiz-task')).toHaveAttribute('data-disabled', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'mock-edit' }))

    expect(onTeacherAnswerEdit).toHaveBeenLastCalledWith('student-1', {
      answer: '{"b1":"pri"}',
      passed: null,
    })
    // The teacher's own edit shows straight away, before any Firebase echo.
    expect(screen.getByTestId('quiz-selected')).toHaveTextContent('{"b1":"pri"}')

    fireEvent.click(screen.getByRole('button', { name: 'Done editing' }))
    expect(screen.getByTestId('quiz-task')).toHaveAttribute('data-disabled', 'true')
  })

  it('does not offer answer editing for ordinary code tasks', () => {
    render(<StudentModal {...mkProps({ onTeacherAnswerEdit: vi.fn() })} />)
    expect(screen.queryByRole('button', { name: '✏️ Edit answers' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Done editing' })).not.toBeInTheDocument()
  })
  it('sends a remote Run for an online student and confirms it was sent', () => {
    const onRemoteRun = vi.fn()
    render(<StudentModal {...mkProps({ onRemoteRun })} />)
    expect(screen.queryByRole('button', { name: '▶ Run on student' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: '▶ Run on student' }))
    expect(onRemoteRun).toHaveBeenCalledWith('student-1')
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: 'Run sent ✓' })).toBeInTheDocument()
  })

  it('disables remote Run for an offline student and hides it for quizzes', () => {
    const onRemoteRun = vi.fn()
    const { unmount } = render(<StudentModal {...mkProps({ onRemoteRun }, { online: false })} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: '▶ Run on student' })).toBeDisabled()
    unmount()

    const quizLesson = {
      type: 'python',
      tasks: [{ id: 1, title: 'Q', taskType: 'quiz', quizType: 'multiple_choice' }],
    }
    render(<StudentModal {...mkProps({ onRemoteRun, lesson: quizLesson })} />)
    expect(screen.queryByRole('button', { name: '▶ Run on student' })).not.toBeInTheDocument()
  })
})

describe('StudentModal line hints', () => {
  const HINTED_LESSON = {
    type: 'python',
    tasks: [
      {
        id: 1,
        title: 'Hinted task',
        lineHintSets: [
          {
            source: 'starter',
            stageIndex: null,
            file: null,
            hints: [
              { line: 1, text: 'Change the name', target: "name = 'Sam'" },
              { line: 2, text: 'Print it', target: 'print(name)' },
            ],
          },
        ],
      },
    ],
  }

  it('shows how many of the task hints are still on the student code', () => {
    render(
      <StudentModal
        {...mkProps({ lesson: HINTED_LESSON }, { currentCode: "name = 'Ali'\nprint(name)\n" })}
      />
    )
    expect(screen.getByTestId('modal-line-hint-count')).toHaveTextContent(
      '💡 1 line hint left in their code'
    )
  })

  it('shows no hint count for a task without hint markers', () => {
    render(<StudentModal {...mkProps()} />)
    expect(screen.queryByTestId('modal-line-hint-count')).not.toBeInTheDocument()
  })
})

describe('StudentModal live badges', () => {
  it('shows the teacher-only badge count in the header', () => {
    render(
      <StudentModal
        {...mkProps({
          session: {
            ...ACTIVE_SESSION,
            badges: {
              'student-1': {
                bug_hunter: { status: 'awarded' },
                code_fixer: { status: 'revoked' },
                persistence: { status: 'awarded' },
              },
            },
          },
        })}
      />
    )
    expect(screen.getByTestId('modal-badge-count')).toHaveTextContent('🏅 2')
  })

  it('opens the badge picker from the header Award badge button and awards manually', async () => {
    const user = userEvent.setup()
    const onDecideBadge = vi.fn(async () => ({ committed: true }))
    const onClose = vi.fn()
    render(<StudentModal {...mkProps({ onDecideBadge, onRevokeBadge: vi.fn(), onClose })} />)
    // Nothing suggested: the button opens the normal picker.
    await user.click(screen.getByTestId('one-tap-award'))
    expect(screen.getByRole('dialog', { name: /Award badge · Jamie/ })).toBeInTheDocument()
    await user.click(screen.getByTestId('badge-option-problem_solver'))
    expect(onDecideBadge).not.toHaveBeenCalled()
    await user.click(screen.getByTestId('badge-award-confirm'))
    expect(onDecideBadge).toHaveBeenCalledWith(
      'student-1',
      'problem_solver',
      expect.objectContaining({ source: 'manual', taskId: 1 }),
      { replaceStatuses: ['dismissed', 'revoked'] }
    )
    // Escape closes the picker, not the student modal.
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: /Award badge/ })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('StudentModal header', () => {
  const STAGED = {
    type: 'python',
    tasks: [
      {
        id: 1,
        title: 'Task 1',
        codeStages: [
          { role: 'support', label: 'Hint', code: 'x = 1' },
          { role: 'complete', label: 'Complete', code: 'print("done")' },
        ],
      },
    ],
  }

  it('is one line: name and presence, with tutor-only chips in the strip below', () => {
    render(
      <StudentModal
        {...mkProps(
          {
            isLive: true,
            session: {
              ...ACTIVE_SESSION,
              badges: { 'student-1': { bug_hunter: { status: 'awarded' } } },
            },
          },
          { windowFocused: false }
        )}
      />
    )
    const status = screen.getByTestId('student-modal-status')
    expect(status.style.flexWrap).toBe('nowrap')
    expect(status.parentElement.style.flexWrap).toBe('nowrap')
    expect(status.textContent).toMatch(/^Jamie/)
    // The teacher-only badge count is in the "Only you see" strip, not the header.
    expect(status).not.toHaveTextContent('🏅 1')
    expect(screen.getByTestId('student-modal-strip')).toHaveTextContent('🏅 1')
    // Student switching stays visible.
    expect(screen.getByTitle('Previous student')).toBeInTheDocument()
    expect(screen.getByTitle('Next student')).toBeInTheDocument()
  })

  it('merges Reveal and Set Stage into one Support menu with labelled sections', async () => {
    const user = userEvent.setup()
    render(
      <StudentModal
        {...mkProps({ lesson: STAGED, onRevealSupportStage: vi.fn(), onSetAutoReveal: vi.fn() })}
      />
    )
    expect(screen.queryByRole('button', { name: /^Reveal/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Set Stage/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByText('Reveal')).toBeInTheDocument()
    expect(screen.getByText('Set stage')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reveal: Hint/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Starter' })).toBeInTheDocument()
  })

  it('has Nudge, Award badge and Live ▾ (Go Live for All) in the header, and Focus in Tools', async () => {
    const user = userEvent.setup()
    const onNudge = vi.fn()
    const onGoLiveForAll = vi.fn()
    render(
      <StudentModal
        {...mkProps({
          onNudge,
          onGoLiveForAll,
          onDecideBadge: vi.fn(),
          onPushTeacherPaneCommand: vi.fn(),
        })}
      />
    )
    expect(screen.getByRole('button', { name: 'Nudge Jamie' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Go Live for All/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('one-tap-award')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.queryByRole('button', { name: '🏅 Award badge' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Focus' })).toBeInTheDocument()
    // One home each (Deep Review U7): Tools repeats neither Nudge nor Take over every screen.
    expect(screen.queryByRole('button', { name: '🔔 Nudge' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Go Live for All/ })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Nudge Jamie' }))
    expect(onNudge).toHaveBeenCalledWith('student-1')
    expect(screen.getByText('✓ Nudged')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Live/ }))
    await user.click(
      screen.getByRole('button', { name: '📡 Take over every screen (Go Live for All)' })
    )
    expect(onGoLiveForAll).toHaveBeenCalled()
  })

  it('groups More under headings and says what each way of showing the class does', async () => {
    const user = userEvent.setup()
    render(
      <StudentModal
        {...mkProps({
          onNudge: vi.fn(),
          onGoLiveForAll: vi.fn(),
          onDecideBadge: vi.fn(),
          onRequestShareSnapshot: vi.fn(),
          onSendMessage: vi.fn(),
        })}
      />
    )
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    // Nudge and Take over every screen have their one home in the header (Deep Review U7).
    expect(screen.queryByText('Encourage')).not.toBeInTheDocument()
    expect(screen.getByText('Show the class')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '📡 Take over every screen (Go Live for All)' })
    ).not.toBeInTheDocument()
    // Show to class and Help are one tap in the header, not in More.
    expect(
      screen.queryByRole('button', { name: '📺 Show to class: they keep coding' })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '📤 Share a copy with the class' })
    ).toBeInTheDocument()
  })

  it('sends a 👍 from the header and confirms it', async () => {
    const user = userEvent.setup()
    const onThumbsUp = vi.fn()
    render(<StudentModal {...mkProps({ onThumbsUp })} />)
    await user.click(screen.getByRole('button', { name: 'Send Jamie a thumbs up' }))
    expect(onThumbsUp).toHaveBeenCalledWith('student-1')
    const button = screen.getByRole('button', { name: 'Send Jamie a thumbs up' })
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('✓ Sent')
  })

  it('closes an open menu on Escape without closing the modal', async () => {
    const user = userEvent.setup()
    const props = mkProps({ onRequestFullscreen: vi.fn() })
    render(<StudentModal {...props} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: '⛶ Ask to go fullscreen' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: '⛶ Ask to go fullscreen' })).not.toBeInTheDocument()
    expect(props.onClose).not.toHaveBeenCalled()
  })
})

// Every student card opens the modal, information tasks included, so each information type has to
// render a sensible body (and nothing crash).
describe('information tasks', () => {
  function infoLesson(task) {
    return {
      type: 'python',
      title: 'Loops Lesson',
      level: 'Level 2',
      tasks: [{ id: 1, taskType: 'information', title: 'Info', ...task }],
    }
  }

  it('renders a standard information task as its explainer', () => {
    render(<StudentModal {...mkProps({ lesson: infoLesson({ explainer: 'Read this first.' }) })} />)
    expect(screen.getByTestId('explainer-panel')).toHaveTextContent('Read this first.')
    expect(screen.queryByTestId('code-editor')).not.toBeInTheDocument()
  })

  it('renders a standard information task with no explainer without crashing', () => {
    render(<StudentModal {...mkProps({ lesson: infoLesson({}) })} />)
    expect(screen.getByTestId('explainer-panel')).toBeInTheDocument()
  })

  it('renders an introduction task as the lesson title and meta', () => {
    render(
      <StudentModal {...mkProps({ lesson: infoLesson({ informationType: 'introduction' }) })} />
    )
    expect(screen.getByRole('heading', { name: 'Loops Lesson' })).toBeInTheDocument()
    expect(screen.getByText('Level 2')).toBeInTheDocument()
    expect(screen.queryByTestId('code-editor')).not.toBeInTheDocument()
  })

  it('renders a recap task without crashing', () => {
    render(
      <StudentModal
        {...mkProps({
          lesson: infoLesson({ informationType: 'recap', leftContent: 'We learned loops' }),
        })}
      />
    )
    expect(screen.getByText('We learned loops')).toBeInTheDocument()
  })

  it('renders a Badge Summary task as the class wall the student sees', () => {
    render(
      <StudentModal
        {...mkProps({
          lesson: infoLesson({ informationType: 'badges', title: 'Our coding moments' }),
          session: { ...ACTIVE_SESSION, badges: {}, students: {} },
        })}
      />
    )
    expect(screen.getByRole('region', { name: 'Our coding moments' })).toBeInTheDocument()
    expect(
      screen.getByText("Coding moments will appear here as they're celebrated.")
    ).toBeInTheDocument()
    expect(screen.queryByTestId('code-editor')).not.toBeInTheDocument()
  })
})

describe('teacher live code reference (Support menu)', () => {
  const PRESENTING = {
    ...ACTIVE_SESSION,
    teacherLiveReference: { active: true, taskId: 1, code: 'print("live")' },
  }

  function liveProps(overrides = {}, studentOverrides = {}) {
    return mkProps(
      {
        session: PRESENTING,
        onRevealSupportStage: vi.fn(),
        onSetTeacherLiveReference: vi.fn(),
        ...overrides,
      },
      studentOverrides
    )
  }

  it('offers a one-off "Reveal live code" that logs a teacher reveal for this task only', async () => {
    const user = userEvent.setup()
    const props = liveProps()
    render(<StudentModal {...props} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    await user.click(screen.getByRole('button', { name: 'Reveal live code' }))
    expect(props.onRevealSupportStage).toHaveBeenCalledWith('student-1', 1, 'teacherLive', {
      source: 'teacher',
      stageLabel: "Teacher's live code",
    })
    // A one-off reveal is not a pin.
    expect(props.onSetTeacherLiveReference).not.toHaveBeenCalled()
  })

  it('shows "Opened: live code" once revealed on this task', async () => {
    const user = userEvent.setup()
    render(
      <StudentModal
        {...liveProps({
          session: {
            ...PRESENTING,
            supportRevealLog: { 'student-1': { 1: { teacherLive: { source: 'teacher' } } } },
          },
        })}
      />
    )
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: 'Opened: live code' })).toBeDisabled()
  })

  it('offers "Reveal live code" again on a task where it was not revealed', async () => {
    const user = userEvent.setup()
    render(
      <StudentModal
        {...liveProps({
          session: {
            ...PRESENTING,
            // Revealed on another task only.
            supportRevealLog: { 'student-1': { 7: { teacherLive: { source: 'teacher' } } } },
          },
        })}
      />
    )
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: 'Reveal live code' })).toBeEnabled()
  })

  it('pins with "📌 Keep showing live code"', async () => {
    const user = userEvent.setup()
    const props = liveProps()
    render(<StudentModal {...props} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    const pinBtn = screen.getByRole('button', { name: '📌 Keep showing live code' })
    expect(pinBtn).toHaveAttribute('aria-pressed', 'false')
    await user.click(pinBtn)
    expect(props.onSetTeacherLiveReference).toHaveBeenCalledWith('student-1', true)
    expect(props.onRevealSupportStage).not.toHaveBeenCalled()
  })

  it('shows the pinned state as "📌 Live code: kept on" and unpins from it', async () => {
    const user = userEvent.setup()
    const props = liveProps({}, { teacherLiveReferenceVisible: 1000 })
    render(<StudentModal {...props} />)
    // Header chip, so the pin is obvious without opening the menu.
    expect(screen.getByText('📌 Live code: kept on')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    const pinBtn = screen.getByRole('button', { name: '📌 Live code: kept on' })
    expect(pinBtn).toHaveAttribute('aria-pressed', 'true')
    await user.click(pinBtn)
    expect(props.onSetTeacherLiveReference).toHaveBeenCalledWith('student-1', false)
  })

  it('shows the class pin as kept on in the header', () => {
    render(
      <StudentModal
        {...liveProps({ session: { ...PRESENTING, teacherLiveReferenceVisibleToAll: 1000 } })}
      />
    )
    expect(screen.getByText('📌 Live code: kept on')).toBeInTheDocument()
  })

  it('reflects the class pin in the per-student toggle and hides it for this student only', async () => {
    // Regression: the toggle used to read only the per-student flag, so with a class pin it
    // showed "Keep showing" and toggling it could never turn the class-pinned panel off.
    const user = userEvent.setup()
    const props = liveProps({ session: { ...PRESENTING, teacherLiveReferenceVisibleToAll: 1000 } })
    render(<StudentModal {...props} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    const pinBtn = screen.getByRole('button', { name: '📌 Live code: kept on' })
    expect(pinBtn).toHaveAttribute('aria-pressed', 'true')
    await user.click(pinBtn)
    expect(props.onSetTeacherLiveReference).toHaveBeenCalledWith('student-1', false)
  })

  it('shows a class pin hidden for this student and offers to follow the class again', async () => {
    const user = userEvent.setup()
    const props = liveProps(
      // Not presenting this task: following the class pin again still works.
      {
        session: {
          ...ACTIVE_SESSION,
          teacherLiveReferenceVisibleToAll: 1000,
        },
      },
      { teacherLiveReferenceVisible: false }
    )
    render(<StudentModal {...props} />)
    expect(screen.getByText('📌 Live code: hidden for this student')).toBeInTheDocument()
    expect(screen.queryByText('📌 Live code: kept on')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    const btn = screen.getByRole('button', { name: '📌 Show class live code again' })
    expect(btn).toBeEnabled()
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    await user.click(btn)
    expect(props.onSetTeacherLiveReference).toHaveBeenCalledWith('student-1', null)
  })

  it('lets the tutor turn a class pin off for one student while not presenting', async () => {
    const user = userEvent.setup()
    const props = liveProps({
      session: { ...ACTIVE_SESSION, teacherLiveReferenceVisibleToAll: 1000 },
    })
    render(<StudentModal {...props} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    const pinBtn = screen.getByRole('button', { name: '📌 Live code: kept on' })
    expect(pinBtn).toBeEnabled()
    await user.click(pinBtn)
    expect(props.onSetTeacherLiveReference).toHaveBeenCalledWith('student-1', false)
  })

  it('disables both live-code actions until Presentation is on this task', async () => {
    const user = userEvent.setup()
    render(
      <StudentModal
        {...liveProps({
          session: {
            ...ACTIVE_SESSION,
            teacherLiveReference: { active: true, taskId: 2, code: 'x' },
          },
        })}
      />
    )
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: 'Reveal live code' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '📌 Keep showing live code' })).toBeDisabled()
  })
})

describe('StudentModal header: four common actions, the rest in More', () => {
  const SUGGESTION = {
    badgeId: 'bug_hunter',
    studentId: 'student-1',
    taskId: 1,
    reason: 'Fixed an error without help',
    at: 1000,
  }

  it('Send hint opens a box and sends the text with the current task id', async () => {
    const onSendHint = vi.fn()
    render(<StudentModal {...mkProps({ onSendHint, onOverrideCheck: vi.fn() })} />)
    fireEvent.click(screen.getByTestId('send-hint-button'))
    const box = screen.getByPlaceholderText(/Look at line 3/)
    fireEvent.change(box, { target: { value: '  Check the quotes  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send hint' }))
    expect(onSendHint).toHaveBeenCalledWith('student-1', 'Check the quotes', expect.anything())
    expect(screen.queryByPlaceholderText(/Look at line 3/)).not.toBeInTheDocument()
  })

  it('Send hint does not mark the task failed', () => {
    const onOverrideCheck = vi.fn()
    render(<StudentModal {...mkProps({ onSendHint: vi.fn(), onOverrideCheck })} />)
    fireEvent.click(screen.getByTestId('send-hint-button'))
    fireEvent.change(screen.getByPlaceholderText(/Look at line 3/), { target: { value: 'hi' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send hint' }))
    expect(onOverrideCheck).not.toHaveBeenCalled()
  })

  it('shows Award badge, Thumbs up, Show to class and Message, and one Tools menu', () => {
    render(
      <StudentModal
        {...mkProps({
          onDecideBadge: vi.fn(),
          onThumbsUp: vi.fn(),
          onGoLiveForAll: vi.fn(),
          onSendMessage: vi.fn(),
          onRemoteRun: vi.fn(),
          onNudge: vi.fn(),
        })}
      />
    )
    expect(screen.getByTestId('one-tap-award')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send Jamie a thumbs up' })).toHaveTextContent(
      'Thumbs up'
    )
    expect(screen.getByRole('button', { name: /Show to class/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Message/ })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Tools/ })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /^Support/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Override/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '▶ Run on student' })).not.toBeInTheDocument()
  })

  it('awards the top suggestion in one tap and undoes it through revoke', async () => {
    const user = userEvent.setup()
    const onDecideBadge = vi.fn(async () => ({ committed: true }))
    const onRevokeBadge = vi.fn(async () => ({ committed: true }))
    render(
      <StudentModal
        {...mkProps({ onDecideBadge, onRevokeBadge, badgeSuggestions: [SUGGESTION] })}
      />
    )
    await user.click(screen.getByTestId('one-tap-award'))
    expect(onDecideBadge).toHaveBeenCalledWith(
      'student-1',
      'bug_hunter',
      expect.objectContaining({ status: 'awarded', source: 'rule', taskId: 1 })
    )
    expect(screen.queryByRole('dialog', { name: /Award badge/ })).not.toBeInTheDocument()
    expect(await screen.findByTestId('award-toast')).toHaveTextContent('awarded to Jamie')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onRevokeBadge).toHaveBeenCalledWith('student-1', 'bug_hunter')
  })

  it('lets the tutor change the Type this out text for one student or the class', async () => {
    const user = userEvent.setup()
    const onSetCopyCodeOverride = vi.fn()
    const lesson = { type: 'python', tasks: [{ id: 1, title: 'Task 1', copyCode: 'print(1)' }] }
    render(<StudentModal {...mkProps({ lesson, onSetCopyCodeOverride })} />)
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    await user.click(screen.getByTestId('edit-copy-code'))
    const box = within(screen.getByTestId('copy-code-edit-text')).getByTestId('code-editor')
    expect(box).toHaveValue('print(1)')
    await user.clear(box)
    await user.type(box, 'print(2)')
    await user.click(screen.getByTestId('copy-code-save-student'))
    expect(onSetCopyCodeOverride).toHaveBeenCalledWith('student-1', 1, 'print(2)')

    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    await user.click(screen.getByTestId('edit-copy-code'))
    await user.click(screen.getByTestId('copy-code-save-class'))
    expect(onSetCopyCodeOverride).toHaveBeenCalledWith('class', 1, 'print(1)')
    expect(onSetCopyCodeOverride).toHaveBeenCalledWith('student-1', 1, null)
  })

  it('shows what the checks said after the last scrub', () => {
    render(
      <StudentModal {...mkProps({}, { lastScrubPassed: false, lastScrubAt: 5, lastRunAt: 5 })} />
    )
    expect(screen.getByTestId('modal-scrub-result')).toHaveTextContent('Fails after scrub')
  })

  it('opens the picker from the header Award ▾ without awarding the suggested badge', async () => {
    const user = userEvent.setup()
    const onDecideBadge = vi.fn(async () => ({ committed: true }))
    render(<StudentModal {...mkProps({ onDecideBadge, badgeSuggestions: [SUGGESTION] })} />)
    // Its one home is the header ▾ beside the one-tap award (Deep Review U7), not Tools.
    await user.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.queryByText(/Award a different badge/)).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(screen.getByTestId('award-other-badge'))
    expect(onDecideBadge).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: /Award badge/ })).toBeInTheDocument()
  })
})

describe('StudentModal: screen health banner (R3)', () => {
  it("says why when the student's Python is stuck, and nothing when all is well", () => {
    const { unmount } = render(<StudentModal {...mkProps({}, { health: 'python_stuck' })} />)
    const banner = screen.getByTestId('student-health-banner')
    expect(banner).toHaveTextContent('Python stuck: ask them to tap Reload')
    // No promise the tutor cannot check (the reload keeps code on some screens only).
    expect(banner.textContent).not.toMatch(/safe/)
    unmount()
    render(<StudentModal {...mkProps({}, { health: 'ok' })} />)
    expect(screen.queryByTestId('student-health-banner')).toBeNull()
  })
})

describe('Edit while the live view is not back (editHeld)', () => {
  const editProps = (overrides = {}, student = {}) =>
    mkProps({ onRequestTeacherEdit: vi.fn(), onCancelTeacherEdit: vi.fn(), ...overrides }, student)

  it('cannot start an edit', () => {
    const props = editProps({ editHeld: true })
    render(<StudentModal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    const edit = screen.getByRole('button', { name: /Edit Code/i })
    expect(edit).toBeDisabled()
  })

  it('cancels a pending request, so an accept cannot start from stale code', () => {
    const props = editProps()
    const { rerender } = render(<StudentModal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: /Edit Code/i }))
    rerender(<StudentModal {...props} editHeld />)
    expect(props.onCancelTeacherEdit).toHaveBeenCalledWith('student-1')
    expect(screen.getByText('Connection lost: edit request cancelled')).toBeInTheDocument()
    rerender(
      <StudentModal
        {...props}
        editHeld
        student={{ ...props.student, teacherEditRequestedAt: 1, teacherEditAcceptedAt: 2 }}
      />
    )
    expect(screen.queryByText(/You are editing/)).not.toBeInTheDocument()
  })

  it('cancels the request of the student it was made to, not the one now shown', () => {
    const props = editProps()
    const { rerender } = render(<StudentModal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: /Edit Code/i }))
    rerender(
      <StudentModal {...props} editHeld student={{ ...props.student, anonymousId: 'student-2' }} />
    )
    expect(props.onCancelTeacherEdit.mock.calls).toEqual([['student-1']])
  })

  it('leaves answer editing, so a stale answer cannot be pushed', () => {
    const task = {
      id: 1,
      title: 'Blanks',
      taskType: 'quiz',
      quizType: 'fill_blank',
      mode: 'type',
      text: 'Use ___ to show text',
      blanks: [{ id: 'b1', answer: 'print' }],
    }
    const props = editProps({
      lesson: { type: 'python', tasks: [task] },
      onTeacherAnswerEdit: vi.fn(),
    })
    const { rerender } = render(<StudentModal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: '✏️ Edit answers' }))
    rerender(<StudentModal {...props} editHeld />)
    expect(screen.getByTestId('quiz-task')).toHaveAttribute('data-disabled', 'true')
    expect(screen.queryByRole('button', { name: 'mock-edit' })).not.toBeInTheDocument()
    rerender(<StudentModal {...props} />)
    expect(screen.queryByRole('button', { name: 'Done editing' })).not.toBeInTheDocument()
  })
})
