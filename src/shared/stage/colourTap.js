// The colour tap (Python Stage, Ryan's sketch OK 1 Dec 2026): which grid() square is under the
// pointer, and what to say about it. Pure. ColourTapSquare.jsx shows it.
//
// A square is only found when nothing drawn after its grid covers any part of it, so the pop-up
// is never wrong about what is visible. Its value is said as Python would compare it, from the
// grid's `written` (./commands.js): a name as written ("orange"), a hex code with the CSS name it
// is only close to (`== "burlywood"` will not match), a palette number. A grid with no `written`
// (results saved before 1 Dec 2026) or a mark of WRITTEN_UNKNOWN shows the colour code only.
import { WRITTEN_SAME, WRITTEN_UNKNOWN, visibleCommands } from './commands.js'
import { nearestCssName } from './colours.js'
import { outlineOf, outlineWidthOf, isFilledShape, shapeReach } from './geometry.js'

function gridCellAt(command, x, y) {
  const size = Number(command.cell)
  if (!(size > 0)) return null
  const col = Math.floor((x - command.x) / size)
  const row = Math.floor((y - command.y) / size)
  const index = command.cells?.[row]?.[col]
  return col >= 0 && row >= 0 && index >= 0 && command.colours?.[index] ? { row, col, index } : null
}

// Whether box b (x, y, size) overlaps the box `half` either side of (cx, cy) (or halfW × halfH).
function nearBox(b, cx, cy, halfW, halfH = halfW) {
  return (
    cx - halfW < b.x + b.size && cx + halfW > b.x && cy - halfH < b.y + b.size && cy + halfH > b.y
  )
}

// Whether a later grid draws any cell overlapping box b.
function gridOverlaps(command, b) {
  const size = Number(command.cell)
  if (!(size > 0)) return false
  const cols = [Math.floor((b.x - command.x) / size), Math.ceil((b.x + b.size - command.x) / size)]
  const rows = [Math.floor((b.y - command.y) / size), Math.ceil((b.y + b.size - command.y) / size)]
  for (let row = Math.max(0, rows[0]); row < rows[1]; row++) {
    for (let col = Math.max(0, cols[0]); col < cols[1]; col++) {
      if (command.cells?.[row]?.[col] >= 0) return true
    }
  }
  return false
}

/**
 * Whether a command may draw anything over box b (x, y, size): generous boxes round shapes,
 * lines, text and emoji (as the canvas may draw them), so a square is never said to show when
 * part of it is covered. Unknown kinds (background, a chart) cover everything.
 */
function overlaps(command, b) {
  const AA = 0.5
  if (isFilledShape(command)) {
    const edge = outlineOf(command) ? outlineWidthOf(command) / 2 : 0
    return nearBox(b, command.x, command.y, shapeReach(command) + edge + AA)
  }
  switch (command.type) {
    case 'grid':
      return gridOverlaps(command, b)
    case 'line': {
      const half = Math.max((Number(command.width) || 2) / 2, 0.5) + AA
      const [x1, x2] = [Math.min(command.x1, command.x2), Math.max(command.x1, command.x2)]
      const [y1, y2] = [Math.min(command.y1, command.y2), Math.max(command.y1, command.y2)]
      return nearBox(b, (x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) / 2 + half, (y2 - y1) / 2 + half)
    }
    case 'text':
    case 'stamp': {
      const size = Number(command.size) || (command.type === 'stamp' ? 32 : 16)
      const chars = command.type === 'stamp' ? 1.3 : Array.from(String(command.text ?? '')).length
      const halfW = (size * 0.65 * chars) / 2 + size * 0.2
      const halfH = size * 0.75
      const reach = command.angle ? Math.hypot(halfW, halfH) : null
      return nearBox(b, command.x, command.y, reach ?? halfW, reach ?? halfH)
    }
    case 'beat':
    case 'beat_stop':
      return false
    default:
      return true
  }
}

/**
 * The grid square showing at stage point (x, y) (0–400), or null: `{ at, row, col, hex, said,
 * name, wrap, box: { x, y, size } }`, `at` the grid's place in the visible commands and `said`
 * its `written` entry (undefined for an older result). The top grid with a square there counts;
 * if anything drawn after it overlaps that square, there is none.
 */
export function colourSquareAt(commands, x, y) {
  const list = visibleCommands(commands).filter((c) => c && typeof c === 'object')
  for (let i = list.length - 1; i >= 0; i--) {
    const command = list[i]
    const cell = command.type === 'grid' ? gridCellAt(command, x, y) : null
    if (!cell) continue
    const size = Number(command.cell)
    const box = { x: command.x + cell.col * size, y: command.y + cell.row * size, size }
    if (list.slice(i + 1).some((later) => overlaps(later, box))) return null
    return {
      at: i,
      row: cell.row,
      col: cell.col,
      hex: command.colours[cell.index],
      said: Array.isArray(command.written) ? command.written[cell.index] : undefined,
      name: typeof command.name === 'string' && command.name ? command.name : null,
      wrap: Number(command.wrap) > 0 ? Number(command.wrap) : null,
      box,
    }
  }
  return null
}

const HEX_TEXT = /^\s*#([0-9a-f]{3}|[0-9a-f]{6})\s*$/i

/**
 * What the pop-up says about a square: `{ value, code, close, noMatch, where, rowCol }`, each
 * a string or null. `value` is the value as Python compares it ('"orange"', '3', 'True'); `code`
 * the colour code when that value isn't known; `close` / `noMatch` only for a hex value.
 */
export function describeColourSquare(square) {
  const { said, hex, row, col, name, wrap } = square
  let value = null
  let hexValue = false
  if (said === WRITTEN_SAME) {
    value = JSON.stringify(hex)
    hexValue = true
  } else if (typeof said === 'string' && said !== WRITTEN_UNKNOWN) {
    value = JSON.stringify(said)
    hexValue = HEX_TEXT.test(said)
  } else if (typeof said === 'number' && Number.isFinite(said)) {
    value = String(said)
  } else if (typeof said === 'boolean') {
    value = said ? 'True' : 'False'
  }
  const near = hexValue ? nearestCssName(hex) : null
  const index = wrap ? row * wrap + col : null
  let where = null
  if (name) where = wrap ? `${name}[${index}]` : `${name}[${row}][${col}]`
  else if (wrap) where = `item ${index}`
  return {
    value,
    code: value === null ? hex : null,
    close: near ? `looks ${near.exact ? 'the same as' : 'close to'} ${near.name}` : null,
    noMatch: near ? `== "${near.name}" will NOT match` : null,
    where,
    rowCol: `row ${row}, column ${col}`,
  }
}
