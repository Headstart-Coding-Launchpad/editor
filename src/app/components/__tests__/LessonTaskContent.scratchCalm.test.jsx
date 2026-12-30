import React from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../modules/registry', () => ({
  getLessonModule: vi.fn(),
}))

vi.mock('../../../modules/scratch/SolutionBlocksPicture.jsx', () => ({
  default: ({ blocks }) => (
    <div data-testid="solution-blocks" data-blocks={JSON.stringify(blocks)} />
  ),
}))

vi.mock('../../../shared/useElementSize', () => ({
  useElementSize: vi.fn(),
}))

import { getLessonModule } from '../../../modules/registry'
import { useElementSize } from '../../../shared/useElementSize'
import LessonTaskContent from '../LessonTaskContent'
import { HelpRequestProvider } from '../peerHelp/helpRequestContext'

// The real Scratch StudentWorkspace hands `calm` to ScratchWorkspace, which shows `calm.aside`
// beside its pinned stage in the stacked (portrait) layout. This stub does the same.
let workspaceProps = null
function ScratchWorkspaceStub(props) {
  workspaceProps = props
  return (
    <div data-testid="workspace-stub">
      Workspace
      {props.calm?.stacked && <div data-testid="stacked-aside">{props.calm.aside}</div>}
      {props.calm?.result && <div data-testid="under-stage">{props.calm.result}</div>}
    </div>
  )
}
const SCRATCH_MODULE = {
  type: 'scratch',
  StudentWorkspace: ScratchWorkspaceStub,
  getLayoutStyles: () => ({}),
}
const PYTHON_MODULE = {
  type: 'python',
  StudentWorkspace: (props) => {
    workspaceProps = props
    return <div>Workspace</div>
  },
  getLayoutStyles: () => ({}),
}

// StudentView provides the top-bar ✋ Help's handler only where that button shows.
function WithHelp({ onAsk, requested = false, children }) {
  return (
    <HelpRequestProvider enabled onAsk={onAsk} requested={requested}>
      {children}
    </HelpRequestProvider>
  )
}

const baseProps = {
  lesson: { type: 'scratch' },
  task: { id: 1, title: '🐱 Move the cat', explainer: 'Make the cat say Hello! 🎉' },
  cs: { inPersonalSandbox: false },
  currentTaskId: 1,
  isSandbox: false,
  isViewingPrev: false,
  isForcedTeacherLive: false,
  isMobile: false,
  isQuizTask: false,
  isAutoEvaluatedQuiz: false,
  isInformationTask: false,
  isTeacherEditing: false,
}

function panelWidth(width, height = 700) {
  useElementSize.mockReturnValue([{ current: null }, { width, height }])
}

beforeEach(() => {
  workspaceProps = null
  getLessonModule.mockReturnValue(SCRATCH_MODULE)
  localStorage.clear()
})

