// "Tap a part to follow its wires": which wires and parts to light, and the one line to read.
// Pure. It follows how the board is WIRED (an open switch is still on the path), never guesses:
// only a single path from + to − is read out; anything else is lit and said in plain words.
import { COMPONENT_LABELS, getShortCircuitPath, isMicrocontrollerSignalPin } from './circuit'

// How a path runs through each part, pin to pin. `true`: that way only (a transistor's base
// drives its emitter, never the other way round). Batteries and Micro Controllers have none:
// paths start and end on their pins.
const TWO_ENDS = [['positive', 'negative']]
const LINKS = {
  led: [['anode', 'cathode']],
  diode: [['anode', 'cathode']],
  motor: TWO_ENDS,
  buzzer: TWO_ENDS,
  servo_motor: [...TWO_ENDS, ['signal', 'negative', true]],
  sensor: [...TWO_ENDS, ['positive', 'signal', true]],
  rgb_led: ['red', 'green', 'blue'].map((pin) => [pin, 'cathode']),
  lcd1602: ['VCC', 'SDA', 'SCL'].map((pin) => [pin, 'GND', pin !== 'VCC']),
  potentiometer: [
    ['left', 'wiper'],
    ['wiper', 'right'],
    ['left', 'right'],
  ],
  transistor: [
    ['collector', 'emitter'],
    ['base', 'emitter', true],
  ],
  battery: [],
  microcontroller: [],
  terminal: [],
}
const HIGH = 2 // battery +, 3V3
const MID = 1 // GPIO: may drive a path or read one
const LOW = 0 // battery −, GND
// Enough for any classroom board; a knot of joins past it is lit without reading out a path.
const MAX_STEPS = 20000

function pinRank(part, pin) {
  if (part.type === 'battery') return pin === 'positive' ? HIGH : LOW
  if (part.type !== 'microcontroller') return null
  if (isMicrocontrollerSignalPin(pin)) return MID
  return /^g/i.test(pin) ? LOW : HIGH
}

// Every pin with its wires, its links through the part, and its net (pins joined by wire alone).
export function mapPins(circuit) {
  const pins = new Map()
  circuit.components.forEach((part) => {
    ;(part.pins ?? []).forEach((name) => {
      const ref = `${part.id}.${name}`
      pins.set(ref, { ref, name, part, rank: pinRank(part, name), wires: [], links: [] })
    })
    ;(LINKS[part.type] ?? [['a', 'b']]).forEach(([from, to, oneWay]) => {
      const [a, b] = [pins.get(`${part.id}.${from}`), pins.get(`${part.id}.${to}`)]
      if (!a || !b) return
      a.links.push(b)
      if (!oneWay) b.links.push(a)
    })
  })
  circuit.wires.forEach(({ id, from, to }) => {
    const [a, b] = [pins.get(from), pins.get(to)]
    if (!a || !b || a === b) return
    a.wires.push({ id, to: b })
    b.wires.push({ id, to: a })
  })
  circuit.components.forEach(({ id, type, pins: names = [] }) => {
    if (type !== 'terminal') return
    names.slice(1).forEach((name) => {
      const [a, b] = [pins.get(`${id}.${names[0]}`), pins.get(`${id}.${name}`)]
      a.wires.push({ id: null, to: b })
      b.wires.push({ id: null, to: a })
    })
  })
  const rails = new Set() // nets holding a + or −: a path never runs on through one
  pins.forEach((first) => {
    if (first.net) return
    const queue = [first]
    first.net = first.ref
    for (const pin of queue) {
      if (pin.rank === HIGH || pin.rank === LOW) rails.add(first.ref)
      pin.wires.forEach(({ to }) => {
        if (to.net) return
        to.net = first.ref
        queue.push(to)
      })
    }
  })
  return { pins: [...pins.values()], rails }
}

