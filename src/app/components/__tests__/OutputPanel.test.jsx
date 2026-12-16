import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OutputPanel, { outputPlaceholder, outputStatus, splitEmojiRuns } from '../OutputPanel'

describe('OutputPanel input prompt focus', () => {
  it('focuses the input when a non-collapsible output panel shows a prompt', () => {
    render(
      <OutputPanel output="Name?" inputPrompt="Name?" onInputSubmit={vi.fn()} collapsible={false} />
    )

    expect(screen.getByPlaceholderText('Type your input…')).toHaveFocus()
  })

  it('focuses the input when an expanded collapsible output panel shows a prompt', async () => {
    const user = userEvent.setup()

    render(
      <OutputPanel
        output="Name?"
        inputPrompt="Name?"
        onInputSubmit={vi.fn()}
        collapsible
        defaultCollapsed
      />
    )

    await user.click(screen.getByText('Output'))

    expect(screen.getByPlaceholderText('Type your input…')).toHaveFocus()
  })

  it('submits the typed value when the submit button is tapped, not just on Enter', async () => {
    const user = userEvent.setup()
    const onInputSubmit = vi.fn()

    render(
      <OutputPanel
        output="Name?"
        inputPrompt="Name?"
        onInputSubmit={onInputSubmit}
        collapsible={false}
      />
    )

    await user.type(screen.getByPlaceholderText('Type your input…'), 'Jamie')
    await user.click(screen.getByRole('button', { name: 'Submit input' }))

    expect(onInputSubmit).toHaveBeenCalledWith('Jamie')
  })

  it('still submits on Enter (the button supplements it, does not replace it)', async () => {
    const user = userEvent.setup()
    const onInputSubmit = vi.fn()

    render(
      <OutputPanel
        output="Name?"
        inputPrompt="Name?"
        onInputSubmit={onInputSubmit}
        collapsible={false}
      />
    )

    await user.type(screen.getByPlaceholderText('Type your input…'), 'Jamie{Enter}')

    expect(onInputSubmit).toHaveBeenCalledWith('Jamie')
  })

  it('calls onInputChange with each keystroke, alongside local state', async () => {
    const user = userEvent.setup()
    const onInputChange = vi.fn()

    render(
      <OutputPanel
        output="Name?"
        inputPrompt="Name?"
        onInputSubmit={vi.fn()}
        onInputChange={onInputChange}
        collapsible={false}
      />
    )

    await user.type(screen.getByPlaceholderText('Type your input…'), 'Jo')

    expect(onInputChange).toHaveBeenCalledWith('J')
    expect(onInputChange).toHaveBeenLastCalledWith('Jo')
  })

  describe('inputReadOnly mirror mode', () => {
    it('shows the mirrored value as plain text, not an editable input', () => {
      render(
        <OutputPanel
          output="Name?"
          inputPrompt="Name?"
          inputReadOnly
          mirroredInputValue="Jam"
          collapsible={false}
        />
      )

      expect(screen.getByText('Jam')).toBeInTheDocument()
      expect(screen.queryByPlaceholderText('Type your input…')).not.toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })

    it('updates as the mirrored value changes across renders', () => {
      const { rerender } = render(
        <OutputPanel
          output="Name?"
          inputPrompt="Name?"
          inputReadOnly
          mirroredInputValue="Ja"
          collapsible={false}
        />
      )
      expect(screen.getByText('Ja')).toBeInTheDocument()

      rerender(
        <OutputPanel
          output="Name?"
          inputPrompt="Name?"
          inputReadOnly
          mirroredInputValue="Jamie"
          collapsible={false}
        />
      )
      expect(screen.getByText('Jamie')).toBeInTheDocument()
    })
  })

  it('can stay closed while running and only open when output arrives', async () => {
    const { rerender } = render(
      <OutputPanel title="Console" running={false} openOnRun={false} openOnOutput />
    )

    rerender(<OutputPanel title="Console" running openOnRun={false} openOnOutput />)
    expect(screen.getByText('Show')).toBeInTheDocument()

    rerender(
      <OutputPanel
        title="Console"
        running
        openOnRun={false}
        openOnOutput
        output="Hello from the game\n"
      />
    )
    await waitFor(() => expect(screen.getByText('Hide')).toBeInTheDocument())
  })

  it('opens for an input() prompt that arrives before any output when openOnOutput is set', async () => {
    const { rerender } = render(<OutputPanel title="Console" openOnOutput inputReadOnly />)
    expect(screen.getByText('Show')).toBeInTheDocument()

    rerender(<OutputPanel title="Console" openOnOutput inputReadOnly inputPrompt="Name? " />)
    await waitFor(() => expect(screen.getByText('Hide')).toBeInTheDocument())
  })
})

