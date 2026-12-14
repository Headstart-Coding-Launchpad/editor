import React from 'react'
import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ExplainerPanel from '../../../app/components/ExplainerPanel.jsx'
import {
  calmShortLayout,
  installPaletteSwipeScroll,
  VARIABLE_MONITORS,
} from '../calm/calmPalette.js'

// The Scratch screen fixes from the 14 Dec scroll audit (the parts jsdom can express; each was
// also checked in a real browser with touch).

// A stand-in for Blockly's Gesture: its own updateIsDragging always drags the block out.
function makeGesture({ pointerType = 'touch', towardWorkspace = false, scrollable = true } = {}) {
  const Gesture = class {}
  const dragBlock = vi.fn()
  Gesture.prototype.updateIsDragging = dragBlock
  installPaletteSwipeScroll(Gesture)
  installPaletteSwipeScroll(Gesture)
  const gesture = new Gesture()
  gesture.targetBlock = { isInFlyout: true }
  gesture.flyout = {
    isScrollable: () => scrollable,
    isDragTowardWorkspace: () => towardWorkspace,
  }
  gesture.mostRecentEvent = { pointerType }
  gesture.currentDragDeltaXY = { x: 0, y: -20 }
  gesture.updateIsDraggingWorkspace = vi.fn()
  return { gesture, dragBlock }
}

describe('palette: a finger swipe that starts on a block', () => {
  it('along the list scrolls it instead of pulling the block out', () => {
    const { gesture, dragBlock } = makeGesture()
    gesture.updateIsDragging({})
    expect(gesture.updateIsDraggingWorkspace).toHaveBeenCalledTimes(1)
    expect(gesture.calledUpdateIsDragging).toBe(true)
    expect(dragBlock).not.toHaveBeenCalled()
  })

  it.each([
    ['sideways to the workspace', { towardWorkspace: true }],
    ['with a mouse', { pointerType: 'mouse' }],
    ['on a list with nothing to scroll', { scrollable: false }],
  ])('%s still drags the block, once', (_, options) => {
    const { gesture, dragBlock } = makeGesture(options)
    gesture.updateIsDragging({})
    expect(dragBlock).toHaveBeenCalledTimes(1)
    expect(gesture.updateIsDraggingWorkspace).not.toHaveBeenCalled()
  })

  it('patches methods the installed Blockly still has', async () => {
    const Blockly = await import('blockly')
    const proto = Blockly.Gesture.prototype
    expect(typeof proto.updateIsDragging).toBe('function')
    expect(typeof proto.updateIsDraggingWorkspace).toBe('function')
  }, 30000)
})

describe('the task card and its hint', () => {
  it('a folded card shows its whole hint; open, the text keeps a line above it', () => {
    const { container } = render(
      <ExplainerPanel title="Build" content="Steps" fill footer={<p>The hint</p>} />
    )
    const footer = container.querySelector('[data-explainer-footer]')
    expect(footer.style.maxHeight).toBe('')
    expect(footer.style.flexShrink).toBe('1')
    const shell = container.querySelector('[data-explainer-content]').parentElement
    expect(shell.style.minHeight).toBe('38px')
    screen.getByRole('button', { name: /Build/ }).click()
    expect(screen.getByText('The hint')).toBeInTheDocument()
  })

  it('a sideways phone gives the card nearly half the height, the blocks the rest', () => {
    expect(calmShortLayout(330)).toEqual({
      asideMaxHeight: 158,
      blocksMinHeight: 162,
      short: true,
    })
  })
})

describe('the stage column', () => {
  const source = readFileSync('src/modules/scratch/ScratchWorkspace.jsx', 'utf8')
  const css = readFileSync('src/index.css', 'utf8')

  it('wraps the variable readouts inside the stage', () => {
    expect(VARIABLE_MONITORS).toMatchObject({ top: 6, bottom: 6, flexWrap: 'wrap' })
    expect(source).toContain('variableMonitors: VARIABLE_MONITORS')
  })

  it('makes room for a mouse screen’s scrollbar, so the stage never scrolls sideways', () => {
    expect(source).toContain('var(--scratch-gutter, 0px)')
    expect(css).toMatch(/pointer: fine[\s\S]{0,200}scrollbar-gutter: stable/)
  })
})