describe('calm Scratch: the explainer stays in view while building', () => {
  it.each([
    ['laptop', 1334],
    ['1024 tablet', 992],
  ])('on a %s the explainer card sits beside the blocks, never behind a tab', (_, width) => {
    panelWidth(width)
    render(<LessonTaskContent {...baseProps} />)
    expect(screen.queryByRole('tablist', { name: 'Task panel' })).not.toBeInTheDocument()
    expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
    expect(screen.getByText('Workspace')).toBeVisible()
    expect(workspaceProps.calm).toMatchObject({ stacked: false })
    const column = screen.getByTestId('scratch-calm-aside')
    const columnWidth = parseInt(column.style.width, 10)
    expect(columnWidth).toBeGreaterThanOrEqual(208)
    expect(columnWidth).toBeLessThanOrEqual(320)
  })

  it('on a portrait tablet the card goes beside the pinned stage (stacked layout), still visible', () => {
    panelWidth(736, 960)
    render(<LessonTaskContent {...baseProps} />)
    expect(screen.queryByRole('tablist', { name: 'Task panel' })).not.toBeInTheDocument()
    expect(workspaceProps.calm).toMatchObject({ stacked: true })
    const aside = screen.getByTestId('stacked-aside')
    expect(within(aside).getByText('Make the cat say Hello! 🎉')).toBeVisible()
    // Only one copy of the explainer on screen.
    expect(screen.getAllByText('Make the cat say Hello! 🎉')).toHaveLength(1)
  })

  it('stacked, the workspace gets the rows worked out once, from the panel height', () => {
    panelWidth(736, 960)
    render(<LessonTaskContent {...baseProps} />)
    expect(workspaceProps.calm.layout).toEqual({
      asideMaxHeight: 350, // the stage row, taller than 35% of 960
      blocksMinHeight: 360,
    })
    // Beside the blocks (not stacked) there are no rows to hand over.
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} />)
    expect(workspaceProps.calm.layout).toBeNull()
  })

  describe('a long card on a portrait tablet', () => {
    let spy
    beforeEach(() => {
      // The card's text is 900px tall: more than its share beside the pinned stage.
      spy = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function () {
        return this.dataset?.explainerContent != null ? 900 : 0
      })
    })
    afterEach(() => spy.mockRestore())

    it('starts open on its steps, scrolling inside its capped space', () => {
      panelWidth(736, 820)
      const onVisiblePanesChange = vi.fn()
      render(<LessonTaskContent {...baseProps} onVisiblePanesChange={onVisiblePanesChange} />)
      expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
      expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['instructions', 'blocks', 'stage'])
    })

    it('beside the blocks (laptop) it stays open and scrolls inside the column', () => {
      panelWidth(1334, 700)
      render(<LessonTaskContent {...baseProps} />)
      expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
    })
  })

  it('keeps the emojis in the title and the explainer', () => {
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} />)
    expect(screen.getByText('🐱 Move the cat')).toBeInTheDocument()
    expect(screen.getByText('Make the cat say Hello! 🎉')).toBeInTheDocument()
  })

  it('Fun moment: folds sideways to a strip, leaving the goal in one line, and tells the tutor', async () => {
    const user = userEvent.setup()
    panelWidth(1240)
    const onVisiblePanesChange = vi.fn()
    render(<LessonTaskContent {...baseProps} onVisiblePanesChange={onVisiblePanesChange} />)
    // Open for every child to begin with.
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['instructions', 'blocks', 'stage'])
    expect(screen.queryByTitle('Show the task')).not.toBeInTheDocument()
    expect(workspaceProps.calm.goal).toBe('')

    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()
    expect(screen.getByTestId('scratch-calm-aside')).not.toBeVisible()
    const strip = screen.getByRole('button', { name: 'Show the task' })
    expect(strip).toHaveTextContent('🐱 Task')
    expect(strip.style.width).toBe('44px')
    expect(workspaceProps.calm.goal).toBe('🐱 Make the cat say Hello! 🎉')
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['blocks', 'stage'])

    await user.click(strip)
    expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
    expect(workspaceProps.calm.goal).toBe('')
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['instructions', 'blocks', 'stage'])
  })

  it('the next task opens its card again', async () => {
    const user = userEvent.setup()
    panelWidth(1240)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    const next = { id: 2, title: '🐶 Move the dog', explainer: 'Make the dog bark.' }
    rerender(<LessonTaskContent {...baseProps} task={next} currentTaskId={2} />)
    expect(screen.getByText('Make the dog bark.')).toBeVisible()
    expect(screen.queryByTitle('Show the task')).not.toBeInTheDocument()
  })

  it('a tutor highlighting the instructions lights the strip of a folded card', async () => {
    const user = userEvent.setup()
    panelWidth(1240)
    render(<LessonTaskContent {...baseProps} highlightedPanes={['instructions']} />)
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.getByTitle('Show the task')).toHaveClass('pane-highlight-pulse')
  })

  it('on a portrait tablet it folds to its title line, as the stage beside it needs the row', async () => {
    const user = userEvent.setup()
    panelWidth(736, 960)
    render(<LessonTaskContent {...baseProps} />)
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()
    expect(screen.getByText('🐱 Move the cat')).toBeVisible()
    expect(screen.queryByTitle('Show the task')).not.toBeInTheDocument()
    expect(workspaceProps.calm.goal).toBe('')
  })

  it('a tutor forcing "instructions" opens a collapsed strip again', async () => {
    const user = userEvent.setup()
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()
    rerender(
      <LessonTaskContent
        {...baseProps}
        forcedPaneCommand={{ mode: 'force', panes: ['instructions'], pushedAt: 7 }}
      />
    )
    expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
  })

  it('does not move the workspace (no Blockly re-inject) when the layout switches between beside and stacked', () => {
    let mounts = 0
    getLessonModule.mockReturnValue({
      ...SCRATCH_MODULE,
      StudentWorkspace: function Counting(props) {
        React.useEffect(() => {
          mounts += 1
        }, [])
        return ScratchWorkspaceStub(props)
      },
    })
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    panelWidth(736, 960)
    rerender(<LessonTaskContent {...baseProps} />)
    panelWidth(1334)
    rerender(<LessonTaskContent {...baseProps} />)
    expect(mounts).toBe(1)
  })

  it('leaves Python alone (no calm Scratch layout)', () => {
    getLessonModule.mockReturnValue(PYTHON_MODULE)
    panelWidth(736)
    render(<LessonTaskContent {...baseProps} lesson={{ type: 'python' }} />)
    expect(workspaceProps.calm).toBeUndefined()
    expect(screen.queryByTestId('scratch-calm-aside')).not.toBeInTheDocument()
  })
})

