import React, { useEffect } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../modules/registry', () => ({
  getLessonModule: vi.fn(),
}))

vi.mock('../../../shared/useElementSize', () => ({
  useElementSize: vi.fn(),
}))

// A loaded topic list, so the task card's chip reads "Topic library" (not "Loading library...").
vi.mock('../../../shared/topicLibrary', async (importOriginal) => ({
  ...(await importOriginal()),
  useTopicLibrary: () => ({ topics: [], allTopics: [], loading: false, error: null }),
}))

import { getLessonModule } from '../../../modules/registry'
import { useElementSize } from '../../../shared/useElementSize'
import LessonTaskContent from '../LessonTaskContent'
import { HelpRequestContext } from '../peerHelp/helpRequestContext'

// The calm code screen (Python): the Fun moment is a child's first passing Run. The "What to
// change" box folds out of the way only then (never after a failed Run), and the hint beside
// the task stays in view the whole time, amber with the real hint once a Run fails.

const workspaceProps = vi.fn()
const workspaceMounts = vi.fn()
function WorkspaceStub(props) {
  workspaceProps(props)
  useEffect(() => {
    workspaceMounts()
  }, [])
  return <div>Workspace</div>
}
const PYTHON_MODULE = {
  type: 'python',
  StudentWorkspace: WorkspaceStub,
  getLayoutStyles: () => ({}),
}
const TURTLE_MODULE = {
  type: 'turtle',
  StudentWorkspace: WorkspaceStub,
  getLayoutStyles: () => ({}),
}

const task = {
  id: 36,
  title: '🪐 Design Your Planet',
  explainer: 'Add your planet: type the circle line.\n\n- 🖱 Then drag the size',
  check: { type: 'code_contains', value: 'circle(' },
  codeStages: [
    { label: 'Starter', role: 'starter', code: 'from stage import *\nbackground("black")' },
    {
      label: 'Complete',
      role: 'complete',
      show: 'change',
      code: 'from stage import *\nbackground("black")\ncircle(90, "orange", x=100, y=250)',
    },
  ],
}

const baseProps = {
  lesson: { type: 'python' },
  task,
  currentTaskId: 36,
  isSandbox: false,
  isViewingPrev: false,
  isForcedTeacherLive: false,
  isMobile: false,
  isQuizTask: false,
  isAutoEvaluatedQuiz: false,
  isInformationTask: false,
  isTeacherEditing: false,
  displayCode: 'from stage import *\nbackground("black")',
}

const csAt = (extra = {}) => ({
  inPersonalSandbox: false,
  completePreviewShown: true,
  checkPassed: false,
  runStatus: null,
  ...extra,
})

beforeEach(() => {
  getLessonModule.mockReturnValue(PYTHON_MODULE)
  useElementSize.mockReturnValue([{ current: null }, { width: 0, height: 0 }])
  workspaceProps.mockClear()
  workspaceMounts.mockClear()
  localStorage.clear()
})

const lastWorkspaceProps = () => workspaceProps.mock.calls.at(-1)[0]

describe('Calm code screen: the "What to change" box', () => {
  it('stays open after a failed Run and folds only after a passing one; a tap reopens it', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    const box = screen.getByRole('region', { name: 'What to change' })
    expect(within(box).getByLabelText(/added: circle\(90/)).toBeInTheDocument()

    // A failed Run: still open.
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ running: true })} />)
    rerender(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ runStatus: 'success', checkFailCount: 1 })}
        displayCheckAttempted
        displayCheckPassed={false}
      />
    )
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
    expect(lastWorkspaceProps().whatToChange.folded).toBe(false)

    // The passing Run: it folds to one line, and the Type this out box folds with it.
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ running: true })} />)
    rerender(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ runStatus: 'success', checkPassed: true })}
        displayCheckAttempted
        displayCheckPassed
      />
    )
    expect(screen.queryByLabelText(/added: circle\(90/)).not.toBeInTheDocument()
    expect(lastWorkspaceProps().whatToChange.folded).toBe(true)
    await user.click(screen.getByRole('button', { name: /Show what to change/ }))
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })

  it('is open on first view, even on a task passed before', () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ checkPassed: true, runStatus: 'success' })}
        displayCheckAttempted
        displayCheckPassed
      />
    )
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })

  it('is the only box: the Type this out copy gives way to the change view', () => {
    render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    expect(lastWorkspaceProps().whatToChange.hideCopyCode).toBe(true)
    expect(screen.getByRole('button', { name: 'Show all the code' })).toBeInTheDocument()
  })
})

