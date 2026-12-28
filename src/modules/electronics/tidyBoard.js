// "Tidy up": where to put the parts so each circuit is one neat row. Pure, positions only: the
// wiring, the parts' turns and the locked parts are never touched. It lays the rows out a few
// ways, routes the wires for each, and keeps the clearest - or the child's own if none is clearer.
import {
  BOARD_PAD,
  GRID_X,
  GRID_Y,
  boardMetrics,
  clampPartPosition,
  componentAnchorOffset,
  partPoint,
  rotatedComponentRect,
} from './boardGeometry'
import { findPaths, mapPins } from './followPath'
import { findCrossings } from './wireHops'
import { isVerticalSegment, routeBoardWires, segmentsFromPoints } from './wireRouting'

const GAP = 24 // px kept between parts, so a wire can run between them
const isSource = (part) => part.type === 'battery' || part.type === 'microcontroller'

// The board's circuits as chains of parts, each in the order the current meets them. A part on
// several paths goes with the longest; what is on no full path yet goes with what it is wired to;
// the parts with no wires come last, together.
function findChains(circuit) {
  const map = mapPins(circuit)
  const byId = new Map(circuit.components.map((part) => [part.id, part]))
  const left = new Set(circuit.components.filter((part) => !isSource(part)))
  const chains = []
  // `before`: the parts it branches off after, so it can start in line with that place.
  const take = (parts) => {
    const start = parts.findIndex((part) => left.has(part))
    const before = parts.slice(0, Math.max(0, start))
    const fresh = parts.filter((part) => left.delete(part))
    if (fresh.length) chains.push(Object.assign(fresh, { before }))
  }
  findPaths(map)
    .paths.map(({ seen, parts }) => {
      const met = new Set([...seen].map((ref) => byId.get(ref.split('.')[0])))
      return [...met].filter((part) => parts.includes(part) || part?.type === 'terminal')
    })
    .sort((a, b) => b.length - a.length)
    .forEach(take)

  const isWired = (part) => map.pins.some((pin) => pin.part === part && pin.wires.length)
  const touchesSource = (part) =>
    map.pins.some((pin) => pin.part === part && map.rails.has(pin.net) && pin.wires.length)
  const loose = [...left].filter((part) => !isWired(part))
  const open = [...left].filter(isWired)
  ;[...open.filter(touchesSource), ...open].forEach((first) => {
    if (!left.has(first)) return
    const walk = new Set([first])
    walk.forEach((part) =>
      map.pins.forEach((pin) => {
        if (pin.part !== part || map.rails.has(pin.net)) return
        pin.wires.forEach(({ to }) => left.has(to.part) && walk.add(to.part))
      })
    )
    take([...walk])
  })
  const height = (parts) =>
    parts.reduce((sum, { position }) => sum + (position?.row ?? 1), 0) / parts.length
  chains.sort((a, b) => height(a) - height(b)) // the child's own order, top to bottom
  take(loose)
  return chains
}

const rectOf = (part, board) => rotatedComponentRect(partPoint(part, board), part)
const tooClose = (a, b, gap) =>
  a.left < b.right + gap &&
  b.left < a.right + gap &&
  a.top < b.bottom + gap &&
  b.top < a.bottom + gap

function sizeOf(part) {
  const { left, right, top, bottom } = rotatedComponentRect({ x: 0, y: 0 }, part)
  return { left, top, width: right - left, height: bottom - top }
}

// The part moved so the top left of its outline is as near (left, top) as the holes allow.
function placeAt(part, left, top, board) {
  const anchor = componentAnchorOffset(part)
  const outline = sizeOf(part)
  const position = {
    row: Math.round((top - outline.top + anchor.y - BOARD_PAD) / GRID_Y) + 1,
    col: Math.ceil((left - outline.left + anchor.x - BOARD_PAD) / GRID_X - 0.01) + 1,
  }
  return { ...part, position: clampPartPosition(position, part, board) }
}