describe('calm Scratch: the hint is docked under the explainer', () => {
  it.each([
    [{ type: 'sprite_clicked', spriteName: 'Cat' }, 'Click Cat on the stage.'],
    [{ type: 'sprite_selected' }, 'Tap a sprite under the stage.'],
    [
      [{ type: 'sprite_added', spriteName: 'Dog' }, { type: 'run_attempted' }],
      'Tap + Add and pick Dog. Then tap Run.',
    ],
    [
      [
        { type: 'block_used', opcode: 'motion_movesteps', evaluation: 'after_block_placed' },
        { type: 'costume_added', spriteName: 'Cat' },
      ],
      'Place your blocks. Then open the Costumes tab and add a costume to Cat.',
    ],
    [
      { type: 'backdrop_added', value: 'B*' },
      'Open Sprite settings, tap + Backdrop and pick a backdrop.',
    ],
  ])('the nudge says what finishes the task, not Run: %j', (check, text) => {
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} task={{ ...baseProps.task, check }} />)
    expect(screen.getByTestId('task-hint').textContent).toContain(text)
    expect(workspaceProps.calm.fullscreenHint).toBe(text)
  })

  it('a program that starts by clicking the sprite says so, unless it needs the green flag', () => {
    panelWidth(1334)
    const hat = (type) => ({ blocks: { blocks: [{ type }] } })
    const clicked = {
      ...baseProps.task,
      sprites: [
        { id: 'a', name: 'Cat' },
        { id: 'b', name: 'Dog' },
      ],
      check: { type: 'block_run', opcode: 'looks_sayforsecs' },
      starterBlocks: JSON.stringify({ a: {}, b: hat('event_whenthisspriteclicked') }),
    }
    const { rerender } = render(<LessonTaskContent {...baseProps} task={clicked} />)
    const hint = () => screen.getByTestId('task-hint').textContent
    expect(hint()).toContain('Have a go, then click Dog on the stage to see what happens.')
    const both = { a: hat('event_whenflagclicked'), b: hat('event_whenthisspriteclicked') }
    rerender(<LessonTaskContent {...baseProps} task={{ ...clicked, starterBlocks: both }} />)
    expect(hint()).toContain('tap Run')
    rerender(
      <LessonTaskContent {...baseProps} task={{ ...clicked, check: { type: 'run_attempted' } }} />
    )
    expect(hint()).toContain('tap Run')
  })

  it('shows a gentle nudge before any run, in the explainer column, with no popup', () => {
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} />)
    const hint = screen.getByTestId('task-hint')
    expect(within(screen.getByTestId('scratch-calm-aside')).getByTestId('task-hint')).toBe(hint)
    // The calm screen's button says Run (CalmRunButton): the hint names it.
    expect(hint).toHaveTextContent('Have a go, then tap Run to see what happens.')
    expect(hint).toHaveAttribute('data-tone', 'nudge')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('after a failed run shows the specific hint in the dock (not a popup), and no "Still stuck" line without Help', () => {
    panelWidth(1334)
    render(
      <LessonTaskContent
        {...baseProps}
        task={{ ...baseProps.task, check: { type: 'block_used', opcode: 'looks_say' } }}
        displayCheckAttempted
        displayCheckPassed={false}
        displayCheckSuggestion="Add a **say** block under the flag."
      />
    )
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'fail')
    expect(hint).toHaveTextContent('Add a say block under the flag.')
    expect(document.querySelector('.check-feedback-popup')).toBeNull()
    expect(screen.queryByText(/Still stuck/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ask for help/ })).not.toBeInTheDocument()
  })

  it('offers ✋ Ask for help only where the top-bar Help exists (a tutor is there)', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    expect(screen.queryByRole('button', { name: /Ask for help/ })).not.toBeInTheDocument()

    rerender(
      <WithHelp onAsk={onAsk}>
        <LessonTaskContent {...baseProps} />
      </WithHelp>
    )
    await user.click(screen.getByRole('button', { name: '✋ Ask for help' }))
    expect(onAsk).toHaveBeenCalledTimes(1)

    rerender(
      <WithHelp onAsk={onAsk}>
        <LessonTaskContent
          {...baseProps}
          task={{ ...baseProps.task, check: { type: 'block_used', opcode: 'looks_say' } }}
          displayCheckAttempted
          displayCheckPassed={false}
          displayCheckSuggestion="Add a say block."
        />
      </WithHelp>
    )
    expect(screen.getByRole('button', { name: '✋ Ask for help' })).toBeInTheDocument()
    expect(screen.queryByText(/Still stuck/)).not.toBeInTheDocument()
  })

  it('shows "Help requested" once asked: still bright (aria-disabled, never greyed out), a second tap does nothing', async () => {
    const user = userEvent.setup()
    const onAsk = vi.fn()
    panelWidth(1334)
    render(
      <WithHelp onAsk={onAsk} requested>
        <LessonTaskContent {...baseProps} />
      </WithHelp>
    )
    const button = screen.getByRole('button', { name: '✋ Help requested' })
    expect(button).not.toBeDisabled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await user.click(button)
    expect(onAsk).not.toHaveBeenCalled()
  })

  it('keeps the popup (no dock) while the student watches a broadcast', () => {
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} isForcedTeacherLive />)
    expect(screen.queryByTestId('task-hint')).not.toBeInTheDocument()
  })
})