describe('Calm code screen: the hint beside the task', () => {
  it('is in view before any Run as a gentle nudge, not a popup', () => {
    render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'nudge')
    expect(hint.textContent.trim()).not.toBe('')
    expect(document.querySelector('.check-feedback-popup')).toBeNull()
  })

  it('turns amber with the specific hint after a failed Run, and stays (no close, no timer)', () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ checkFailCount: 1 })}
        displayCheckAttempted
        displayCheckPassed={false}
        displayCheckSuggestion="Which command draws a circle?"
      />
    )
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'fail')
    expect(hint).toHaveTextContent('Which command draws a circle?')
    expect(within(hint).queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()
    expect(document.querySelector('.check-feedback-popup')).toBeNull()
  })

  it("offers 'Replace my code with this' in the hint where it applies", () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ checkFailCount: 1, handleShowCompleteCode: () => {} })}
        displayCheckAttempted
        displayCheckPassed={false}
        canOfferCompleteSolution
      />
    )
    expect(
      within(screen.getByTestId('task-hint')).getByRole('button', {
        name: 'Replace my code with this',
      })
    ).toBeInTheDocument()
  })

  it("'✋ Ask for help' calls the same handler as the top-bar ✋ Help, before and after a failed Run", async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    const { rerender } = render(
      <HelpRequestContext.Provider value={{ onAsk, requested: false }}>
        <LessonTaskContent {...baseProps} cs={csAt()} />
      </HelpRequestContext.Provider>
    )
    await user.click(screen.getByRole('button', { name: '✋ Ask for help' }))
    rerender(
      <HelpRequestContext.Provider value={{ onAsk, requested: false }}>
        <LessonTaskContent
          {...baseProps}
          cs={csAt({ checkFailCount: 1 })}
          displayCheckAttempted
          displayCheckPassed={false}
        />
      </HelpRequestContext.Provider>
    )
    await user.click(screen.getByRole('button', { name: '✋ Ask for help' }))
    expect(onAsk).toHaveBeenCalledTimes(2)
  })

  it('in solo (no tutor to ask) shows no help line, and keeps the hint', () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ checkFailCount: 1 })}
        displayCheckAttempted
        displayCheckPassed={false}
        displayCheckSuggestion="Which command draws a circle?"
      />
    )
    expect(screen.getByTestId('task-hint')).toHaveTextContent('Which command draws a circle?')
    expect(screen.queryByRole('button', { name: /help/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/Still stuck/i)).not.toBeInTheDocument()
  })

  it('is not shown on a broadcast the student is watching', () => {
    render(<LessonTaskContent {...baseProps} cs={csAt()} isForcedTeacherLive />)
    expect(screen.queryByTestId('task-hint')).not.toBeInTheDocument()
  })

  it('the task card keeps its emoji title and bullets', () => {
    render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    expect(screen.getByRole('heading', { name: '🪐 Design Your Planet' })).toBeInTheDocument()
    expect(screen.getByText(/🖱 Then drag the size/)).toBeInTheDocument()
  })
})

describe('Calm code screen: Topic library', () => {
  it('moves the Topic library chip from the task card to the code row', () => {
    render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    expect(
      within(screen.getByTestId('task-instructions')).queryByRole('button', {
        name: /Topic library/,
      })
    ).not.toBeInTheDocument()
    expect(typeof lastWorkspaceProps().onOpenTopicLibrary).toBe('function')
  })

  it.each([
    ['an earlier task under review', { isViewingPrev: true }],
    ["the tutor's broadcast", { isForcedTeacherLive: true }],
    ["the tutor's edit", { isTeacherEditing: true }],
    ['the explainer-only presentation layout', { presenterLayout: 'explainer' }],
  ])('stays on the task card where the code row is not shown: %s', (_name, extra) => {
    render(<LessonTaskContent {...baseProps} cs={csAt()} {...extra} />)
    expect(
      within(screen.getByTestId('task-instructions')).getByRole('button', {
        name: /Topic library/,
      })
    ).toBeInTheDocument()
  })

  it('stays on the task card while a cross-lesson carry holds the code', () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ crossLessonCarry: { state: 'hold', taskId: 36, sourceLabel: 'Lesson 1' } })}
      />
    )
    expect(
      within(screen.getByTestId('task-instructions')).getByRole('button', {
        name: /Topic library/,
      })
    ).toBeInTheDocument()
  })
})

