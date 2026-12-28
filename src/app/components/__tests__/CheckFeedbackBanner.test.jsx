import React from 'react'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import CheckFeedbackBanner from '../CheckFeedbackBanner'
import { HelpRequestContext } from '../peerHelp/helpRequestContext'

// CheckFeedbackBanner imports MarkdownRenderer from shared/markdown.
// We do NOT mock it — letting it render keeps the tests honest and avoids
// masking real rendering issues.

describe('CheckFeedbackBanner', () => {
  describe('when no props are passed (no check result)', () => {
    it('renders a status region even without props (component always mounts)', () => {
      // The component always renders a div[role="status"] — it has no "null"
      // early-return branch. Verifying it mounts without crashing is the goal.
      render(<CheckFeedbackBanner />)
      expect(screen.getByRole('status')).toBeInTheDocument()
    })
  })

  describe('pass state (passed=true)', () => {
    it('renders the default success message', () => {
      render(<CheckFeedbackBanner passed={true} />)
      expect(screen.getByText('Correct!')).toBeInTheDocument()
    })

    it('renders a custom successMessage when provided', () => {
      render(<CheckFeedbackBanner passed={true} successMessage="Well done!" />)
      expect(screen.getByText('Well done!')).toBeInTheDocument()
    })

    it('falls back to Correct! when successMessage is undefined', () => {
      render(<CheckFeedbackBanner passed={true} successMessage={undefined} />)
      expect(screen.getByText('Correct!')).toBeInTheDocument()
    })

    it('renders non-blocking nudge text on pass', () => {
      render(
        <CheckFeedbackBanner passed={true} suggestion="Nice work. Try a clearer variable name." />
      )
      expect(screen.getByText('Correct!')).toBeInTheDocument()
      expect(screen.getByText(/clearer variable name/i)).toBeInTheDocument()
    })

    it('does not render the "Load complete code" button on pass', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={true} onShowCompleteCode={handler} />)
      expect(screen.queryByRole('button', { name: /Load complete code/i })).not.toBeInTheDocument()
    })

    it('renders the checkmark icon on pass', () => {
      render(<CheckFeedbackBanner passed={true} />)
      expect(screen.getByText('✓')).toBeInTheDocument()
    })
  })

  describe('fail state (passed=false)', () => {
    it('renders the default failure message when no suggestion is provided', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.getByText('Not quite, try again!')).toBeInTheDocument()
    })

    it('renders a custom failureMessage when provided and no suggestion', () => {
      render(<CheckFeedbackBanner passed={false} failureMessage="Have another go!" />)
      expect(screen.getByText('Have another go!')).toBeInTheDocument()
    })

    it('renders hint text from suggestion instead of failureMessage when suggestion is present', () => {
      render(<CheckFeedbackBanner passed={false} suggestion="Try using a **for loop**." />)
      // The suggestion is rendered via MarkdownRenderer — the plain text part should be present
      expect(screen.getByText(/Try using a/i)).toBeInTheDocument()
      // The default failureMessage should NOT appear when suggestion is provided
      expect(screen.queryByText('Not quite, try again!')).not.toBeInTheDocument()
    })

    it('renders the exclamation icon on fail', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.getByText('!')).toBeInTheDocument()
    })

    it('does not render the "Load complete code" button when onShowCompleteCode is not provided', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.queryByRole('button', { name: /Load complete code/i })).not.toBeInTheDocument()
    })

    it('renders the "Load complete code" button when onShowCompleteCode is provided and passed=false', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onShowCompleteCode={handler} />)
      expect(screen.getByRole('button', { name: /Load complete code/i })).toBeInTheDocument()
    })

    it('calls onShowCompleteCode when the button is clicked', async () => {
      const user = userEvent.setup()
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onShowCompleteCode={handler} />)
      await user.click(screen.getByRole('button', { name: /Load complete code/i }))
      expect(handler).toHaveBeenCalledOnce()
    })

    it('renders the "Ready to use it?" prompt text alongside the button', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onShowCompleteCode={handler} />)
      expect(screen.getByText(/Ready to use it\?/i)).toBeInTheDocument()
    })
  })

  describe('onPreviewCompleteCode (non-destructive complete-code preview)', () => {
    it('does not render the "See complete code" button when onPreviewCompleteCode is not provided', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.queryByRole('button', { name: /See complete code/i })).not.toBeInTheDocument()
    })

    it('renders the "See complete code" button when onPreviewCompleteCode is provided and passed=false', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onPreviewCompleteCode={handler} />)
      expect(screen.getByRole('button', { name: /See complete code/i })).toBeInTheDocument()
    })

    it('calls onPreviewCompleteCode when the button is clicked', async () => {
      const user = userEvent.setup()
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onPreviewCompleteCode={handler} />)
      await user.click(screen.getByRole('button', { name: /See complete code/i }))
      expect(handler).toHaveBeenCalledOnce()
    })

    it('renders the "Want to see the complete code?" prompt text alongside the button', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onPreviewCompleteCode={handler} />)
      expect(screen.getByText(/Want to see the complete code\?/i)).toBeInTheDocument()
    })

    it('renders both the preview and load-into-editor buttons when both handlers are provided', () => {
      render(
        <CheckFeedbackBanner
          passed={false}
          onPreviewCompleteCode={vi.fn()}
          onShowCompleteCode={vi.fn()}
        />
      )
      expect(screen.getByRole('button', { name: /See complete code/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Load complete code/i })).toBeInTheDocument()
    })
  })

  describe('onShowCodeStage (code stage hint)', () => {
    it('does not render the "Move to next stage" button when onShowCodeStage is not provided', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.queryByRole('button', { name: /Move to next stage/i })).not.toBeInTheDocument()
    })

    it('renders the "Move to next stage" button when onShowCodeStage is provided and passed=false', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onShowCodeStage={handler} />)
      expect(screen.getByRole('button', { name: /Move to next stage/i })).toBeInTheDocument()
    })

    it('calls onShowCodeStage when the button is clicked', async () => {
      const user = userEvent.setup()
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={false} onShowCodeStage={handler} />)
      await user.click(screen.getByRole('button', { name: /Move to next stage/i }))
      expect(handler).toHaveBeenCalledOnce()
    })

    it('does not render the "Move to next stage" button when passed=true', () => {
      const handler = vi.fn()
      render(<CheckFeedbackBanner passed={true} onShowCodeStage={handler} />)
      expect(screen.queryByRole('button', { name: /Move to next stage/i })).not.toBeInTheDocument()
    })

    it('shows stage hint prompt text alongside the button', () => {
      const handler = vi.fn()
      render(
        <CheckFeedbackBanner
          passed={false}
          onShowCodeStage={handler}
          stageActionLabel="Show reference"
        />
      )
      expect(screen.getByText(/Want a hint\?/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Show reference/i })).toBeInTheDocument()
    })

    it('asks for confirmation before a replacement-stage action', async () => {
      const user = userEvent.setup()
      const handler = vi.fn()
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
      render(
        <CheckFeedbackBanner
          passed={false}
          onShowCodeStage={handler}
          stageActionLabel="Try guided restart"
          stageActionConfirm="Replace your work?"
        />
      )

      await user.click(screen.getByRole('button', { name: /Try guided restart/i }))

      expect(confirm).toHaveBeenCalledWith('Replace your work?')
      expect(handler).not.toHaveBeenCalled()
      confirm.mockRestore()
    })
  })

  describe('suggestion edge cases', () => {
    it('treats a whitespace-only suggestion as empty and falls back to failureMessage', () => {
      render(<CheckFeedbackBanner passed={false} suggestion="   " />)
      expect(screen.getByText('Not quite, try again!')).toBeInTheDocument()
    })

    it('renders without crashing when passed is undefined', () => {
      render(<CheckFeedbackBanner />)
      expect(screen.getByRole('status')).toBeInTheDocument()
    })
  })

  describe('floating popup behaviour', () => {
    it('dismisses immediately when the close button is clicked', async () => {
      const user = userEvent.setup()
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.getByRole('status')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /dismiss/i }))

      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('auto-dismisses after 45 seconds', () => {
      vi.useFakeTimers()
      try {
        render(<CheckFeedbackBanner passed={false} />)
        expect(screen.getByRole('status')).toBeInTheDocument()

        act(() => {
          vi.advanceTimersByTime(45000)
        })

        expect(screen.queryByRole('status')).not.toBeInTheDocument()
      } finally {
        vi.useRealTimers()
      }
    })

    it('does not auto-dismiss before 45 seconds have passed', () => {
      vi.useFakeTimers()
      try {
        render(<CheckFeedbackBanner passed={false} />)
        act(() => {
          vi.advanceTimersByTime(44000)
        })
        expect(screen.getByRole('status')).toBeInTheDocument()
      } finally {
        vi.useRealTimers()
      }
    })

    it("on fail, with a tutor to ask, '✋ Ask for help' does what the top-bar ✋ Help does", async () => {
      const user = userEvent.setup()
      const onAsk = vi.fn()
      render(
        <HelpRequestContext.Provider value={{ onAsk, requested: false }}>
          <CheckFeedbackBanner passed={false} />
        </HelpRequestContext.Provider>
      )
      expect(screen.queryByText(/Still stuck/i)).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: '✋ Ask for help' }))
      expect(onAsk).toHaveBeenCalledTimes(1)
    })

    it('once asked it says so and a second tap does nothing', async () => {
      const user = userEvent.setup()
      const onAsk = vi.fn()
      render(
        <HelpRequestContext.Provider value={{ onAsk, requested: true }}>
          <CheckFeedbackBanner passed={false} />
        </HelpRequestContext.Provider>
      )
      await user.click(screen.getByRole('button', { name: '✋ Help requested' }))
      expect(onAsk).not.toHaveBeenCalled()
    })

    // By design: the pointer shows only where the top-bar ✋ Help exists (StudentView's
    // HelpRequestProvider). Hosts outside it (solo, Builder preview, the shared-work viewer)
    // show no help line or button, on every module's popup.
    it('with no tutor to ask (solo, Builder preview, shared-work viewer) there is no help line or button', () => {
      render(<CheckFeedbackBanner passed={false} suggestion="Try again" />)
      expect(screen.queryByText(/Still stuck/i)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /help/i })).not.toBeInTheDocument()
    })

    it('the popup still auto-dismisses at 45 seconds with its Ask for help button (unchanged)', () => {
      vi.useFakeTimers()
      try {
        render(
          <HelpRequestContext.Provider value={{ onAsk: vi.fn(), requested: false }}>
            <CheckFeedbackBanner passed={false} />
          </HelpRequestContext.Provider>
        )
        expect(screen.getByRole('button', { name: '✋ Ask for help' })).toBeInTheDocument()
        act(() => {
          vi.advanceTimersByTime(45000)
        })
        expect(screen.queryByRole('button', { name: '✋ Ask for help' })).not.toBeInTheDocument()
      } finally {
        vi.useRealTimers()
      }
    })

    it('does not offer help on pass', () => {
      render(
        <HelpRequestContext.Provider value={{ onAsk: vi.fn(), requested: false }}>
          <CheckFeedbackBanner passed={true} />
        </HelpRequestContext.Provider>
      )
      expect(screen.queryByRole('button', { name: /Ask for help/i })).not.toBeInTheDocument()
    })

    it('uses the corner-anchored popup class so it stays clear of the toolbar and code', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.getByRole('status')).toHaveClass('check-feedback-popup')
    })
  })

  describe('motion', () => {
    it('pops the pass banner in, spins its ✓ once and does not wobble', () => {
      render(<CheckFeedbackBanner passed={true} />)
      expect(screen.getByText('✓')).toHaveClass('motion-spin-once')
      expect(screen.getByRole('status')).toHaveClass('motion-pop-in')
      expect(screen.getByRole('status')).not.toHaveClass('motion-wobble')
    })

    it('wobbles the fail banner and does not spin its icon', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.getByRole('status')).toHaveClass('motion-wobble')
      expect(screen.getByRole('status')).not.toHaveClass('motion-pop-in')
      expect(screen.getByText('!')).not.toHaveClass('motion-spin-once')
    })

    it('replays the wobble on every failed check (a new key remounts the banner)', () => {
      const { rerender } = render(<CheckFeedbackBanner key="fail-1" passed={false} />)
      const first = screen.getByRole('status')
      rerender(<CheckFeedbackBanner key="fail-2" passed={false} />)
      const second = screen.getByRole('status')
      expect(second).not.toBe(first)
      expect(second).toHaveClass('motion-wobble')
    })

    it('centres the banner without a transform, so the wobble cannot move it off-centre', () => {
      render(<CheckFeedbackBanner passed={false} />)
      expect(screen.getByRole('status').style.transform).toBe('')
    })
  })
})