describe('calm Scratch A+B: the hint inside the card, a small stage that can be enlarged', () => {
  it('puts the hint inside the explainer card, straight under the steps', () => {
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} />)
    const card = screen.getByTestId('task-instructions')
    expect(within(card).getByTestId('task-hint')).toHaveTextContent(/tap Run/)
  })

  it('keeps the hint in view when the card is folded to its title', async () => {
    const user = userEvent.setup()
    panelWidth(736, 960)
    render(<LessonTaskContent {...baseProps} />)
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()
    expect(screen.getByTestId('task-hint')).toBeVisible()
  })

  it('gives the explainer column about 208px on a 1024 tablet', () => {
    panelWidth(992)
    render(<LessonTaskContent {...baseProps} />)
    expect(parseInt(screen.getByTestId('scratch-calm-aside').style.width, 10)).toBe(208)
  })

  it('hands the workspace the hint line for the full-screen stage bar', () => {
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    expect(workspaceProps.calm.fullscreenHint).toMatch(/tap Run/)
    rerender(
      <LessonTaskContent
        {...baseProps}
        task={{ ...baseProps.task, check: { type: 'block_used', opcode: 'looks_say' } }}
        displayCheckAttempted
        displayCheckPassed={false}
        displayCheckSuggestion="Add a **say** block."
      />
    )
    expect(workspaceProps.calm.fullscreenHint).toBe('Add a **say** block.')
  })

  it('while the student has the stage full screen the tutor is not told Instructions is on screen', () => {
    panelWidth(1334)
    const onVisiblePanesChange = vi.fn()
    render(<LessonTaskContent {...baseProps} onVisiblePanesChange={onVisiblePanesChange} />)
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['instructions', 'blocks', 'stage'])
    act(() => workspaceProps.calm.onFullscreenChange(true))
    expect(onVisiblePanesChange.mock.lastCall[0]).not.toContain('instructions')
    act(() => workspaceProps.calm.onFullscreenChange(false))
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['instructions', 'blocks', 'stage'])
  })

  it('a tutor forcing Instructions opens the folded card without rebuilding the hint inside it', async () => {
    const user = userEvent.setup()
    panelWidth(736, 960)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    const hint = screen.getByTestId('task-hint')
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    rerender(
      <LessonTaskContent
        {...baseProps}
        forcedPaneCommand={{ mode: 'force', panes: ['instructions'], pushedAt: 11 }}
      />
    )
    expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
    expect(screen.getByTestId('task-hint')).toBe(hint)
  })

  it('shows the large stage while the tutor broadcasts (Go Live) or presents, never the student’s small one', () => {
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    expect(workspaceProps.calm.bigStage).toBe(false)
    rerender(<LessonTaskContent {...baseProps} isForcedTeacherLive />)
    expect(workspaceProps.calm.bigStage).toBe(true)
    rerender(<LessonTaskContent {...baseProps} teacherPresentation />)
    expect(workspaceProps.calm.bigStage).toBe(true)
  })
})

