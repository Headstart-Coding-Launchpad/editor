// "Show me the break": why a dark lamp is dark, as one place on the board to ring. Pure. It says
// where the loop stops (a leg with no wire, a switch that is off), never where a wire should go.
import { circuitHasShort, getComponentState } from './circuit'
import { backwardsPart, findPaths, followPart, mapPins, nameOf } from './followPath'

const LAMPS = ['led', 'rgb_led']

// A leg that a finished circuit may well leave empty (a potentiometer's third leg, a sensor's
// signal, an unused colour, an LCD's data pins): never ringed, as we cannot tell it is the break.
const maybeSpare = ({ part, name }) =>
  part.type === 'potentiometer' ||
  ['signal', 'SDA', 'SCL'].includes(name) ||
  (part.type === 'rgb_led' && name !== 'cathode')

// The nearest leg with no wire on one side of the lamp, or null when that side does get to a
// battery or Micro Controller (its loose ends are then not the break).
function looseLeg(legs, lamp) {
  const seen = new Set(legs)
  const queue = legs.map((pin) => ({ pin, far: 0 }))
  let loose = null
  for (const { pin, far } of queue) {
    if (pin.rank !== null) return null
    if (!pin.wires.length && (pin.part === lamp || !maybeSpare(pin))) loose ??= { pin, far }
    const next = [...pin.wires.map(({ to }) => to), ...(pin.part === lamp ? [] : pin.links)]
    next.forEach((to) => seen.has(to) || (seen.add(to) && queue.push({ pin: to, far: far + 1 })))
  }
  return loose
}

/** Where a dark lamp's loop stops: { partId, ref?, label, note }, or null (`ref`: a loose leg). */
export function findBreak(circuit, partId) {
  const lamp = circuit.components.find(({ id }) => id === partId)
  if (!LAMPS.includes(lamp?.type) || circuitHasShort(circuit)) return null
  if (getComponentState(circuit, partId).on) return null
  const board = mapPins(circuit)
  const own = board.pins.filter((pin) => pin.part === lamp)
  const minus = own.filter(({ name }) => name === 'cathode')
  // An RGB LED needs only the colours that are wired.
  const plus = own.filter((pin) => !minus.includes(pin) && (own.length < 3 || pin.wires.length))
  if (!own.some((pin) => pin.wires.length)) return null
  if (plus.some(({ net }) => net === minus[0]?.net)) return null // its two ends are joined

  const { paths, tangled } = findPaths(board)
  if (tangled) return null
  const through = paths.filter(({ parts }) => parts.includes(lamp))
  if (through.length) {
    const isOff = ({ id, type }) =>
      type === 'slide_switch' && !getComponentState(circuit, id).closed
    const gaps = through.map((path) => !backwardsPart(path) && path.parts.find(isOff))
    if (!gaps.every(Boolean)) return null
    const note = `All joined up, but the ${nameOf(gaps[0])} is off. Flip it to close the gap.`
    return { partId: gaps[0].id, label: 'Off = a gap', note }
  }
  const [nearest] = [plus, minus]
    .map((legs) => looseLeg(legs, lamp))
    .filter(Boolean)
    .sort((a, b) => a.far - b.far)
  if (!nearest) return null
  const { ref, part } = nearest.pin
  const note = `The loop stops here: one end of the ${nameOf(part)} has no wire.`
  return { partId: part.id, ref, label: 'This end has no wire', note }
}

/** followPart, with the break (`gap`) in place of the path when the part is a dark lamp. */
export function followToBreak(circuit, partId) {
  const follow = followPart(circuit, partId)
  const gap = follow && findBreak(circuit, partId)
  return gap ? { ...follow, steps: null, note: gap.note, gap } : follow
}

/** After a failed Check: the first dark lamp with a break to show, or null. */
export const firstBrokenLamp = (circuit) =>
  circuit.components.find(({ id }) => findBreak(circuit, id))?.id ?? null