describe('splitEmojiRuns', () => {
  it('returns a single plain run for text with no emoji', () => {
    expect(splitEmojiRuns('hello world')).toEqual([{ text: 'hello world', emoji: false }])
  })

  it('splits emoji into their own run, keeping surrounding text intact', () => {
    expect(splitEmojiRuns('score: 🎉 nice')).toEqual([
      { text: 'score: ', emoji: false },
      { text: '🎉', emoji: true },
      { text: ' nice', emoji: false },
    ])
  })

  it('keeps a multi-codepoint ZWJ emoji sequence as one run', () => {
    const family = '👨‍👩‍👧‍👦' // adult+adult+child+child joined by ZWJ
    expect(splitEmojiRuns(family)).toEqual([{ text: family, emoji: true }])
  })

  it('groups consecutive emoji into a single run', () => {
    expect(splitEmojiRuns('🎉🎊')).toEqual([{ text: '🎉🎊', emoji: true }])
  })

  it('returns a single empty plain run for empty text', () => {
    expect(splitEmojiRuns('')).toEqual([{ text: '', emoji: false }])
  })
})

describe('OutputPanel status and placeholder', () => {
  it('says "Waiting for your answer" (not "Not run") while input() waits', () => {
    render(
      <OutputPanel
        output="What is your favourite animal?"
        inputPrompt="What is your favourite animal?"
        running
        onInputSubmit={vi.fn()}
        collapsible={false}
      />
    )
    expect(screen.getByText('Waiting for your answer')).toBeInTheDocument()
    expect(screen.queryByText(/Not run/)).not.toBeInTheDocument()
  })

  it('never shows "Run your code to see output here" under "Ran OK"', () => {
    render(<OutputPanel output="" runStatus="success" collapsible={false} />)
    expect(screen.getByText('Ran OK')).toBeInTheDocument()
    expect(screen.queryByText('Run your code to see output here.')).not.toBeInTheDocument()
    expect(screen.getByText("Your code ran. It didn't print anything.")).toBeInTheDocument()
  })

  it('invites a first run before anything has run', () => {
    render(<OutputPanel output="" collapsible={false} />)
    expect(screen.getByText('Not run yet')).toBeInTheDocument()
    expect(screen.getByText('Run your code to see output here.')).toBeInTheDocument()
  })

  it('maps each state to a label', () => {
    expect(outputStatus({ running: true }).label).toBe('Running…')
    expect(outputStatus({ runStatus: 'error' }).label).toBe('Error')
    expect(outputStatus({ runStatus: 'success', waitingForInput: true }).label).toBe(
      'Waiting for your answer'
    )
    expect(outputStatus({ waitingForInput: true, mirror: true }).label).toBe(
      'Waiting for an answer'
    )
    expect(outputPlaceholder({ running: true })).toBeNull()
  })

  it('says nothing under a picture the Stage drew, but still explains a silent run without one', () => {
    expect(outputPlaceholder({ runStatus: 'success', drew: true })).toBeNull()
    expect(outputPlaceholder({ runStatus: 'success' })).toMatch(/didn't print anything/)
  })

  // Ryan 16 Dec (sketch "error flow"): Python's own error first, then one question; the
  // readable card and clue ladder only when the child says yes.
  it("shows Python's own error, asks first, and opens the help under it on yes", async () => {
    const user = userEvent.setup()
    const props = {
      runStatus: 'error',
      errorHelp: true,
      code: 'print("Hello!")\npritn("hi")',
      collapsible: false,
    }
    const { rerender } = render(
      <OutputPanel
        {...props}
        output={"Hello!\nLine 2: NameError: name 'pritn' is not defined. Did you mean: 'print'?"}
      />
    )
    // The question waits until the error has been typed out in full.
    expect(await screen.findByText('Want some help with this?')).toBeInTheDocument()
    expect(screen.getByTestId('output-panel')).toHaveTextContent(
      /Hello! Line 2: NameError: name 'pritn' is not defined.*Want some help with this\?/
    )
    expect(screen.queryByTestId('error-help')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /What Python said/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Yes, help me' }))
    expect(screen.getByTestId('error-help')).toHaveTextContent(/pritn/)
    expect(screen.getByRole('button', { name: 'Give me a clue' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Yes, help me' })).not.toBeInTheDocument()
    expect(screen.getByText(/NameError: name 'pritn'/)).toBeInTheDocument()
    expect(screen.getByTestId('output-panel')).toHaveClass('output-help-scroll')

    // The next crash asks again.
    rerender(<OutputPanel {...props} output={"Line 2: NameError: name 'x' is not defined"} />)
    expect(await screen.findByRole('button', { name: 'Yes, help me' })).toBeInTheDocument()
    expect(screen.queryByTestId('error-help')).not.toBeInTheDocument()
  })

  // Review 16 Dec: the same error again (a re-run) asks again; it never reopens the help and
  // pulls focus from the editor to the clue button.
  it('asks again when the same error comes back from a new run', async () => {
    const output = "Line 1: NameError: name 'x' is not defined"
    const props = { output, runStatus: 'error', errorHelp: true, collapsible: false }
    const { rerender } = render(<OutputPanel {...props} typewriter={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes, help me' }))
    expect(screen.getByTestId('error-help')).toBeInTheDocument()
    rerender(<OutputPanel {...props} typewriter={false} running />)
    rerender(<OutputPanel {...props} typewriter={false} />)
    expect(screen.getByRole('button', { name: 'Yes, help me' })).toBeInTheDocument()
    expect(screen.queryByTestId('error-help')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give me a clue' })).toBeNull()
  })

  // Review 16 Dec: a hidden tab (display: none) has no height; scroll once it is shown.
  it('scrolls the question into view only while the panel is shown', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(500)
    const props = {
      output: "Line 1: NameError: name 'x' is not defined",
      runStatus: 'error',
      errorHelp: true,
      collapsible: false,
      typewriter: false,
    }
    const { rerender } = render(<OutputPanel {...props} shown={false} />)
    const panel = screen.getByTestId('output-panel')
    expect(panel.scrollTop).toBe(0)
    rerender(<OutputPanel {...props} shown />)
    expect(panel.scrollTop).toBe(500)
    height.mockRestore()
  })

  it('shows an error it cannot explain as today, with no question', async () => {
    render(
      <OutputPanel output="Line 1: OSError: odd" runStatus="error" errorHelp collapsible={false} />
    )
    expect(await screen.findByText(/OSError: odd/)).toBeInTheDocument()
    expect(screen.queryByText('Want some help with this?')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Yes, help me' })).not.toBeInTheDocument()
  })
})

describe('OutputPanel typewriter switch', () => {
  it('keeps the shown output when typing is turned on later (no blank flash)', () => {
    const { rerender } = render(
      <OutputPanel output="saved text" typewriter={false} collapsible={false} />
    )
    expect(screen.getByText('saved text')).toBeInTheDocument()
    rerender(<OutputPanel output="saved text" typewriter collapsible={false} />)
    expect(screen.getByText('saved text')).toBeInTheDocument()
  })

  it('types only what arrives after typing is turned on', async () => {
    const { rerender } = render(
      <OutputPanel output="saved" typewriter={false} collapsible={false} />
    )
    rerender(<OutputPanel output="saved and more" typewriter collapsible={false} />)
    expect(screen.queryByText('saved and more')).toBeNull()
    expect(await screen.findByText('saved and more')).toBeInTheDocument()
  })
})