// Every path from a higher source pin to a lower one that passes each net and part once.
export function findPaths({ pins, rails }) {
  const netsOf = (part) => pins.filter((pin) => pin.part === part).map((pin) => pin.net)
  // Two sources make one circuit only when they are also joined to each other.
  const joined = (a, b) => a === b || netsOf(a).some((net) => netsOf(b).includes(net))
  const paths = []
  let steps = 0
  function step(start, pin, seen, wires, parts) {
    steps += 1
    if (steps > MAX_STEPS) return
    const drop = start.rank - pin.rank
    if (
      pin.rank !== null &&
      pin.net !== start.net &&
      (drop > 0 || (drop === 0 && start.rank === MID && start.ref < pin.ref)) &&
      joined(start.part, pin.part)
    ) {
      const batteries = [start, pin].filter((end) => end.part.type === 'battery').length
      paths.push({
        start,
        end: pin,
        wires,
        parts,
        seen,
        key: [start.net, ...parts.map((part) => part.id), pin.net].join(' '),
        // Several source pins can share a net: name the truest ends (+ to −, of one source).
        score: drop * 8 + (start.part === pin.part ? 4 : 0) + batteries,
      })
    }
    pin.wires.forEach(({ id, to }) => {
      if (!seen.has(to.ref)) step(start, to, new Set(seen).add(to.ref), [...wires, id], parts)
    })
    if (rails.has(pin.net) && pin.net !== start.net) return
    pin.links.forEach((to) => {
      if (parts.includes(to.part) || seen.has(to.net + '|net') || to.net === pin.net) return
      step(start, to, new Set(seen).add(to.ref).add(pin.net + '|net'), wires, [...parts, to.part])
    })
  }
  pins.forEach((pin) => {
    if (pin.rank === HIGH || (pin.rank === MID && !rails.has(pin.net))) {
      step(pin, pin, new Set([pin.ref]), [], [])
    }
  })
  return { paths, tangled: steps > MAX_STEPS }
}

// No full path: light what the part is joined to, as far as each battery or Micro Controller
// (and, from one of those, everything on it).
function reach({ pins, rails }, part) {
  const wires = new Set()
  const parts = new Set([part.id])
  const isSource = pins.some((pin) => pin.part === part && pin.rank !== null)
  const queue = new Set(pins.filter((pin) => pin.part === part))
  queue.forEach((pin) => pin.wires.forEach((wire) => wires.add(wire.id)))
  // On a + or − net, only the shortest way to each source pin: the rest feeds other parts.
  function lightToSource(entry) {
    const cameBy = new Map([[entry, null]])
    cameBy.forEach((_, pin) => {
      if (pin.rank !== null) {
        parts.add(pin.part.id)
        for (let by = cameBy.get(pin); by; by = cameBy.get(by.from)) wires.add(by.id)
      }
      pin.wires.forEach(({ id, to }) => cameBy.has(to) || cameBy.set(to, { id, from: pin }))
    })
  }
  // A Set or Map being walked also visits what is added on the way.
  queue.forEach((pin) => {
    if (rails.has(pin.net) && !isSource) return lightToSource(pin)
    parts.add(pin.part.id)
    pin.wires.forEach(({ id, to }) => wires.add(id) && queue.add(to))
    if (pin.rank === null) pins.forEach((to) => to.part === pin.part && queue.add(to))
  })
  return { wires, parts }
}

// An LED or diode the path reaches at its − pin first: current cannot get through it.
const ONE_WAY = ['led', 'rgb_led', 'diode']
export function backwardsPart(path) {
  if (path.start.rank === path.end.rank) return null // two GPIO pins: either may be the +
  return path.parts.find(
    (part) => ONE_WAY.includes(part.type) && entryRef(path, part) === `${part.id}.cathode`
  )
}
// The pin a path goes into a part by.
export const entryRef = ({ seen }, { id }) => [...seen].find((ref) => ref.startsWith(`${id}.`))

// The motor or buzzer a diode sits across: fitted to protect it, no current goes through.
function loadAcross(pins, diode) {
  const netsOf = (part) =>
    String(
      pins
        .filter((pin) => pin.part === part)
        .map((p) => p.net)
        .sort()
    )
  const across = netsOf(diode)
  return pins.find(({ part }) => ['motor', 'buzzer'].includes(part.type) && netsOf(part) === across)
    ?.part
}

export const nameOf = (part) => part.label || COMPONENT_LABELS[part.type] || part.type