describe('CheckFeedbackBanner hints and motion', () => {
  it("never slides a hint's bullets in (only explainer and information bodies do)", () => {
    const { container } = render(
      <CheckFeedbackBanner passed={false} suggestion={'- Check the brackets\n- Check the quotes'} />
    )
    const items = container.querySelectorAll('li')
    expect(items.length).toBe(2)
    items.forEach((li) => expect(li).not.toHaveClass('motion-slide-in'))
  })
})

describe('CheckFeedbackBanner: a hint the tutor sent', () => {
  it('reads as a note from the tutor, not a failed check', () => {
    render(<CheckFeedbackBanner passed={false} suggestion="Count the sides." fromTutor />)
    expect(screen.getByText('Hint from your tutor')).toBeInTheDocument()
    expect(screen.getByText('💡')).toBeInTheDocument()
    expect(screen.queryByText('!')).not.toBeInTheDocument()
  })

  it('closeIfPassed closes a pass banner (the bonus quest card took its place) and it stays closed', () => {
    const { rerender } = render(<CheckFeedbackBanner passed />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    rerender(<CheckFeedbackBanner passed closeIfPassed />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    rerender(<CheckFeedbackBanner passed />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('closeIfPassed leaves a fail or tutor hint banner alone', () => {
    render(<CheckFeedbackBanner passed={false} closeIfPassed />)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('onPassShownChange reports a pass banner on screen, and its going (x or unmount)', async () => {
    const user = userEvent.setup()
    const onPassShownChange = vi.fn()
    const { unmount } = render(<CheckFeedbackBanner passed onPassShownChange={onPassShownChange} />)
    expect(onPassShownChange).toHaveBeenLastCalledWith(true)
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onPassShownChange).toHaveBeenLastCalledWith(false)
    onPassShownChange.mockClear()
    const again = render(<CheckFeedbackBanner passed onPassShownChange={onPassShownChange} />)
    again.unmount()
    expect(onPassShownChange).toHaveBeenLastCalledWith(false)
    unmount()
  })

  it('onPassShownChange is false for a fail banner', () => {
    const onPassShownChange = vi.fn()
    render(<CheckFeedbackBanner passed={false} onPassShownChange={onPassShownChange} />)
    expect(onPassShownChange).not.toHaveBeenCalledWith(true)
  })

  it('a docked pass (calm screen) stays in view but never holds up the bonus quest card', () => {
    const onPassShownChange = vi.fn()
    render(
      <CheckFeedbackBanner passed docked closeIfPassed onPassShownChange={onPassShownChange} />
    )
    expect(screen.getByText('Correct!')).toBeInTheDocument()
    expect(onPassShownChange).not.toHaveBeenCalledWith(true)
  })
})

it('a clicked stage offer lets go of focus, so Space does not press it again', async () => {
  render(
    <CheckFeedbackBanner passed={false} onShowCodeStage={() => {}} stageActionLabel="Use it" />
  )
  const button = screen.getByRole('button', { name: 'Use it' })
  await userEvent.click(button)
  expect(button).not.toHaveFocus()
})
