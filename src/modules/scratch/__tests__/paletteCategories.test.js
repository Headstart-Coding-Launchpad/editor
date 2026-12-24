import { describe, expect, it, vi } from 'vitest'
import {
  categoryButtonsPlace,
  paletteCategories,
  shownCategory,
} from '../calm/paletteCategories.js'
import { scrollFlyoutToCategory } from '../scratchHighlight.js'

// A palette 400 high over 1000 of blocks (so it scrolls to 600), headings at these heights.
function workspaceAt(top, labels = { Events: 10, Motion: 300, Sensing: 700, Variables: 900 }) {
  const scrollbar = { setY: vi.fn() }
  const flyoutWorkspace = {
    scale: 1,
    scrollbar,
    getMetricsManager: () => ({
      getViewMetrics: () => ({ top, height: 400 }),
      getScrollMetrics: () => ({ top: 0, height: 1000 }),
    }),
  }
  const flyout = {
    isVisible: () => true,
    getWorkspace: () => flyoutWorkspace,
    getContents: () =>
      Object.entries(labels).map(([name, y]) => ({
        getElement: () => ({
          isLabel: () => true,
          getButtonText: () => name,
          getPosition: () => ({ y }),
        }),
      })),
  }
  return { getFlyout: () => flyout, scrollbar }
}

describe('jumping to a category', () => {
  it('a button puts a heading that is already in view at the top; a highlight leaves it', () => {
    const ws = workspaceAt(0)
    expect(scrollFlyoutToCategory(ws, 'Motion')).toBe(true)
    expect(ws.scrollbar.setY).not.toHaveBeenCalled()
    expect(scrollFlyoutToCategory(ws, 'Motion', { toTop: true })).toBe(true)
    expect(ws.scrollbar.setY).toHaveBeenCalledWith(292)
  })
})

describe('the marked category', () => {
  it('follows the child scrolling, whatever was tapped before', () => {
    expect(shownCategory(workspaceAt(0), null)).toBe('Events')
    expect(shownCategory(workspaceAt(292), 'Events')).toBe('Motion')
  })

  it('at the end of the list, is the one tapped although it cannot reach the top', () => {
    expect(shownCategory(workspaceAt(600), 'Variables')).toBe('Variables')
    expect(shownCategory(workspaceAt(600), null)).toBe('Motion')
    expect(shownCategory(workspaceAt(590), 'Variables')).toBe('Motion')
    expect(shownCategory(workspaceAt(600), 'Events')).toBe('Motion')
  })

  it('is nothing while the palette is not there', () => {
    expect(shownCategory(null, 'Events')).toBeNull()
  })
})

describe('which categories, and where', () => {
  it('skips empty categories, and a palette with one or none', () => {
    const block = { kind: 'block', type: 'x' }
    const category = (name, ...contents) => ({ kind: 'category', name, contents })
    const toolbox = (...contents) => ({ kind: 'categoryToolbox', contents })
    expect(
      paletteCategories(
        toolbox(category('Events', block), category('Sound'), category('Mine', block))
      )
    ).toEqual([
      { name: 'Events', colour: '#FFBF00' },
      { name: 'Mine', colour: '#6b7280' },
    ])
    expect(paletteCategories(toolbox(category('Events', block), category('Sound')))).toEqual([])
    expect(paletteCategories({ kind: 'flyoutToolbox', contents: [block] })).toEqual([])
    expect(paletteCategories('<xml><broken')).toEqual([])
  })

  it('a numeric Blockly hue (no CSS colour) gets the grey dot, not a black one', () => {
    const block = '<block type="motion_movesteps"/>'
    const xml = `<xml><category name="Mine" colour="160">${block}</category><category name="Yours" colour="#123abc">${block}</category></xml>`
    expect(paletteCategories(xml).map((c) => c.colour)).toEqual(['#6b7280', '#123abc'])
  })

  it('beside on a laptop, above on a tablet, never on a phone or before it is measured', () => {
    const place = (options) => categoryButtonsPlace({ stageWidth: 320, ...options })
    expect(place({ width: 1090 })).toBe('beside')
    expect(place({ width: 772 })).toBe('above')
    expect(place({ width: 736, stacked: true })).toBe('above')
    expect(place({ width: 812, stacked: true, short: true })).toBeNull()
    expect(place({ width: 366, stacked: true })).toBeNull()
    expect(place({ width: 0 })).toBeNull()
  })
})