// One way of laying the board out → its parts by id, or null when they do not fit.
function layOut(circuit, chains, board, { top, space, share, sourceRow, under, lane }) {
  const placed = new Map()
  circuit.components.filter((part) => part.locked).forEach((part) => placed.set(part.id, part))
  const free = (rect) =>
    [...placed.values()].every((part) => !tooClose(rect, rectOf(part, board), GAP - 4))
  // Batteries and Micro Controllers have the left-hand side to themselves.
  const sources = circuit.components.filter((part) => isSource(part) && !part.locked)
  const startX = sources.length
    ? BOARD_PAD + Math.max(...sources.map((part) => sizeOf(part).width)) + lane
    : BOARD_PAD

  const rows = [] // { top, height, x: where the next part can go }
  function openRow(height) {
    const last = rows.at(-1)
    rows.push({ top: last ? last.top + last.height + space : top, height, x: startX })
    return rows.at(-1)
  }
  // Puts a part in a row, past anything in its way; false when the row is full.
  function putIn(row, part) {
    if (part.locked) {
      row.x = Math.max(row.x, rectOf(part, board).right + GAP)
      return true
    }
    const { height } = sizeOf(part)
    for (let x = row.x; x < board.gridWidth; x += GRID_X) {
      const wanted = row.top + (row.height - height) / 2
      const moved = placeAt(part, x, wanted, board)
      const rect = rectOf(moved, board)
      // The edge of the board pushed it back: no room here.
      if (rect.left < x - 1 || Math.abs(rect.top - wanted) > GRID_Y / 2 + 1) return false
      if (!free(rect)) continue
      placed.set(part.id, moved)
      row.x = rect.right + GAP
      return true
    }
    return false
  }

  const widthOf = (parts) => parts.reduce((sum, part) => sum + sizeOf(part).width + GAP, 0)
  for (const chain of chains) {
    const height = Math.max(...chain.map((part) => sizeOf(part).height))
    const width = widthOf(chain)
    const indent = widthOf(chain.before)
    const shared =
      share && rows.find((row) => row.height >= height && row.x + width <= board.gridWidth)
    let row = shared || openRow(height)
    if (!shared && startX + indent + width <= board.gridWidth) row.x += indent
    for (const part of chain) {
      if (putIn(row, part)) continue
      const { x } = row
      row = openRow(height)
      // Carry on from the left, or under the row's last part.
      if (under) row.x = Math.max(startX, x - GAP - sizeOf(part).width)
      if (!putIn(row, part)) return null
    }
  }

  // The sources: level with one of the rows, or (-1) half way down them all.
  if (sourceRow >= Math.max(1, rows.length)) return null
  const first = rows[Math.max(0, sourceRow)] ?? { top, height: 0 }
  const last = rows[sourceRow < 0 ? rows.length - 1 : sourceRow] ?? first
  const tall = sources.reduce((sum, part) => sum + sizeOf(part).height + GAP, -GAP)
  let y = Math.max(0, (first.top + last.top + last.height - tall) / 2)
  for (const part of sources) {
    const moved = placeAt(part, BOARD_PAD - 4, y, board) // 4: a Micro Controller's pins sit in a little
    if (!free(rectOf(moved, board))) return null
    placed.set(part.id, moved)
    y = rectOf(moved, board).bottom + GAP
  }

  // Never over the edge or on another part (locked parts stay where the author put them).
  const rects = [...placed.values()].map((part) => ({ part, rect: rectOf(part, board) }))
  const fits = rects.every(
    ({ part, rect }) =>
      part.locked ||
      (rect.left >= 0 &&
        rect.top >= 0 &&
        rect.right <= board.gridWidth &&
        rect.bottom <= board.gridHeight &&
        rects.every((other) => other.part === part || !tooClose(rect, other.rect, 0)))
  )
  return fits ? placed : null
}

const shared = (a, b, c, d) =>
  Math.min(Math.max(a, b), Math.max(c, d)) - Math.max(Math.min(a, b), Math.min(c, d))

