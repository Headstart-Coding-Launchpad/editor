import React, { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CalmPaletteToggle, PhoneRunBar, PhoneStageRow } from '../calm/CalmControls.jsx'

// The calm screen's palette state lives in ScratchWorkspace (flyoutCollapsed); this harness
// gives it the same shape: only the Blocks button changes it, so a tap anywhere else (the stage,
// the script, a dropped block) leaves it as it is.
function Harness() {
  const [open, setOpen] = useState(false)
  const [drops, setDrops] = useState(0)
  return (
    <div>
      <CalmPaletteToggle open={open} onToggle={() => setOpen((o) => !o)} />
      <div data-testid="palette" hidden={!open}>
        <button type="button" onClick={() => setDrops((n) => n + 1)}>
          drop a block
        </button>
      </div>
      <canvas data-testid="stage" />
      <div data-testid="script">drops: {drops}</div>
    </div>
  )
}

describe('the Blocks button (calm Scratch palette)', () => {
  it('starts closed, opens with one tap, and stays open across several drops and taps on the stage or script', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const blocks = screen.getByRole('button', { name: /Blocks/ })
    expect(blocks).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('palette')).not.toBeVisible()

    await user.click(blocks)
    expect(blocks).toHaveAttribute('aria-expanded', 'true')
    for (let i = 0; i < 3; i++)
      await user.click(screen.getByRole('button', { name: 'drop a block' }))
    await user.click(screen.getByTestId('stage'))
    await user.click(screen.getByTestId('script'))
    expect(screen.getByTestId('palette')).toBeVisible()
    expect(screen.getByTestId('script')).toHaveTextContent('drops: 3')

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

describe('the phone layout controls', () => {
  it('PhoneRunBar: one big Run (the green flag target) and a Stop', async () => {
    const onRun = vi.fn()
    const onStop = vi.fn()
    render(<PhoneRunBar onRun={onRun} onStop={onStop} />)
    const run = screen.getByRole('button', { name: 'Run' })
    expect(run).toHaveAttribute('data-highlight-target', 'green_flag')
    await userEvent.click(run)
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onRun).toHaveBeenCalledTimes(1)
    expect(onStop).toHaveBeenCalledTimes(1)
  })

  it('PhoneStageRow: Reset Stage and Enlarge are quiet text buttons that still work', async () => {
    const onResetStage = vi.fn()
    const onEnlarge = vi.fn()
    render(<PhoneStageRow onResetStage={onResetStage} onEnlarge={onEnlarge} />)
    const reset = screen.getByRole('button', { name: /Reset Stage/ })
    expect(reset.style.background).toBe('transparent')
    await userEvent.click(reset)
    await userEvent.click(screen.getByTestId('scratch-enlarge'))
    expect(onResetStage).toHaveBeenCalledTimes(1)
    expect(onEnlarge).toHaveBeenCalledTimes(1)
  })
})
