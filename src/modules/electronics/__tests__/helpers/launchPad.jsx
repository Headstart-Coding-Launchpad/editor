// Sam's launch pad board for the LED pop and "show me the break" Fun tests: a battery, a resistor,
// a floodlight (LED) and a switch, plus the horn and its button on a loop of their own.
import { fireEvent } from '@testing-library/react'
import { DEFAULT_CIRCUIT, makeComponent } from '../../circuit.js'
import { boardMetrics, pinPointOn } from '../../boardGeometry.js'

const part = (type, id, label, row, col) => ({
  ...makeComponent(type, 1, { row, col }),
  id,
  label,
})
export const wire = (id, from, to) => ({ id, from, to, color: '#ef4444' })

const HORN = [
  wire('h1', 'bat.positive', 'btn.a'),
  wire('h2', 'btn.b', 'horn.positive'),
  wire('h3', 'horn.negative', 'bat.negative'),
]
// The floodlight's loop, wired through the resistor.
export const LOOP = [
  wire('w0', 'bat.positive', 'res.a'),
  wire('w1', 'res.b', 'led.anode'),
  wire('w2', 'led.cathode', 'sw.a'),
  wire('w3', 'sw.b', 'bat.negative'),
]

export function launchPad(wires = LOOP, { closed = true, extra = [] } = {}) {
  return {
    ...DEFAULT_CIRCUIT,
    board: { type: 'half-breadboard', rows: 14, cols: 20 },
    components: [
      part('battery', 'bat', 'Battery', 2, 1),
      part('resistor', 'res', 'Resistor', 2, 7),
      part('led', 'led', 'Floodlight', 2, 13),
      part('slide_switch', 'sw', 'Switch', 7, 7),
      part('push_button', 'btn', 'Horn button', 10, 2),
      part('buzzer', 'horn', 'Launch horn', 10, 12),
      ...extra,
    ],
    wires: [...wires, ...HORN],
    controls: { sw: { closed } },
  }
}

export const partEl = (label) =>
  [...document.querySelectorAll('[data-component]')].find(
    (el) => el.querySelector('strong')?.textContent === label
  )
const boardEl = () => partEl('Battery').parentElement

export function tap(target) {
  const at = { button: 0, pointerId: 1, clientX: 100, clientY: 100 }
  fireEvent.pointerDown(target, at)
  fireEvent.pointerUp(target, at)
  fireEvent.click(target, { ...at, detail: 1 })
}
export const tapBoard = () => tap(boardEl())
export const flipSwitch = () => tap(partEl('Switch').querySelector('[data-control-action]'))

// Drags a new wire from one pin to another.
export function drawWire(from, to) {
  const circuit = launchPad()
  const { x, y } = pinPointOn(circuit, to, boardMetrics(circuit))
  const pin = document.querySelector(`[data-pin-ref="${from}"]`)
  fireEvent.pointerDown(pin, { button: 0, pointerId: 1 })
  fireEvent.pointerUp(boardEl(), { button: 0, pointerId: 1, clientX: x, clientY: y })
}