describe('calm Scratch: review fixes', () => {
  const failedCheck = {
    task: { ...baseProps.task, check: { type: 'block_used', opcode: 'looks_say' } },
    displayCheckAttempted: true,
    displayCheckPassed: false,
    displayCheckSuggestion: 'Add a say block.',
  }

  describe('the card folded sideways', () => {
    const fold = (user) => user.click(screen.getByRole('button', { name: /Move the cat/ }))
    const unfold = (user) => user.click(screen.getByTitle('Show the task'))
    const popup = () => document.querySelector('.check-feedback-popup')
    const { task } = failedCheck
    const passed = { task, displayCheckAttempted: true, displayCheckPassed: true }
    const withFails = (checkFailCount, more) => ({ ...baseProps.cs, checkFailCount, ...more })
    const tutorHint = (at) => withFails(0, { teacherHint: { text: `Hint ${at}`, at } })

    it('a check result that arrives while folded shows as the popup, once', async () => {
      const user = userEvent.setup()
      panelWidth(1334)
      const { rerender } = render(<LessonTaskContent {...baseProps} task={task} />)
      await fold(user)
      expect(popup()).toBeNull()
      rerender(<LessonTaskContent {...baseProps} {...failedCheck} cs={withFails(1)} />)
      expect(popup()).toHaveTextContent('Add a say block.')
      await unfold(user)
      await fold(user)
      expect(popup()).toBeNull()
      // The next fail, and a pass after a Run, are new.
      rerender(<LessonTaskContent {...baseProps} {...failedCheck} cs={withFails(2)} />)
      expect(popup()).toHaveTextContent('Add a say block.')
      rerender(<LessonTaskContent {...baseProps} task={task} cs={withFails(2)} />)
      expect(popup()).toBeNull()
      rerender(<LessonTaskContent {...baseProps} {...passed} cs={withFails(0)} />)
      expect(popup()).toHaveTextContent('Correct!')
    })

    it.each([
      ['a failed check', failedCheck],
      ['Correct!', passed],
    ])('folding and unfolding never replays %s already read in the card', async (_, result) => {
      const user = userEvent.setup()
      panelWidth(1334)
      const onPassBannerChange = vi.fn()
      const props = { ...baseProps, ...result, onPassBannerChange }
      const { rerender } = render(<LessonTaskContent {...props} />)
      for (let i = 0; i < 2; i++) {
        await fold(user)
        expect(popup()).toBeNull()
        await unfold(user)
      }
      await fold(user)
      // Nor when the tutor's broadcast comes and goes.
      rerender(<LessonTaskContent {...props} isForcedTeacherLive />)
      rerender(<LessonTaskContent {...props} />)
      expect(popup()).toBeNull()
      // The bonus quest card is never held up by it.
      expect(onPassBannerChange).not.toHaveBeenCalledWith(true)
    })

    it('a pass that pops up while folded tells the bonus quest card, and lets go on unfolding', async () => {
      const user = userEvent.setup()
      panelWidth(1334)
      const onPassBannerChange = vi.fn()
      const props = { ...baseProps, task, onPassBannerChange }
      const { rerender } = render(<LessonTaskContent {...props} />)
      await fold(user)
      rerender(<LessonTaskContent {...props} {...passed} />)
      expect(onPassBannerChange).toHaveBeenLastCalledWith(true)
      await unfold(user)
      expect(onPassBannerChange).toHaveBeenLastCalledWith(false)
      onPassBannerChange.mockClear()
      await fold(user)
      expect(onPassBannerChange).not.toHaveBeenCalledWith(true)
    })

    it('a new tutor hint opens the card; folded again, the strip keeps a 💡 until Got it', async () => {
      const user = userEvent.setup()
      panelWidth(1334)
      const { rerender } = render(<LessonTaskContent {...baseProps} cs={withFails(0)} />)
      await fold(user)
      expect(screen.getByTitle('Show the task')).not.toHaveTextContent('💡')

      rerender(<LessonTaskContent {...baseProps} cs={tutorHint(5)} />)
      expect(screen.queryByTitle('Show the task')).not.toBeInTheDocument()
      expect(screen.getByText('Hint 5')).toBeVisible()
      expect(popup()).toBeNull()

      await fold(user)
      expect(popup()).toBeNull()
      const strip = screen.getByRole('button', { name: 'Show the task: a hint from your tutor' })
      expect(strip).toHaveTextContent('💡')
      // A later one opens it again.
      rerender(<LessonTaskContent {...baseProps} cs={tutorHint(6)} />)
      expect(screen.getByText('Hint 6')).toBeVisible()
      await user.click(screen.getByRole('button', { name: 'Got it' }))
      await fold(user)
      expect(screen.getByRole('button', { name: 'Show the task' })).not.toHaveTextContent('💡')
    })

    it('a failed check that has gone gentle blue stays blue after folding and unfolding', async () => {
      const user = userEvent.setup()
      panelWidth(1334)
      const cs = (code) => withFails(1, { code })
      const props = { ...baseProps, ...failedCheck }
      const { rerender } = render(<LessonTaskContent {...props} cs={cs('a')} />)
      rerender(<LessonTaskContent {...props} cs={cs('b')} />)
      expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'nudge')
      await fold(user)
      await unfold(user)
      expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'nudge')
    })
  })

  it('a tutor’s hint put away with Got it does not come back when the card folds', async () => {
    const user = userEvent.setup()
    panelWidth(1334)
    const cs = { ...baseProps.cs, teacherHint: { text: 'Look in Looks.', at: 5 } }
    render(<LessonTaskContent {...baseProps} cs={cs} />)
    await user.click(screen.getByRole('button', { name: /Got it/ }))
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.queryByText('Look in Looks.')).not.toBeInTheDocument()
  })

  it('in the presenter’s explainer-only layout (no dock on screen) a failed check still shows, as the popup', () => {
    panelWidth(1334)
    render(<LessonTaskContent {...baseProps} {...failedCheck} presenterLayout="explainer" />)
    expect(screen.queryByTestId('task-hint')).not.toBeInTheDocument()
    expect(document.querySelector('.check-feedback-popup')).not.toBeNull()
    expect(screen.getByText('Add a say block.')).toBeInTheDocument()
  })

  it('keeps the card mounted when the panel crosses the stacked breakpoint: folded stays folded, same element', async () => {
    const user = userEvent.setup()
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    const card = screen.getByTestId('task-instructions')
    await user.click(screen.getByRole('button', { name: /Move the cat/ }))
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()

    panelWidth(736, 960)
    rerender(<LessonTaskContent {...baseProps} />)
    expect(workspaceProps.calm).toMatchObject({ stacked: true })
    expect(within(screen.getByTestId('stacked-aside')).getByTestId('task-instructions')).toBe(card)
    expect(screen.getByTestId('task-hint')).toBeVisible()
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()

    panelWidth(1334)
    rerender(<LessonTaskContent {...baseProps} />)
    expect(within(screen.getByTestId('scratch-calm-aside')).getByTestId('task-instructions')).toBe(
      card
    )
    expect(screen.queryByText('Make the cat say Hello! 🎉')).not.toBeInTheDocument()
  })

  it('keeps a scrolled card at its scroll position when it moves between the column and the stacked slot', () => {
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    const card = screen.getByTestId('task-instructions')
    card.scrollTop = 120
    panelWidth(736, 960)
    rerender(<LessonTaskContent {...baseProps} />)
    expect(screen.getByTestId('task-instructions').scrollTop).toBe(120)
  })

  it.each([
    ['code', ['blocks', 'stage']],
    ['explainer', ['instructions']],
  ])('tells the tutor only the panes that render in the presenter’s %s layout', (layout, panes) => {
    panelWidth(1334)
    const onVisiblePanesChange = vi.fn()
    render(
      <LessonTaskContent
        {...baseProps}
        presenterLayout={layout}
        onVisiblePanesChange={onVisiblePanesChange}
      />
    )
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(panes)
  })

  it('keeps focus on the card’s fold button when the card moves to the stacked slot', () => {
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    screen.getByRole('button', { name: /Move the cat/ }).focus()
    panelWidth(736, 960)
    rerender(<LessonTaskContent {...baseProps} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Move the cat/ }))
  })

  it('with the workspace not showing its stacked slot (still loading), the card shows inline and a failed check is the popup', () => {
    getLessonModule.mockReturnValue({
      ...SCRATCH_MODULE,
      StudentWorkspace: (props) => {
        workspaceProps = props
        return <div>Loading Scratch</div>
      },
    })
    panelWidth(736, 960)
    render(<LessonTaskContent {...baseProps} {...failedCheck} />)
    expect(workspaceProps.calm).toMatchObject({ stacked: true })
    expect(screen.getByText('Make the cat say Hello! 🎉')).toBeVisible()
    expect(screen.queryByTestId('task-hint')).not.toBeInTheDocument()
    expect(document.querySelector('.check-feedback-popup')).not.toBeNull()
    expect(screen.getByText('Add a say block.')).toBeInTheDocument()
  })

  it('a failed check stays amber when the workspace re-sends equal (non-string) code, and settles when it really changes', () => {
    panelWidth(1334)
    const code = (x) => ({ sprites: { cat: { blocks: [{ opcode: 'motion_movesteps', x }] } } })
    const { rerender } = render(
      <LessonTaskContent {...baseProps} {...failedCheck} cs={{ ...baseProps.cs, code: code(1) }} />
    )
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
    rerender(
      <LessonTaskContent {...baseProps} {...failedCheck} cs={{ ...baseProps.cs, code: code(1) }} />
    )
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
    rerender(
      <LessonTaskContent {...baseProps} {...failedCheck} cs={{ ...baseProps.cs, code: code(2) }} />
    )
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'nudge')
  })

  describe('the tutor’s hint, put away with Got it', () => {
    const hint = { text: 'Try a say block.', at: 5 }
    const withHint = (props = {}) => (
      <LessonTaskContent {...baseProps} cs={{ ...baseProps.cs, teacherHint: hint }} {...props} />
    )

    it('is put away for that task only: on another task the same hint shows again', async () => {
      const user = userEvent.setup()
      panelWidth(1334)
      const { rerender } = render(withHint())
      await user.click(screen.getByRole('button', { name: 'Got it' }))
      expect(screen.queryByText('Try a say block.')).not.toBeInTheDocument()
      rerender(
        withHint({ task: { id: 2, title: 'Turn', explainer: 'Turn the cat.' }, currentTaskId: 2 })
      )
      expect(screen.getByText('Try a say block.')).toBeInTheDocument()
    })

    it('stays on screen when a reveal marks the stage offer accepted', () => {
      panelWidth(1334)
      render(withHint({ cs: { ...baseProps.cs, teacherHint: hint, stagePromptAccepted: true } }))
      expect(screen.getByText('Try a say block.')).toBeInTheDocument()
    })

    it('still shows as the popup where the layout has no dock', async () => {
      const user = userEvent.setup()
      panelWidth(1334)
      const { rerender } = render(withHint())
      await user.click(screen.getByRole('button', { name: 'Got it' }))
      rerender(withHint({ presenterLayout: 'explainer' }))
      expect(document.querySelector('.check-feedback-popup')).not.toBeNull()
      expect(screen.getByText('Try a say block.')).toBeInTheDocument()
    })
  })

  it('the blue hint follows the work the workspace last reported', () => {
    panelWidth(1334)
    const task = { ...baseProps.task, check: [{ type: 'sound_added', spriteName: 'Cat' }] }
    const added = { taskId: 1, actions: [{ type: 'sound_added', spriteName: 'Cat' }] }
    const { rerender } = render(<LessonTaskContent {...baseProps} task={task} />)
    expect(screen.getByTestId('task-hint')).toHaveTextContent('add a sound to Cat')
    const cs = { ...baseProps.cs, scratchWork: { __meta__: { did: added } } }
    rerender(<LessonTaskContent {...baseProps} task={task} cs={cs} />)
    expect(screen.getByTestId('task-hint')).not.toHaveTextContent('add a sound to Cat')
  })

  it('keeps an existing Scratch lesson’s palette open; a lesson opts into the closed palette', () => {
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    expect(workspaceProps.calm.paletteStartsOpen).toBe(true)
    rerender(
      <LessonTaskContent {...baseProps} lesson={{ type: 'scratch', scratchPaletteClosed: true }} />
    )
    expect(workspaceProps.calm.paletteStartsOpen).toBe(false)
  })

  it('hands the workspace one palette-category memory for the whole view, kept across tasks', () => {
    panelWidth(1334)
    const { rerender } = render(<LessonTaskContent {...baseProps} />)
    const memory = workspaceProps.calm.categoryMemory
    expect(memory).toEqual(expect.objectContaining({ remember: expect.any(Function) }))
    rerender(
      <LessonTaskContent
        {...baseProps}
        task={{ id: 2, title: 'Turn', explainer: 'Turn the cat.' }}
        currentTaskId={2}
      />
    )
    expect(workspaceProps.calm.categoryMemory).toBe(memory)
  })
})

