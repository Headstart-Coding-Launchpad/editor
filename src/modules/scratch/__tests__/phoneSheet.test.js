import { describe, expect, it } from 'vitest'
import {
  PHONE_SCRIPT_MIN_VISIBLE,
  phoneSheetHeight,
  phoneSheetPlugins,
  sheetDragPullsBlock,
} from '../phoneSheet.js'

describe('phoneSheetHeight', () => {
  it('is about 45% of the screen when the blocks area has room for it and 200px of script', () => {
    expect(phoneSheetHeight(800, 844)).toBe(380)
  })
  it('keeps about 200px of script visible above it', () => {
    expect(phoneSheetHeight(419, 844)).toBe(419 - PHONE_SCRIPT_MIN_VISIBLE)
  })
  it('never goes under 150px, or 60% of a very short area', () => {
    expect(phoneSheetHeight(300, 844)).toBe(150)
    expect(phoneSheetHeight(200, 844)).toBe(120)
  })
  it('is nothing before the area is measured', () => {
    expect(phoneSheetHeight(0, 844)).toBe(0)
  })
})

describe('sheetDragPullsBlock', () => {
  it('pulls the block out when dragged up, sideways or up and across', () => {
    expect(sheetDragPullsBlock(0, -10)).toBe(true)
    expect(sheetDragPullsBlock(10, 0)).toBe(true)
    expect(sheetDragPullsBlock(-10, 0)).toBe(true)
    expect(sheetDragPullsBlock(8, -8)).toBe(true)
    // Down and well across still pulls.
    expect(sheetDragPullsBlock(10, 8)).toBe(true)
  })
  it('scrolls the sheet when dragged (mostly) straight down', () => {
    expect(sheetDragPullsBlock(0, 10)).toBe(false)
    expect(sheetDragPullsBlock(3, 10)).toBe(false)
    expect(sheetDragPullsBlock(-3, 10)).toBe(false)
  })
  it('does not pull on no movement', () => {
    expect(sheetDragPullsBlock(0, 0)).toBe(false)
  })
})

// Stand-ins for Blockly's own classes: they record which method answered.
class FakeFlyout {
  constructor() {
    this.width_ = 300
    this.height_ = 0
    this.visible = true
    this.at = null
    this.svgBackground_ = { setAttribute: (k, v) => (this.path = v) }
    this.svgGroup_ = { getBoundingClientRect: () => ({ top: 616 }) }
  }
  isVisible() {
    return this.visible
  }
  getX() {
    return 'base-x'
  }
  getY() {
    return 'base-y'
  }
  position() {
    this.at = 'base'
  }
  positionAt_(w, h, x, y) {
    this.at = { w, h, x, y }
  }
  isDragTowardWorkspace() {
    return 'base-drag'
  }
  getClientRect() {
    return 'base-rect'
  }
}
class FakeMetrics {
  getFlyoutMetrics() {
    return { width: 300, height: 480, position: 0 }
  }
}
class FakeRect {
  constructor(top, bottom, left, right) {
    Object.assign(this, { top, bottom, left, right })
  }
}
const FakeBlockly = {
  VerticalFlyout: FakeFlyout,
  MetricsManager: FakeMetrics,
  utils: { Rect: FakeRect },
}

function makeFlyout(sheet) {
  const plugins = phoneSheetPlugins(FakeBlockly, { isSheet: () => sheet.on })
  const flyout = new plugins.flyoutsVerticalToolbox()
  flyout.targetWorkspace = {
    isVisible: () => true,
    getFlyout: () => flyout,
    getMetricsManager: () => ({ getSvgMetrics: () => ({ width: 356, height: 419 }) }),
  }
  return { plugins, flyout }
}

describe('phoneSheetPlugins', () => {
  it('draws the palette across the bottom of the blocks area on a phone', () => {
    const sheet = { on: true }
    const { flyout } = makeFlyout(sheet)
    flyout.position()
    const h = phoneSheetHeight(419, globalThis.innerHeight)
    expect(flyout.at).toEqual({ w: 356, h, x: 0, y: 419 - h })
    expect(flyout.getX()).toBe(0)
    expect(flyout.getY()).toBe(419 - h)
    expect(flyout.path).toMatch(/^M 0,14 /)
  })

  it('throws away only blocks let go over the sheet', () => {
    const { flyout } = makeFlyout({ on: true })
    const rect = flyout.getClientRect()
    expect(rect.top).toBe(616)
    expect(rect.left).toBeLessThan(-1e6)
    expect(rect.right).toBeGreaterThan(1e6)
  })

  it('lets the script keep the whole area (the sheet lies over it)', () => {
    const sheet = { on: true }
    const { plugins } = makeFlyout(sheet)
    const metrics = new plugins.metricsManager()
    expect(metrics.getFlyoutMetrics()).toMatchObject({ width: 0, height: 0 })
    sheet.on = false
    expect(metrics.getFlyoutMetrics()).toMatchObject({ width: 300, height: 480 })
  })

  it("is Blockly's own left palette again once the phone is turned on its side", () => {
    const sheet = { on: false }
    const { flyout } = makeFlyout(sheet)
    flyout.position()
    expect(flyout.at).toBe('base')
    expect(flyout.getX()).toBe('base-x')
    expect(flyout.getY()).toBe('base-y')
    expect(flyout.isDragTowardWorkspace({ x: 0, y: -10 })).toBe('base-drag')
    expect(flyout.getClientRect()).toBe('base-rect')
  })

  it('leaves a hidden sheet alone', () => {
    const { flyout } = makeFlyout({ on: true })
    flyout.visible = false
    flyout.position()
    expect(flyout.at).toBeNull()
    expect(flyout.getClientRect()).toBeNull()
  })
})
