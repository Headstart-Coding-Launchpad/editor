// The phone Scratch screen (portrait, `phoneLayout`; ScratchWorkspace from StudentWorkspace):
// the block palette is Blockly's own flyout drawn as a bottom sheet under the script, through
// Blockly's plugin hooks (a VerticalFlyout and a MetricsManager subclass), so dragging a block out
// of it is Blockly's own drag. Only a workspace made on a phone gets these classes; desktop,
// tablet and landscape workspaces are made exactly as before.

// The script kept in view above the sheet, and the sheet's share of the screen when there is room.
export const PHONE_SCRIPT_MIN_VISIBLE = 200
const SHEET_SCREEN_SHARE = 0.45
const SHEET_MIN = 150

/**
 * The sheet's height for a blocks area `areaHeight` tall on a screen `viewportHeight` tall: about
 * 45% of the screen, cut so about 200px of script stays visible above it, never under 150px (or
 * 60% of a very short area).
 */
export function phoneSheetHeight(areaHeight, viewportHeight) {
  if (!(areaHeight > 0)) return 0
  const wanted = Math.round((viewportHeight > 0 ? viewportHeight : areaHeight) * SHEET_SCREEN_SHARE)
  const room = areaHeight - PHONE_SCRIPT_MIN_VISIBLE
  const floor = Math.min(SHEET_MIN, Math.round(areaHeight * 0.6))
  return Math.max(floor, Math.min(wanted, room))
}

/**
 * Whether a drag that starts on a block in the sheet pulls the block out (true) or scrolls the
 * sheet (false). The script is above the sheet, so up, sideways and anything between pull the
 * block out; only a mostly downward drag (within 30 degrees of straight down) scrolls back up the
 * list. A drag on the sheet's background always scrolls (Blockly's own rule).
 */
const SCROLL_CONE_DEGREES = 30
export function sheetDragPullsBlock(dx, dy) {
  if (!dx && !dy) return false
  const fromStraightDown = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI - 90)
  return fromStraightDown > SCROLL_CONE_DEGREES
}

const BIG = 1e9
const CORNER = 14

/**
 * The two Blockly plugin classes for a phone workspace. `isSheet()` is read every time, so a
 * workspace made on a phone that is turned on its side goes back to Blockly's own left palette.
 * Returns { flyoutsVerticalToolbox, metricsManager } for Blockly.inject's `plugins`.
 */
export function phoneSheetPlugins(Blockly, { isSheet }) {
  class PhoneSheetFlyout extends Blockly.VerticalFlyout {
    sheetOn() {
      return !!isSheet() && this.targetWorkspace?.getFlyout?.(true) === this
    }
    getX() {
      return this.sheetOn() ? 0 : super.getX()
    }
    getY() {
      if (!this.sheetOn()) return super.getY()
      const area = this.targetWorkspace.getMetricsManager().getSvgMetrics()
      return Math.max(0, area.height - this.height_)
    }
    position() {
      if (!this.sheetOn()) return super.position()
      if (!this.isVisible() || !this.targetWorkspace.isVisible()) return
      const area = this.targetWorkspace.getMetricsManager().getSvgMetrics()
      const height = phoneSheetHeight(area.height, globalThis.innerHeight)
      this.width_ = area.width
      this.height_ = height
      // Rounded top corners, square bottom.
      const w = area.width
      this.svgBackground_?.setAttribute(
        'd',
        `M 0,${CORNER} a ${CORNER},${CORNER} 0 0 1 ${CORNER},-${CORNER} h ${w - 2 * CORNER} ` +
          `a ${CORNER},${CORNER} 0 0 1 ${CORNER},${CORNER} v ${Math.max(0, height - CORNER)} h -${w} z`
      )
      this.positionAt_(w, height, 0, Math.max(0, area.height - height))
    }
    isDragTowardWorkspace(delta) {
      return this.sheetOn()
        ? sheetDragPullsBlock(delta.x, delta.y)
        : super.isDragTowardWorkspace(delta)
    }
    // A block let go over the sheet is thrown away, as over the left palette.
    getClientRect() {
      if (!this.sheetOn()) return super.getClientRect()
      if (!this.svgGroup_ || !this.isVisible()) return null
      const top = this.svgGroup_.getBoundingClientRect().top
      return new Blockly.utils.Rect(top, BIG, -BIG, BIG)
    }
  }

  // The sheet lies over the bottom of the script area: the script keeps the whole width and
  // height (nothing jumps when the sheet opens or closes), as with an auto-closing palette.
  class PhoneSheetMetricsManager extends Blockly.MetricsManager {
    getFlyoutMetrics(own) {
      const metrics = super.getFlyoutMetrics(own)
      return isSheet() ? { ...metrics, width: 0, height: 0 } : metrics
    }
  }

  return { flyoutsVerticalToolbox: PhoneSheetFlyout, metricsManager: PhoneSheetMetricsManager }
}