// Sketch 2 (Scratch landscape, Ryan OK 11 Dec): an 844x390 phone turned sideways. The task panel
// is about 812x322: the stage gets a column of its own, and the pass goes under it with Next.
describe('calm Scratch on a landscape phone', () => {
  const moveCheck = { type: 'sprite_property', property: 'x', operator: '>', value: 50 }
  const passed = {
    task: { ...baseProps.task, check: moveCheck },
    displayCheckAttempted: true,
    displayCheckPassed: true,
  }

  it('Fun moment: after Run, Correct! shows under the stage beside Next, never over the task', async () => {
    const user = userEvent.setup()
    const onNextTask = vi.fn()
    panelWidth(812, 322)
    const { rerender } = render(
      <LessonTaskContent {...baseProps} task={passed.task} onNextTask={onNextTask} />
    )
    expect(workspaceProps.calm.layout).toMatchObject({ short: true })
    // Before the Run: the card and its nudge; nothing under the stage.
    expect(screen.queryByTestId('under-stage')).not.toBeInTheDocument()
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'nudge')

    rerender(<LessonTaskContent {...baseProps} {...passed} onNextTask={onNextTask} />)
    const strip = screen.getByTestId('under-stage')
    expect(within(strip).getByText('Correct!')).toBeInTheDocument()
    expect(within(screen.getByTestId('stacked-aside')).queryByText('Correct!')).toBeNull()
    expect(screen.getAllByText('Correct!')).toHaveLength(1)
    // The task text is still all there, with nothing laid over it.
    expect(within(screen.getByTestId('stacked-aside')).getByText(/Make the cat say/)).toBeVisible()
    await user.click(within(strip).getByRole('button', { name: /Next/ }))
    expect(onNextTask).toHaveBeenCalledTimes(1)

    // A new Run clears it, as before.
    rerender(
      <LessonTaskContent
        {...baseProps}
        {...passed}
        displayCheckAttempted={false}
        onNextTask={onNextTask}
      />
    )
    expect(screen.queryByText('Correct!')).not.toBeInTheDocument()
    expect(screen.queryByTestId('under-stage')).not.toBeInTheDocument()
  })

  it('shows Correct! without a Next where the child cannot move on (a live class)', () => {
    panelWidth(812, 322)
    render(<LessonTaskContent {...baseProps} {...passed} />)
    const strip = screen.getByTestId('under-stage')
    expect(within(strip).getByText('Correct!')).toBeInTheDocument()
    expect(within(strip).queryByRole('button', { name: /Next/ })).toBeNull()
  })

  it('moves Test further in Personal Sandbox to the stage More menu, keeping the strip one line', () => {
    panelWidth(812, 322)
    const handleEnterPersonalSandbox = vi.fn()
    render(
      <LessonTaskContent
        {...baseProps}
        {...passed}
        cs={{ ...baseProps.cs, handleEnterPersonalSandbox }}
        canOfferPersonalSandbox
      />
    )
    expect(within(screen.getByTestId('under-stage')).queryByText(/Personal Sandbox/)).toBeNull()
    render(<>{workspaceProps.calm.moreItems}</>)
    screen.getByRole('button', { name: /Personal Sandbox/ }).click()
    expect(handleEnterPersonalSandbox).toHaveBeenCalledTimes(1)
  })

  it('keeps a failed check’s hint in the card (its actions need the room)', () => {
    panelWidth(812, 322)
    render(
      <LessonTaskContent
        {...baseProps}
        {...passed}
        displayCheckPassed={false}
        displayCheckSuggestion="Add a move block."
      />
    )
    expect(screen.queryByTestId('under-stage')).not.toBeInTheDocument()
    expect(screen.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
  })

  it.each([
    ['a portrait tablet', 736, 960],
    ['a laptop', 1334, 700],
  ])('leaves %s as it was: the pass stays in the card', (_, width, height) => {
    panelWidth(width, height)
    render(<LessonTaskContent {...baseProps} {...passed} onNextTask={() => {}} />)
    expect(workspaceProps.calm.layout?.short).toBeFalsy()
    expect(workspaceProps.calm.result).toBeFalsy()
    expect(within(screen.getByTestId('task-hint')).getByText('Correct!')).toBeInTheDocument()
  })
})

