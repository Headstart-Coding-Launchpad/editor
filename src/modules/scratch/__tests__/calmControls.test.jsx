import React, { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { CalmPaletteToggle } from '../calm/CalmControls.jsx'

// The calm screen's palette state lives in ScratchWorkspace (flyoutCollapsed); this harness
// gives it the same shape: a tap anywhere else (the stage, the script, a click on a block) leaves it
// as it is. A block dragged out of the list and dropped does tuck it away (landedFromPalette,
// calmPalette.test.js; the real drags are in e2e/scratch-room.spec.js).
function Harness() {
  const [open, setOpen] = useState(false)
  const [clicks, setClicks] = useState(0)
  return (
    <div>
      <CalmPaletteToggle open={open} onToggle={() => setOpen((o) => !o)} />
      <div data-testid="palette" hidden={!open}>
        <button type="button" onClick={() => setClicks((n) => n + 1)}>
          click a block
        </button>
      </div>
      <canvas data-testid="stage" />
      <div data-testid="script">clicks: {clicks}</div>
    </div>
  )
}

describe('the Blocks button (calm Scratch palette)', () => {
  it('starts closed, opens with one tap, and stays open across clicks on blocks and taps on the stage or script', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const blocks = screen.getByRole('button', { name: /Blocks/ })
    expect(blocks).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('palette')).not.toBeVisible()

    await user.click(blocks)
    expect(blocks).toHaveAttribute('aria-expanded', 'true')
    for (let i = 0; i < 3; i++)
      await user.click(screen.getByRole('button', { name: 'click a block' }))
    await user.click(screen.getByTestId('stage'))
    await user.click(screen.getByTestId('script'))
    expect(screen.getByTestId('palette')).toBeVisible()
    expect(screen.getByTestId('script')).toHaveTextContent('clicks: 3')

    await user.click(blocks)
    expect(blocks).toHaveAttribute('aria-expanded', 'false')
  })

  it('says Blocks with a brick, is at least 44px tall and carries the test id', () => {
    render(<CalmPaletteToggle open={false} onToggle={() => {}} />)
    const blocks = screen.getByTestId('scratch-palette-toggle')
    expect(blocks).toHaveTextContent('🧱')
    expect(blocks).toHaveTextContent('Blocks')
    expect(parseInt(blocks.style.minHeight, 10)).toBeGreaterThanOrEqual(44)
  })

  it('points a tutor’s category highlight at itself while the palette is closed', () => {
    const { rerender } = render(<CalmPaletteToggle open={false} onToggle={() => {}} />)
    expect(screen.getByTestId('scratch-palette-toggle')).toHaveAttribute(
      'data-highlight-reveal',
      'category'
    )
    rerender(<CalmPaletteToggle open onToggle={() => {}} />)
    expect(screen.getByTestId('scratch-palette-toggle')).not.toHaveAttribute(
      'data-highlight-reveal'
    )
  })
})