describe('The calm Turtle and Arcade screens (23 Nov 2026)', () => {
  it('a Turtle task docks the hint, which says to tap Draw', () => {
    getLessonModule.mockReturnValue(TURTLE_MODULE)
    render(<LessonTaskContent {...baseProps} lesson={{ type: 'turtle' }} cs={csAt()} />)
    expect(document.querySelector('.check-feedback-popup')).toBeNull()
    expect(screen.getByTestId('task-hint')).toHaveTextContent('then tap Draw')
    expect(lastWorkspaceProps().whatToChange).toBeDefined()
  })
})

describe('Other modules keep the check popup', () => {
  it('an HTML task still shows the popup and no docked hint', () => {
    getLessonModule.mockReturnValue({ ...TURTLE_MODULE, type: 'html' })
    render(
      <LessonTaskContent
        {...baseProps}
        lesson={{ type: 'html' }}
        cs={csAt({ completePreviewShown: false })}
        displayCheckAttempted
        displayCheckPassed={false}
      />
    )
    expect(document.querySelector('.check-feedback-popup')).not.toBeNull()
    expect(screen.queryByTestId('task-hint')).not.toBeInTheDocument()
    expect(lastWorkspaceProps().whatToChange).toBeUndefined()
  })
})

// A failed check, as the student's own Run leaves it.
const failedRun = (extra = {}) => ({
  cs: csAt({ checkFailCount: 1, code: 'background("black")', ...extra }),
  displayCheckAttempted: true,
  displayCheckPassed: false,
  displayCheckSuggestion: 'Which command draws a circle?',
})

describe('Calm code screen: the editor stays mounted', () => {
  it('folding the explainer away and back, and the hint changing, keep the same editor', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    const editor = screen.getByTestId('task-workspace')
    expect(workspaceMounts).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Collapse Explainer' }))
    expect(screen.getByTestId('task-workspace')).toBe(editor)
    expect(screen.getByTestId('task-hint')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show Explainer' }))
    expect(screen.getByTestId('task-workspace')).toBe(editor)

    // The hint going from the nudge to a failed check.
    rerender(<LessonTaskContent {...baseProps} {...failedRun()} />)
    expect(screen.getByTestId('task-workspace')).toBe(editor)
    expect(workspaceMounts).toHaveBeenCalledTimes(1)
  })
})

describe('Calm code screen: the hint shows in every layout', () => {
  it.each([
    ['side by side', {}],
    ['explainer only (presentation layout)', { presenterLayout: 'explainer' }],
    ['code only (presentation layout)', { presenterLayout: 'code' }],
    ['a narrow screen', { isMobile: true }],
  ])('the failed-check hint shows: %s', (_name, layout) => {
    render(<LessonTaskContent {...baseProps} {...failedRun()} {...layout} />)
    expect(screen.getByText('Which command draws a circle?')).toBeInTheDocument()
  })

  it('the failed-check hint shows with the explainer folded away', async () => {
    const user = userEvent.setup()
    render(<LessonTaskContent {...baseProps} {...failedRun()} />)
    await user.click(screen.getByRole('button', { name: 'Collapse Explainer' }))
    expect(screen.getByTestId('task-hint')).toHaveTextContent('Which command draws a circle?')
  })

  it("a tutor's sent hint and the stage offer show in the explainer-only layout", () => {
    const { unmount } = render(
      <LessonTaskContent
        {...baseProps}
        presenterLayout="explainer"
        cs={csAt({ teacherHint: { text: 'Try circle(', at: 5 } })}
      />
    )
    expect(screen.getByText('Hint from your tutor')).toBeInTheDocument()
    expect(screen.getByText('Try circle(')).toBeInTheDocument()
    unmount()
    render(
      <LessonTaskContent
        {...baseProps}
        presenterLayout="explainer"
        cs={csAt({ offeredSupportStageIndex: 0, handleRevealOfferedSupportStage: vi.fn() })}
      />
    )
    expect(screen.getByRole('button', { name: 'Show me a hint' })).toBeInTheDocument()
  })
})