describe('a tutor reveals the solution on a Scratch task', () => {
  const blocks = { blocks: { languageVersion: 0, blocks: [{ type: 'event_whenflagclicked' }] } }
  const reveal = (task) =>
    render(
      <LessonTaskContent
        {...baseProps}
        task={task}
        cs={{ inPersonalSandbox: false, completePreviewShown: 'teacher' }}
      />
    )
  const stages = (complete) =>
    [{ label: 'Starter', role: 'starter', blocks: null }, complete].filter(Boolean)

  it('shows the child the solution blocks in the reference panel', async () => {
    reveal({
      ...baseProps.task,
      codeStages: stages({ label: 'Complete', role: 'complete', blocks }),
    })
    const panel = screen.getByLabelText('Complete stage reference')
    expect(within(panel).getByText('Opened by your teacher')).toBeInTheDocument()
    const picture = await within(panel).findByTestId('solution-blocks')
    expect(picture).toHaveAttribute('data-blocks', JSON.stringify(blocks))
  })

  it('shows no panel for a task with completeBlocks but no Complete stage (nothing to reveal)', () => {
    reveal({ ...baseProps.task, completeBlocks: blocks, codeStages: stages(undefined) })
    expect(screen.queryByTestId('solution-blocks')).not.toBeInTheDocument()
  })

  it('shows no panel for a Complete stage whose state has no blocks', () => {
    reveal({
      ...baseProps.task,
      codeStages: stages({
        label: 'Complete',
        role: 'complete',
        blocks: { blocks: { languageVersion: 0, blocks: [] } },
      }),
    })
    expect(screen.queryByLabelText('Complete stage reference')).not.toBeInTheDocument()
  })

  it('shows no panel when there is nothing to draw', () => {
    reveal({
      ...baseProps.task,
      codeStages: stages({ label: 'Complete', role: 'complete' }),
    })
    expect(screen.queryByLabelText('Complete stage reference')).not.toBeInTheDocument()
  })
})

describe('calm Scratch: a task with a part of the lesson video', () => {
  const task = { id: 1, title: 'Watch', recordingPart: { start: 1, end: 9 } }
  const video = () => screen.getByRole('region', { name: '▶ Watch this part of the lesson' })

  it.each([
    ['laptop', 1334, false],
    ['portrait tablet', 736, true],
  ])('with no explainer it keeps the calm layout (%s)', (_, width, stacked) => {
    panelWidth(width, 960)
    render(
      <LessonTaskContent {...baseProps} task={task} recordingUrl="https://youtu.be/aaaaaaaaaaa" />
    )
    expect(workspaceProps.calm).toMatchObject({ stacked })
    if (stacked) expect(screen.getByTestId('stacked-aside')).toContainElement(video())
    else expect(video()).toBeInTheDocument()
    expect(document.querySelector('.recording-no-card')).toBeNull()
  })
})
