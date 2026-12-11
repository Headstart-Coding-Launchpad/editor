// Fun moment (sketch 3 "Scratch portrait", Ryan OK 11 Dec 2026): on a phone held upright the
// child opens the blocks, drags a block into their script while still seeing it, and taps the big
// Run without leaving the Blocks tab. The palette is a sheet under the script and gets out of the
// way once the block is dropped. (The real touch drag is tried in a headless browser; jsdom has no
// layout, so here the drop is Blockly's own drag-end event.)
import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import ScratchWorkspace from '../ScratchWorkspace.jsx'
import { loadBlocklyModules } from '../scratch.js'

// The blocks area of a 390x844 phone: 356 wide, 480 tall (jsdom measures nothing).
const AREA = { width: 356, height: 480 }
const originalGetContext = HTMLCanvasElement.prototype.getContext
const originalOffset = {
  w: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'),
  h: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight'),
}
const originalInnerHeight = window.innerHeight
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function getContext(kind) {
    return kind === '2d'
      ? new Proxy(
          { canvas: this },
          {
            get: (t, p) => (p in t ? t[p] : p === 'measureText' ? () => ({ width: 0 }) : () => {}),
            set: (t, p, v) => ((t[p] = v), true),
          }
        )
      : null
  }
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => AREA.width,
  })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get: () => AREA.height,
  })
  window.innerHeight = 844
})
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffset.w)
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originalOffset.h)
  window.innerHeight = originalInnerHeight
})

const task = { id: 't7', sprites: [{ id: 'cat', name: 'Cat', type: 'cat', x: 0, y: 0 }] }

// The palette: the widest Blockly flyout on show (the trashcan has a hidden one of its own).
function palette(container) {
  return [...container.querySelectorAll('[data-testid="scratch-blocks"] .blocklyFlyout')].find(
    (f) => f.style.display !== 'none' && Number(f.getAttribute('width')) > 0
  )
}

describe('Scratch on a phone held upright', () => {
  it('drags a block in under the script, the palette steps aside, and Run is right there', async () => {
    const onActivity = vi.fn()
    const { container } = render(
      <ScratchWorkspace task={task} initialStates={{}} phoneLayout onActivity={onActivity} />
    )
    await waitFor(() => expect(container.textContent).not.toContain('Getting Scratch ready'), {
      timeout: 30000,
    })

    // On the Blocks tab: the Blocks button (palette open) and a big Run, with the stage hidden.
    const blocksPane = screen.getByTestId('scratch-blocks')
    expect(blocksPane.style.display).not.toBe('none')
    const toggle = screen.getByTestId('scratch-palette-toggle')
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'))
    const run = screen.getByRole('button', { name: 'Run' })
    expect(run.closest('[data-testid="scratch-stage"]')).toBeNull()

    // The palette is a sheet across the bottom, leaving the top of the script in view.
    await waitFor(() => {
      const sheet = palette(container)
      expect(Number(sheet.getAttribute('width'))).toBe(AREA.width)
      expect(sheet.style.transform).toMatch(/translate\(0px,\s*200px\)/)
    })

    // A block dragged out and dropped in the script: Blockly's drag end closes the sheet.
    const { Blockly } = await loadBlocklyModules()
    const ws = Blockly.getMainWorkspace()
    await act(async () => {
      const block = ws.newBlock('motion_movesteps')
      block.initSvg()
      block.render()
      const DragEvent = Blockly.Events.get(Blockly.Events.BLOCK_DRAG)
      Blockly.Events.fire(new DragEvent(block, true, []))
      Blockly.Events.fire(new DragEvent(block, false, []))
      await new Promise((r) => setTimeout(r, 50))
    })
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'))

    // Run from the Blocks tab, without going to the Stage tab.
    fireEvent.click(run)
    expect(onActivity).toHaveBeenCalledWith(expect.objectContaining({ type: 'green_flag' }))
    expect(blocksPane.style.display).not.toBe('none')
  }, 60000)
})