describe('Calm code screen: a tutor hint after a stage offer is accepted', () => {
  it('is put away with the offer on a Python task, as before', () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ teacherHint: { text: 'Try circle(', at: 5 }, stagePromptAccepted: true })}
      />
    )
    expect(screen.queryByText('Try circle(')).not.toBeInTheDocument()
  })
})

describe('Calm code screen: a reference the tutor opened', () => {
  it('keeps its "Opened by your teacher" label in the What to change box and never folds on a pass', () => {
    // The tutor opening the Complete stage (reveal_stage_N, auto-reveal) marks the preview 'teacher'.
    const tutorOpened = (extra = {}) => csAt({ completePreviewShown: 'teacher', ...extra })
    const { rerender } = render(<LessonTaskContent {...baseProps} cs={tutorOpened()} />)
    expect(screen.getByRole('region', { name: 'What to change' })).toHaveTextContent(
      'Opened by your teacher'
    )
    rerender(<LessonTaskContent {...baseProps} cs={tutorOpened({ running: true })} />)
    rerender(
      <LessonTaskContent
        {...baseProps}
        cs={tutorOpened({ checkPassed: true, runStatus: 'success' })}
        displayCheckAttempted
        displayCheckPassed
      />
    )
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })

  it("the student's own See complete code wins over a stale tutor reveal: its own label, and it folds on a pass", () => {
    const own = (extra = {}) =>
      csAt({
        completePreviewShown: true,
        supportStageReveals: { 1: { source: 'teacher' } },
        ...extra,
      })
    const { rerender } = render(<LessonTaskContent {...baseProps} cs={own()} />)
    const box = screen.getByRole('region', { name: 'What to change' })
    expect(box).toHaveTextContent('Complete reference')
    expect(box).not.toHaveTextContent('Opened by your teacher')
    rerender(<LessonTaskContent {...baseProps} cs={own({ running: true })} />)
    rerender(
      <LessonTaskContent
        {...baseProps}
        cs={own({ checkPassed: true, runStatus: 'success' })}
        displayCheckAttempted
        displayCheckPassed
      />
    )
    expect(screen.queryByLabelText(/added: circle\(90/)).not.toBeInTheDocument()
  })

  it('a stage shown for feedback (the check, not the tutor) keeps its label', () => {
    render(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ completePreviewShown: false, targetedPreviewStageIndex: 1 })}
      />
    )
    expect(screen.getByRole('region', { name: 'What to change' })).toHaveTextContent(
      'Shown for your feedback'
    )
  })
})

describe('Calm code screen: when the box folds (once per task view, after a Run here)', () => {
  it('does not fold when a pass from before arrives late, with no Run', () => {
    const { rerender } = render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ checkPassed: true })} />)
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })

  it('once the student reopens it, a later fail then pass leaves it open', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<LessonTaskContent {...baseProps} cs={csAt()} />)
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ running: true })} />)
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ checkPassed: true })} />)
    await user.click(screen.getByRole('button', { name: /Show what to change/ }))
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ running: true })} />)
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ checkFailCount: 1 })} />)
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ running: true })} />)
    rerender(<LessonTaskContent {...baseProps} cs={csAt({ checkPassed: true })} />)
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })

  it('going to another task and back opens it again (a new view of that task)', () => {
    const taskB = { ...task, id: 37, title: 'Task B' }
    const onA = (extra) => <LessonTaskContent {...baseProps} cs={csAt(extra)} />
    const { rerender } = render(onA({}))
    rerender(onA({ running: true }))
    rerender(onA({ checkPassed: true }))
    expect(screen.queryByLabelText(/added: circle\(90/)).not.toBeInTheDocument()
    rerender(<LessonTaskContent {...baseProps} task={taskB} currentTaskId={37} cs={csAt()} />)
    rerender(onA({ checkPassed: true }))
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })

  it('a task with no check folds after its first good Run only', async () => {
    const user = userEvent.setup()
    const noCheck = { ...task, check: undefined }
    const at = (extra) => <LessonTaskContent {...baseProps} task={noCheck} cs={csAt(extra)} />
    const { rerender } = render(at({}))
    rerender(at({ running: true }))
    rerender(at({ runStatus: 'success' }))
    expect(screen.queryByLabelText(/added: circle\(90/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Show what to change/ }))
    rerender(at({ running: true }))
    rerender(at({ runStatus: 'success' }))
    expect(screen.getByLabelText(/added: circle\(90/)).toBeInTheDocument()
  })
})

