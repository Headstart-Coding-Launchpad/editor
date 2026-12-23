import { isMicrocontrollerGroundPin, isMicrocontrollerPowerPin, pinRef } from './circuit.js'
import { UnionFind } from './unionFind.js'

// The `circuit_same_loop` check: are two parts in one loop from a supply and back? It reads how
// the board is wired, not what is live, so switches, buttons and transistors count as closed and
// neither the order of the parts nor an LED's direction matters.

const TWO_PINS = [['a', 'b']]
const POSITIVE_NEGATIVE = [['positive', 'negative']]
const ANODE_CATHODE = [['anode', 'cathode']]

// The ways through each part, as pin pairs.
const PART_LINKS = {
  battery: POSITIVE_NEGATIVE,
  resistor: TWO_PINS,
  push_button: TWO_PINS,
  slide_switch: TWO_PINS,
  led: ANODE_CATHODE,
  diode: ANODE_CATHODE,
  rgb_led: ['red', 'green', 'blue'].map((pin) => [pin, 'cathode']),
  motor: POSITIVE_NEGATIVE,
  servo_motor: POSITIVE_NEGATIVE,
  buzzer: POSITIVE_NEGATIVE,
  sensor: POSITIVE_NEGATIVE,
  lcd1602: [['VCC', 'GND']],
  potentiometer: [
    ['left', 'wiper'],
    ['wiper', 'right'],
  ],
  transistor: [
    ['collector', 'emitter'],
    ['base', 'emitter'],
  ],
}

const SWITCH_TYPES = new Set(['push_button', 'slide_switch'])

// Where a loop can start and end. A Micro Controller's signal pins count whatever the program has
// set them to: high they supply the loop, low they are its way back to ground.
function suppliesFor({ id, type, pins }) {
  if (type === 'battery') return [{ id, from: `${id}.positive`, to: `${id}.negative`, power: true }]
  if (type !== 'microcontroller') return []
  const ground = pins.find(isMicrocontrollerGroundPin)
  const power = pins.filter(isMicrocontrollerPowerPin)
  const signal = pins.filter((pin) => pin !== ground && !power.includes(pin))
  const pair = (from, to, isPower) => ({
    id,
    from: pinRef(id, from),
    to: pinRef(id, to),
    power: isPower,
  })
  return [
    ...(ground ? power.map((pin) => pair(pin, ground, true)) : []),
    ...(ground ? signal.map((pin) => pair(pin, ground, false)) : []),
    ...power.flatMap((from) => signal.map((to) => pair(from, to, false))),
  ]
}

export function partsShareLoop({ components, wires }, parts, others) {
  const wanted = new Set([...parts, ...others].map((part) => part.id))
  const nets = new UnionFind()
  wires.forEach((wire) => nets.union(wire.from, wire.to))
  components
    .filter((part) => part.type === 'terminal')
    .forEach(({ id, pins = [] }) =>
      pins.forEach((pin) => nets.union(pinRef(id, pins[0]), pinRef(id, pin)))
    )

  // Runs of wire are the points and parts the links between them. Several links between the same
  // two points are one way round, unless the check names them.
  const linksFrom = new Map()
  const closed = new UnionFind()
  const addLink = (id, from, to) => {
    if (!linksFrom.has(from)) linksFrom.set(from, new Map())
    linksFrom.get(from).set(`${wanted.has(id) ? id : ''}>${to}`, { id, to })
  }
  components.forEach(({ id, type }) =>
    PART_LINKS[type]?.forEach((pins) => {
      const [a, b] = pins.map((pin) => nets.find(pinRef(id, pin)))
      if (a === b) return
      addLink(id, a, b)
      addLink(id, b, a)
      if (SWITCH_TYPES.has(type)) closed.union(a, b)
    })
  )

  const hasPair = (ids) =>
    parts.some((a) => ids.has(a.id) && others.some((b) => b.id !== a.id && ids.has(b.id)))

  // Tries every way from `net` to `end` that never passes the same point twice.
  function reaches(net, end, points, ids) {
    if (net === end) return hasPair(ids)
    return [...(linksFrom.get(net)?.values() ?? [])].some(
      ({ id, to }) =>
        !points.has(to) && reaches(to, end, new Set(points).add(to), new Set(ids).add(id))
    )
  }

  return components.flatMap(suppliesFor).some(({ id, from, to, power }) => {
    const [start, end] = [nets.find(from), nets.find(to)]
    if (start === end || (power && closed.find(start) === closed.find(end))) return false
    return reaches(start, end, new Set([start]), new Set([id]))
  })
}