function endName({ part, name }) {
  if (part.type !== 'battery') return `${nameOf(part)} ${name}`
  return `${nameOf(part)} ${name === 'positive' ? '+' : '−'}`
}

/**
 * followPart(circuit, partId) → null when there is no such part, else
 * { wireIds, partIds, fades, steps, arrow, note }: `steps` ([{ text, tapped }]) is the path to
 * read when there is exactly one, else `note` says what is lit. `fades` false: nothing is wired.
 */
export function followPart(circuit, partId) {
  const part = circuit.components.find((item) => item.id === partId)
  if (!part) return null
  const board = mapPins(circuit)
  const own = board.pins.filter((pin) => pin.part === part)
  const name = nameOf(part)
  const result = { wireIds: new Set(), partIds: new Set([partId]), fades: true, steps: null }
  if (!own.some((pin) => pin.wires.some(({ id }) => id))) {
    return { ...result, fades: false, note: `${name} has no wires yet.` }
  }

  const { paths, tangled } = findPaths(board)
  const through = paths.filter(
    (path) =>
      path.parts.includes(part) ||
      path.start.part === part ||
      path.end.part === part ||
      (part.type === 'terminal' && own.some((pin) => path.seen.has(pin.ref)))
  )
  const best = new Map()
  through.forEach(({ key, score }) => best.set(key, Math.max(score, best.get(key) ?? 0)))
  const kept = through.filter(({ key, score }) => best.get(key) === score)
  const routes = new Set(kept.map(({ key, start, end }) => `${key} ${start.ref} ${end.ref}`))

  kept.forEach((path) => {
    path.wires.forEach((id) => result.wireIds.add(id))
    ;[path.start.part, ...path.parts, path.end.part].forEach(({ id }) => result.partIds.add(id))
  })
  if (tangled || !kept.length) {
    const near = reach(board, part)
    near.wires.forEach((id) => result.wireIds.add(id))
    near.parts.forEach((id) => result.partIds.add(id))
  }
  result.wireIds.delete(null) // a junction's own joins
  board.pins.forEach((pin) => {
    if (pin.part.type === 'terminal' && pin.wires.some(({ id }) => result.wireIds.has(id))) {
      result.partIds.add(pin.part.id)
    }
  })

  if (getShortCircuitPath(circuit).componentIds.some((id) => result.partIds.has(id))) {
    result.note = 'There is a short circuit here. Fix the wires that glow red first.'
  } else if (tangled) {
    result.note = `There are lots of joins here. The wires joined to ${name} are lit up.`
  } else if (routes.size > 1) {
    result.note = `${name} is on more than one path. They are all lit up.`
  } else if (routes.size === 1 && backwardsPart(kept[0])) {
    const back = backwardsPart(kept[0])
    const wrong = nameOf(back)
    const load = back.type === 'diode' && loadAcross(board.pins, back)
    result.note = load
      ? `${wrong} sits across ${nameOf(load)} to protect it, the right way round: no current goes through ${wrong}.`
      : `${wrong} is the wrong way round. Swap the wires on its two pins.`
  } else if (routes.size === 1) {
    const { start, end, parts } = kept[0]
    result.arrow = start.rank === end.rank ? ' ↔ ' : ' → ' // two GPIO pins: either may be the +
    result.steps = [
      { text: endName(start), tapped: start.part === part },
      ...parts.map((item) => ({ text: nameOf(item), tapped: item === part })),
      { text: endName(end), tapped: end.part === part },
    ]
  } else if (own.length === 2 && own[0].net === own[1].net) {
    result.note = `Wires join both ends of ${name} together, so it gets skipped.`
  } else {
    result.note = `${name} is not on a full path from + to − yet. The wires joined to it are lit up.`
  }
  return result
}

const FADED = { opacity: 0.18 }

export function followWireStyle(follow, wireId) {
  return follow?.fades && !follow.wireIds.has(wireId) ? FADED : undefined
}

export function followPartStyle(follow, partId, tapped) {
  if (follow?.fades && !follow.partIds.has(partId)) return FADED
  return follow && tapped ? { boxShadow: '0 0 0 5px rgba(37, 99, 235, 0.45)' } : undefined
}