describe('Calm code screen: one box, never two', () => {
  it('the Type this out copy hides exactly while the change view box is on screen', () => {
    const copyTask = { ...task, copyCode: 'circle(90, "orange", x=100, y=250)' }
    const { rerender } = render(
      <LessonTaskContent
        {...baseProps}
        task={copyTask}
        cs={csAt({ completePreviewShown: false })}
      />
    )
    expect(screen.queryByTestId('stage-change-view')).not.toBeInTheDocument()
    expect(lastWorkspaceProps().whatToChange.hideCopyCode).toBe(false)
    rerender(<LessonTaskContent {...baseProps} task={copyTask} cs={csAt()} />)
    expect(screen.getByTestId('stage-change-view')).toBeInTheDocument()
    expect(lastWorkspaceProps().whatToChange.hideCopyCode).toBe(true)
  })

  // A Support hint is only part of the program: the Type this out copy stays, and the load
  // button still says it loads the complete code (never "Replace my code with this").
  it('a revealed Support change view keeps the Type this out copy and an honest load button', () => {
    const supportTask = {
      ...task,
      copyCode: 'circle(90, "orange", x=100, y=250)',
      codeStages: [
        task.codeStages[0],
        {
          label: 'Hint',
          role: 'support',
          show: 'change',
          code: 'background("black")\ncircle(90, "orange")',
        },
        { ...task.codeStages[1], show: undefined },
      ],
    }
    render(
      <LessonTaskContent
        {...baseProps}
        task={supportTask}
        cs={csAt({
          completePreviewShown: false,
          activeSupportStageIndex: 1,
          supportStageReveals: { 1: { source: 'teacher' } },
          checkFailCount: 1,
          handleShowCompleteCode: () => {},
        })}
        displayCheckAttempted
        displayCheckPassed={false}
        canOfferCompleteSolution
      />
    )
    expect(screen.getByTestId('stage-change-view')).toBeInTheDocument()
    expect(lastWorkspaceProps().whatToChange.hideCopyCode).toBe(false)
    expect(
      screen.queryByRole('button', { name: 'Replace my code with this' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /complete code/i })).toBeInTheDocument()
  })
})