// How hard a board is to read: parts or wires on top of each other, crossings, bends, wire
// length, and parts out of line with each other.
export function boardMess(circuit) {
  const board = boardMetrics(circuit)
  const rects = circuit.components.map((part) => rectOf(part, board))
  const routes = routeBoardWires(circuit)
  const nets = new Map(mapPins(circuit).pins.map(({ ref, net }) => [ref, net]))
  const runs = routes.map(({ wire, points }) =>
    segmentsFromPoints(points).map(({ a, b }) => {
      return { a, b, upright: isVerticalSegment(a, b), net: nets.get(wire.from) }
    })
  )
  const levels = new Set(rects.map(({ top, bottom }) => Math.round((top + bottom) / GRID_Y)))
  let mess = findCrossings(circuit, routes).length * 300 + levels.size * 60
  rects.forEach((rect, index) => {
    mess += rects.slice(index + 1).filter((other) => tooClose(rect, other, 0)).length * 3000
  })
  runs.forEach((run, index) => {
    const others = runs.slice(index + 1).flat()
    run.forEach(({ a, b, upright, net }, at) => {
      const under = {
        left: Math.min(a.x, b.x),
        right: Math.max(a.x, b.x),
        top: Math.min(a.y, b.y),
        bottom: Math.max(a.y, b.y),
      }
      mess += Math.hypot(b.x - a.x, b.y - a.y) / 4
      if (at && upright !== run[at - 1].upright) mess += 25
      mess += rects.filter((rect) => tooClose(under, rect, -2)).length * 200
      others.forEach(({ a: c, b: d, ...other }) => {
        if (upright !== other.upright) return
        const apart = upright ? Math.abs(a.x - c.x) : Math.abs(a.y - c.y)
        const along = upright ? shared(a.y, b.y, c.y, d.y) : shared(a.x, b.x, c.x, d.x)
        if (apart < 3 && along > 14) mess += net === other.net ? 50 : 300 // joined anyway: no harm
      })
    })
  })
  return mess
}

export const canTidy = (circuit) =>
  circuit.components.length > 1 && circuit.components.some((part) => !part.locked)

// The ways to try: where the batteries and Micro Controllers stand (level with a row, or -1: half
// way down), how a long circuit carries on below, where the rows start and how far apart they are.
const PLANS = [13, 37].flatMap((top) =>
  [-1, 0, 1].flatMap((sourceRow) =>
    [false, true].flatMap((under) =>
      [74, 50, 26].map((space) => ({ top, sourceRow, under, space }))
    )
  )
)
// Routing is the slow part: this many wires in all is enough for a clear winner, and quick.
const MAX_ROUTED = 120

/**
 * tidyBoard(circuit) → where the parts should go (Map: part id → { row, col }, only the ones that
 * move), or null when they do not fit in rows or no layout is clearly easier to read.
 */
export function tidyBoard(circuit) {
  const board = boardMetrics(circuit)
  const chains = findChains(circuit)
  // A Micro Controller's many wires want a wide lane beside it, where there is room for one.
  const lanes = circuit.components.some((part) => part.type === 'microcontroller')
    ? [80, GAP]
    : [GAP]
  const plans = PLANS.flatMap((plan) => lanes.map((lane) => ({ ...plan, lane })))
  const tried = new Set()
  let best = null
  for (const share of [false, true]) {
    if (best) break // two circuits share a row only when they must
    for (const plan of plans) {
      const placed = layOut(circuit, chains, board, { ...plan, share })
      if (!placed) continue
      const components = circuit.components.map((part) => placed.get(part.id))
      const key = JSON.stringify(components.map((part) => part.position))
      if (tried.has(key) || tried.size * circuit.wires.length >= MAX_ROUTED) continue
      tried.add(key)
      const mess = boardMess({ ...circuit, components })
      if (!best || mess < best.mess) best = { components, mess }
    }
  }
  if (!best || best.mess > boardMess(circuit) * 0.9) return null
  const moved = best.components.filter(({ position }, index) => {
    const now = circuit.components[index].position
    return now?.row !== position.row || now?.col !== position.col
  })
  return new Map(moved.map((part) => [part.id, part.position]))
}
