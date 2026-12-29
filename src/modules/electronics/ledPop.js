// "The LED goes pop" (a task's `ledBurnout: true`): which LEDs have a loop with nothing in it to
// slow the power down. Pure, and only for what is drawn: checks and the simulator never read it.
import { getComponentState, getMicrocontrollerGpioValues } from './circuit.js'
import { entryRef, findPaths, mapPins } from './followPath.js'

const LEDS = ['led', 'rgb_led']
const SLOWS_POWER = ['resistor', 'potentiometer']

// A battery or Micro Controller pin that is + (1) or − (0) now; a pin only reading is neither.
function levelOf(circuit, { part, name, rank }) {
  if (rank !== 1) return rank > 1 ? 1 : 0
  return getMicrocontrollerGpioValues(circuit, part)[name]
}

const letsPowerThrough = (circuit, part) => {
  const { closed, switched } = getComponentState(circuit, part.id)
  return !['slide_switch', 'push_button', 'transistor'].includes(part.type) || closed || switched
}

/**
 * Every LED on a loop with no resistor: Map of its id → { live, wires }. `live`: power is going
 * through that loop now. Otherwise a switch, button or program pin is holding it back.
 */
export function bareLeds(circuit) {
  const found = new Map()
  findPaths(mapPins(circuit)).paths.forEach((path) => {
    const { start, end, parts } = path
    if (parts.some(({ type }) => SLOWS_POWER.includes(type))) return
    parts.forEach((part) => {
      if (!LEDS.includes(part.type)) return
      const turned = entryRef(path, part) === `${part.id}.cathode`
      if (turned && start.rank !== end.rank) return // the wrong way round: no power goes through
      const [plus, minus] = turned ? [end, start] : [start, end] // two GPIO pins: either way
      const led = found.get(part.id) ?? { live: false, wires: new Set() }
      path.wires.forEach((id) => led.wires.add(id))
      led.live ||=
        levelOf(circuit, plus) === 1 &&
        levelOf(circuit, minus) === 0 &&
        parts.every((other) => letsPowerThrough(circuit, other)) &&
        getComponentState(circuit, part.id).on === true
      found.set(part.id, led)
    })
  })
  return found
}
