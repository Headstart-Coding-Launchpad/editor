import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ErrorHelp from '../ErrorHelp'
import OutputPanel from '../OutputPanel'

describe('ErrorHelp', () => {
  it('says what went wrong and opens the ladder one rung at a time, fix last', () => {
    render(
      <ErrorHelp output="Line 1: SyntaxError: invalid syntax" code={'for i in range 4:\n  x'} />
    )
    expect(screen.getByTestId('error-help')).toHaveTextContent('range needs brackets')
    expect(screen.queryByTestId('error-help-rung-0')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Give me a clue' }))
    expect(screen.getByTestId('error-help-rung-0')).toHaveTextContent('Where to look')
    fireEvent.click(screen.getByRole('button', { name: 'Another clue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Another clue' }))
    expect(screen.queryByTestId('error-help-rung-3')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show me the fix' }))
    expect(screen.getByTestId('error-help-rung-3')).toHaveTextContent('range(4)')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('renders nothing for an error it has no help for', () => {
    const { container } = render(<ErrorHelp output="Line 1: OSError: odd" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows in the output panel only when asked, on a crashed run', () => {
    const props = {
      output: "Line 2: NameError: name 'x' is not defined",
      runStatus: 'error',
      collapsible: false,
    }
    const { rerender } = render(<OutputPanel {...props} typewriter={false} />)
    expect(screen.queryByRole('button', { name: 'Yes, help me' })).not.toBeInTheDocument()
    rerender(<OutputPanel {...props} typewriter={false} errorHelp />)
    fireEvent.click(screen.getByRole('button', { name: 'Yes, help me' }))
    expect(screen.getByTestId('error-help')).toHaveTextContent("Python doesn't know the name x")
    rerender(<OutputPanel {...props} typewriter={false} errorHelp runStatus="success" />)
    expect(screen.queryByTestId('error-help')).not.toBeInTheDocument()
  })

  // Ryan 16 Dec: "Hint in the output cannot scroll". The panel has a fixed height and clips.
  it('makes the panel scroll while the help shows, so a long ladder stays reachable', async () => {
    render(
      <OutputPanel
        output="Line 2: NameError: name 'x' is not defined"
        runStatus="error"
        collapsible={false}
        errorHelp
      />
    )
    // jsdom has no layout or stylesheet: the .output-help-scroll rule in index.css does the
    // scrolling (checked in a real browser).
    await screen.findByRole('button', { name: 'Yes, help me' })
    expect(screen.getByTestId('output-panel')).toHaveClass('output-help-scroll')
  })
})
