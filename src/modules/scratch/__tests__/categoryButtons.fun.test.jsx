import React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('emoji-picker-react', () => ({ default: () => null, EmojiStyle: { NATIVE: 'native' } }))
// The workspace's own measured size (a 1366x768 laptop, unless a test says otherwise).
const size = { width: 1090, height: 660 }
vi.mock('../../../shared/useElementSize', () => ({
  useElementSize: () => [() => {}, { ...size }],
}))
// jsdom measures nothing, so the scroll itself is watched here and tried for real in a browser.
const jumps = vi.hoisted(() => [])
vi.mock('../scratchHighlight.js', async (importOriginal) => ({
  ...(await importOriginal()),
  scrollFlyoutToCategory: (_ws, name, options) => (jumps.push([name, options?.toTop]), true),
}))

import ScratchWorkspace from '../ScratchWorkspace.jsx'
import { calmShortLayout, calmStackedLayout } from '../calm/calmPalette.js'

// jsdom has no canvas 2D context (as lazyInject.test.jsx).
const originalGetContext = HTMLCanvasElement.prototype.getContext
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
})
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext
})
beforeEach(() => {
  jumps.length = 0
  Object.assign(size, { width: 1090, height: 660 })
})

const category = (name, ...types) =>
  `<category name="${name}">${types.map((t) => `<block type="${t}"/>`).join('')}</category>`
const THREE = `<xml>${category('Events', 'event_whenflagclicked')}${category(
  'Motion',
  'motion_movesteps'
)}${category('Looks', 'looks_show')}${category('Sound')}</xml>`
const cat = { id: 'cat', name: 'Cat', type: 'cat', x: 0, y: 0 }

function renderScratch({ toolbox = THREE, calm = {}, task, ...props } = {}) {
  return render(
    <ScratchWorkspace
      task={{ id: 't1', sprites: [cat], toolbox, ...task }}
      initialStates={{}}
      calm={calm && { stacked: false, paletteStartsOpen: true, ...calm }}
      {...props}
    />
  )
}
const group = () => screen.queryByRole('group', { name: 'Block categories' })
const names = () =>
  within(group())
    .getAllByRole('button')
    .map((b) => b.textContent)

describe('Scratch block category buttons', () => {
  it('Fun moment: one tap on Looks and the Looks blocks are there', async () => {
    const user = userEvent.setup()
    renderScratch()
    // Only the categories this task has blocks for, in the palette's own order.
    expect(names()).toEqual(['Events', 'Motion', 'Looks'])
    await waitFor(() => expect(document.querySelector('.blocklyFlyout')).toBeTruthy(), {
      timeout: 20000,
    })
    const looks = screen.getByRole('button', { name: 'Looks' })
    await user.click(looks)
    // (not `at(-1)`: the palette's arrival reveal may land after the tap)
    expect(jumps).toContainEqual(['Looks', true])
    expect(looks).toHaveAttribute('aria-current', 'true')
  }, 40000)

  it('a tap while the palette is closed opens it at that category', async () => {
    const user = userEvent.setup()
    renderScratch({ calm: { paletteStartsOpen: false } })
    const toggle = screen.getByTestId('scratch-palette-toggle')
    await waitFor(() => expect(document.querySelector('.blocklyFlyout')).toBeTruthy(), {
      timeout: 20000,
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(screen.getByRole('button', { name: 'Motion' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(jumps.at(-1)).toEqual(['Motion', true]))
  }, 40000)

  it('a sprite switch keeps the last tapped category and leaves a visible heading alone', async () => {
    const user = userEvent.setup()
    renderScratch({ task: { sprites: [cat, { ...cat, id: 'dog', name: 'Dog' }] } })
    await waitFor(() => expect(document.querySelector('.blocklyFlyout')).toBeTruthy(), {
      timeout: 20000,
    })
    await user.click(screen.getByRole('button', { name: 'Looks' }))
    await new Promise((resolve) => setTimeout(resolve, 200)) // arrival's own reveal is done
    jumps.length = 0
    await user.click(screen.getByRole('button', { name: /Dog/ }))
    // No toTop: the palette only moves if the Looks heading is out of view.
    await waitFor(() => expect(jumps.at(-1)).toEqual(['Looks', false]))
  }, 40000)

  it('the Stage has no Motion button', async () => {
    const user = userEvent.setup()
    renderScratch({ toolbox: undefined, task: { enableStageCode: true } })
    expect(names()).toContain('Motion')
    await user.click(screen.getByRole('button', { name: /^Stage/ }))
    expect(names()).not.toContain('Motion')
  }, 40000)

  it('beside the blocks on a laptop, a row above them on a tablet', () => {
    const { unmount } = renderScratch()
    expect(group()).toHaveAttribute('data-place', 'beside')
    unmount()
    Object.assign(size, { width: 736, height: 900 })
    renderScratch({ calm: { stacked: true, layout: calmStackedLayout(900, { width: 736 }) } })
    expect(group()).toHaveAttribute('data-place', 'above')
  })

  it.each([
    ['one category', { toolbox: `<xml>${category('Motion', 'motion_movesteps')}</xml>` }],
    ['blocks with no categories', { toolbox: '<xml><block type="motion_movesteps"/></xml>' }],
    ['a screen that only watches', { readOnly: true }],
    ['the tutor and Builder editors (not the calm screen)', { calm: null }],
  ])('none for %s', (_, options) => {
    renderScratch(options)
    expect(group()).toBeNull()
  })

  it('none on a phone, sideways or upright', () => {
    Object.assign(size, { width: 812, height: 322 })
    const { unmount } = renderScratch({ calm: { stacked: true, layout: calmShortLayout(322) } })
    expect(group()).toBeNull()
    unmount()
    Object.assign(size, { width: 366, height: 700 })
    renderScratch({ calm: { stacked: true, layout: calmStackedLayout(700, { width: 366 }) } })
    expect(group()).toBeNull()
  })
})