describe('Calm code screen: the hint after the student moves on', () => {
  it('a failed-check hint turns gentle (blue) once the code changes, and stays readable', () => {
    const { rerender } = render(<LessonTaskContent {...baseProps} {...failedRun()} />)
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
    rerender(
      <LessonTaskContent {...baseProps} {...failedRun({ code: 'background("black")\ncirc' })} />
    )
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'nudge')
    expect(hint).toHaveTextContent('Which command draws a circle?')
  })

  it('a brand-new fail after a pass is amber again, even with the same hint and code', () => {
    const { rerender } = render(<LessonTaskContent {...baseProps} {...failedRun()} />)
    rerender(<LessonTaskContent {...baseProps} {...failedRun({ code: 'circle(' })} />)
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'nudge')
    // A pass resets checkFailCount to 0; the next fail is count 1 again.
    rerender(
      <LessonTaskContent
        {...baseProps}
        cs={csAt({ checkPassed: true, checkFailCount: 0, code: 'circle(' })}
        displayCheckAttempted
        displayCheckPassed
      />
    )
    rerender(<LessonTaskContent {...baseProps} {...failedRun({ code: 'circle(' })} />)
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
  })

  it('a failed-check hint turns gentle when a new Run starts', () => {
    const { rerender } = render(<LessonTaskContent {...baseProps} {...failedRun()} />)
    rerender(<LessonTaskContent {...baseProps} {...failedRun({ running: true })} />)
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'nudge')
  })

  it("a tutor's hint stays while the student types, with no extra Ask for help, until Got it", async () => {
    const user = userEvent.setup()
    const help = { onAsk: vi.fn(), requested: false }
    const sent = (code) => (
      <HelpRequestContext.Provider value={help}>
        <LessonTaskContent
          {...baseProps}
          cs={csAt({ code, teacherHint: { text: 'Try circle(', at: 5 } })}
        />
      </HelpRequestContext.Provider>
    )
    const { rerender } = render(sent('a'))
    rerender(sent('ab'))
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'tutor')
    expect(hint).toHaveTextContent('Try circle(')
    expect(within(hint).queryByRole('button', { name: /Ask for help/ })).not.toBeInTheDocument()
    await user.click(within(hint).getByRole('button', { name: 'Got it' }))
    expect(screen.queryByText('Try circle(')).not.toBeInTheDocument()
  })
})

// Fun moment (Ryan, 24 Nov sketch): a student who is a little off from the lesson (a renamed
// variable, a typo, an extra line) sees the same one-line change as a student who matches: the
// lesson's own step, placed after its line, with the author's one-line note. Never their own
// lines in red, never the whole program.
describe('Calm code screen: the change view is the lesson step, the same for every student', () => {
  const START = 'total = 0\nfor n in range(5):\n    total += n\nprint(total)\n'
  const stepTask = (complete = {}) => ({
    ...task,
    codeStages: [
      { label: 'Starter', role: 'starter', code: START },
      {
        label: 'Complete solution',
        role: 'complete',
        changeNote: 'Add a line inside the loop that says each number.',
        code: 'total = 0\nfor n in range(5):\n    total += n\n    print("added", n)\nprint(total)\n',
        ...complete,
      },
    ],
  })
  const OFF =
    'score = 0\nfor n in range(5):\n    score += n\n    print(n)\nprint(score)\nprint("done")\n'
  const rowsFor = (displayCode, t = stepTask()) => {
    const { unmount } = render(
      <LessonTaskContent {...baseProps} task={t} displayCode={displayCode} cs={csAt()} />
    )
    const view = screen.getByTestId('stage-change-view')
    const rows = within(view)
      .queryAllByRole('listitem')
      .map((row) => row.getAttribute('aria-label'))
    const text = view.textContent
    unmount()
    return { rows, text }
  }

  it('shows an off student the same rows as a matching one, with the note and no red rows', () => {
    const matching = rowsFor(START)
    const off = rowsFor(OFF)
    expect(off.rows).toEqual(matching.rows)
    expect(off.rows).toContain('added: print("added", n)')
    expect(off.rows.some((label) => /^removed/.test(label))).toBe(false)
    expect(off.text).toContain('Add a line inside the loop that says each number.')
    expect(off.text).toContain('after this line')
    expect(off.text).not.toContain('A lot changed')
  })

  it('a Complete stage with no show field is the change view; show: full opts out', () => {
    expect(rowsFor(OFF).rows).toContain('added: print("added", n)')
    render(<LessonTaskContent {...baseProps} task={stepTask({ show: 'full' })} cs={csAt()} />)
    expect(screen.queryByTestId('stage-change-view')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Complete solution stage reference')).toHaveTextContent(
      'print("added", n)'
    )
  })

  it("falls back to the whole stage when the lesson's own step is too big", () => {
    const big = stepTask({ code: 'a = 1\nb = 2\nc = 3\nprint(a, b, c)\n' })
    const { text } = rowsFor(START, big)
    expect(text).toContain('A lot changed in this step')
    expect(text).toContain('c = 3')
    // A fall-back is not the change view: the Type this out copy stays.
    render(<LessonTaskContent {...baseProps} task={{ ...big, copyCode: 'x' }} cs={csAt()} />)
    expect(lastWorkspaceProps().whatToChange.hideCopyCode).toBe(false)
  })
})
