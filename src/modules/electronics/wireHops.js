// Little hops: where two wires cross without joining, one is drawn with a small bump over the
// other. Only the drawing: `path` stays the plain route, for pressing on.
import { mapPins } from './followPath'
import { between, isHorizontalSegment, isVerticalSegment, pathFromPoints } from './wireRouting'

const HOP = 7
const HOP_MIN = 3 // narrower than this it would not read as a hop

// The corners only: the router also leaves points in the middle of a straight run.
function corners(points) {
  return points.filter((point, index) => {
    const [before, after] = [points[index - 1], points[index + 1]]
    if (!before || !after) return true
    const level = isHorizontalSegment(before, point) && isHorizontalSegment(point, after)
    const upright = isVerticalSegment(before, point) && isVerticalSegment(point, after)
    return !(
      (level && between(point.x, before.x, after.x)) ||
      (upright && between(point.y, before.y, after.y))
    )
  })
}

// Every place two wires cross and are not joined to each other:
// [{ x, y, level, upright }], each side { wire, line } (indexes: the route, its straight run).
export function findCrossings(circuit, routes) {
  const nets = new Map(mapPins(circuit).pins.map((pin) => [pin.ref, pin.net]))
  const [levels, uprights] = [[], []]
  routes.forEach(({ wire: { from }, points }, wire) => {
    const turns = corners(points)
    turns.slice(1).forEach((b, line) => {
      const run = { a: turns[line], b, wire, line, net: nets.get(from) }
      if (isVerticalSegment(run.a, b)) uprights.push(run)
      else levels.push(run)
    })
  })
  return levels.flatMap((level) =>
    uprights
      .filter(
        (upright) =>
          upright.net !== level.net &&
          between(upright.a.x, level.a.x, level.b.x) &&
          between(level.a.y, upright.a.y, upright.b.y)
      )
      .map((upright) => ({ x: upright.a.x, y: level.a.y, level, upright }))
  )
}

const roomOn = (a, b, at) => Math.min(Math.abs(at - a), Math.abs(b - at))

// Hops along one straight run as { first, last, wide }; close ones share one long hop.
function groupHops(places, a, b) {
  const groups = []
  ;[...places]
    .sort((p, q) => p - q)
    .forEach((at) => {
      const open = groups.at(-1)
      if (open && at - open.last < HOP * 2 + 2) open.last = at
      else groups.push({ first: at, last: at })
    })
  return groups.map((hop) => ({
    ...hop,
    wide: Math.min(HOP, roomOn(a, b, hop.first), roomOn(a, b, hop.last)),
  }))
}

function pathWithHops(points, hopsOn) {
  const at = (x, y) => `${Math.round(x)} ${Math.round(y)}`
  let path = `M ${at(points[0].x, points[0].y)}`
  points.slice(1).forEach((b, index) => {
    const a = points[index]
    const upright = isVerticalSegment(a, b)
    const [from, to] = upright ? [a.y, b.y] : [a.x, b.x]
    const way = Math.sign(to - from)
    const turn = way > 0 ? 1 : 0 // always bumps up, or to the right
    // `along` the wire, `out` from it
    const spot = (along, out) => (upright ? at(a.x + out, along) : at(along, a.y - out))
    const hops = groupHops(hopsOn(a, b), from, to)
    if (way < 0) hops.reverse()
    hops.forEach(({ first, last, wide }) => {
      const [near, far] = way > 0 ? [first, last] : [last, first]
      const arc = `A ${Math.round(upright ? HOP : wide)} ${Math.round(upright ? wide : HOP)} 0 0 ${turn}`
      path += ` L ${spot(near - way * wide, 0)} ${arc} ${spot(near, HOP)}`
      path += ` L ${spot(far, HOP)} ${arc} ${spot(far + way * wide, 0)}`
    })
    path += ` L ${at(b.x, b.y)}`
  })
  return path
}

// Adds to each route `drawn` (its path with hops) and `drawnBack` (the same, end to start).
export function addWireHops(circuit, routes) {
  const hops = routes.map(() => [])
  findCrossings(circuit, routes).forEach(({ x, y, level, upright }) => {
    const levelRoom = roomOn(level.a.x, level.b.x, x)
    const uprightRoom = roomOn(upright.a.y, upright.b.y, y)
    const over = levelRoom >= HOP || levelRoom >= Math.min(HOP, uprightRoom) ? level : upright
    if (Math.max(levelRoom, uprightRoom) < HOP_MIN) return
    hops[over.wire].push({ over, at: over === level ? x : y })
  })
  return routes.map((route, index) => {
    if (!route.path) return route
    const back = [...route.points].reverse()
    if (!hops[index].length) return { ...route, drawn: route.path, drawnBack: pathFromPoints(back) }
    const turns = corners(route.points)
    const hopsOn = (a, b) =>
      hops[index]
        .filter(({ over }) => (over.a === a && over.b === b) || (over.a === b && over.b === a))
        .map(({ at }) => at)
    return {
      ...route,
      drawn: pathWithHops(turns, hopsOn),
      drawnBack: pathWithHops([...turns].reverse(), hopsOn),
    }
  })
}
