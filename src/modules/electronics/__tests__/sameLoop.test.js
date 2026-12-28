import { describe, expect, it } from 'vitest'
import { LED_COLOR_OPTIONS, evaluateElectronicsCheck, makeComponent } from '../circuit'

const battery = makeComponent('battery', 1)
const led = makeComponent('led', 1)
const led2 = makeComponent('led', 2)
const resistor = makeComponent('resistor', 1)
const resistor2 = makeComponent('resistor', 2)
const slide = makeComponent('slide_switch', 1)
const button = makeComponent('push_button', 1)
const micro = makeComponent('microcontroller', 1)

function board(components, wires, controls = {}) {
  return {
    components,
    controls,
    wires: wires.map(([from, to], index) => ({ id: `w${index + 1}`, from, to })),
  }
}

function sameLoop(circuit, component, other) {
  return evaluateElectronicsCheck({ type: 'circuit_same_loop', component, with: other }, circuit)
}

const LED = { type: 'led' }
const SWITCH = { type: 'slide_switch' }
const RESISTOR = { type: 'resistor' }

const switchBefore = [
  ['battery1.positive', 'slide_switch1.a'],
  ['slide_switch1.b', 'resistor1.a'],
  ['resistor1.b', 'led1.anode'],
  ['led1.cathode', 'battery1.negative'],
]
const switchAfter = [
  ['battery1.positive', 'resistor1.a'],
  ['resistor1.b', 'led1.anode'],
  ['led1.cathode', 'slide_switch1.a'],
  ['slide_switch1.b', 'battery1.negative'],
]
const seriesParts = [battery, led, resistor, slide]

// Two branches side by side: battery - resistor1 - led1 - battery, battery - resistor2 - led2 - battery.
const twoBranches = [
  ['battery1.positive', 'resistor1.a'],
  ['resistor1.b', 'led1.anode'],
  ['led1.cathode', 'battery1.negative'],
  ['battery1.positive', 'resistor2.a'],
  ['resistor2.b', 'led2.anode'],
  ['led2.cathode', 'battery1.negative'],
]
const branchParts = [battery, led, led2, resistor, resistor2]

describe('circuit_same_loop', () => {
  it.each([
    ['before the LED', switchBefore],
    ['after the LED', switchAfter],
  ])('passes with the switch %s, open or closed, named in either order', (_name, wires) => {
    for (const closed of [false, true]) {
      const circuit = board(seriesParts, wires, { slide_switch1: { closed } })
      expect(sameLoop(circuit, LED, SWITCH)).toBe(true)
      expect(sameLoop(circuit, SWITCH, LED)).toBe(true)
      expect(sameLoop(circuit, LED, RESISTOR)).toBe(true)
      expect(sameLoop(circuit, LED, { type: 'battery' })).toBe(true)
    }
  })

  it('counts a button that is not held as closed', () => {
    const wires = switchAfter.map((wire) =>
      wire.map((ref) => ref.replace('slide_switch1', 'push_button1'))
    )
    const circuit = board([battery, led, resistor, button], wires)
    expect(sameLoop(circuit, LED, { type: 'push_button' })).toBe(true)
  })

  it('fails for parts on different parallel branches', () => {
    const circuit = board(branchParts, twoBranches)
    expect(sameLoop(circuit, { id: 'led1' }, { id: 'resistor1' })).toBe(true)
    expect(sameLoop(circuit, { id: 'led1' }, { id: 'resistor2' })).toBe(false)
    expect(sameLoop(circuit, LED, LED)).toBe(false)
  })

  it('does not join branches through a junction or a shared pin', () => {
    const terminal = makeComponent('terminal', 1)
    const circuit = board(
      [battery, led, led2, resistor, terminal],
      [
        ['battery1.positive', 'resistor1.a'],
        ['resistor1.b', 'terminal1.pin'],
        ['terminal1.pin', 'led1.anode'],
        ['terminal1.pin', 'led2.anode'],
        ['led1.cathode', 'led2.cathode'],
        ['led2.cathode', 'battery1.negative'],
      ]
    )
    // The shared resistor is in a loop with each LED, but the LEDs are side by side.
    expect(sameLoop(circuit, { id: 'led1' }, RESISTOR)).toBe(true)
    expect(sameLoop(circuit, { id: 'led2' }, RESISTOR)).toBe(true)
    expect(sameLoop(circuit, { id: 'led1' }, { id: 'led2' })).toBe(false)
  })

  it('fails for a switch wired across the LED instead of in line with it', () => {
    const circuit = board(seriesParts, [
      ['battery1.positive', 'resistor1.a'],
      ['resistor1.b', 'led1.anode'],
      ['led1.cathode', 'battery1.negative'],
      ['slide_switch1.a', 'led1.anode'],
      ['slide_switch1.b', 'led1.cathode'],
    ])
    expect(sameLoop(circuit, LED, SWITCH)).toBe(false)
  })

  it('fails on an open circuit, whichever wire is missing', () => {
    switchAfter.forEach((_wire, missing) => {
      const wires = switchAfter.filter((_, index) => index !== missing)
      expect(sameLoop(board(seriesParts, wires), LED, SWITCH)).toBe(false)
    })
  })

  it('fails for a ring of parts with no battery in it', () => {
    const circuit = board(
      [battery, led, resistor],
      [
        ['led1.cathode', 'resistor1.a'],
        ['resistor1.b', 'led1.anode'],
      ]
    )
    expect(sameLoop(circuit, LED, RESISTOR)).toBe(false)
  })

  it('fails on a short circuit, including one a switch would make', () => {
    const shorted = board(seriesParts, [...switchAfter, ['battery1.positive', 'battery1.negative']])
    expect(sameLoop(shorted, LED, SWITCH)).toBe(false)

    const switchAcrossBattery = board(seriesParts, [
      ['battery1.positive', 'resistor1.a'],
      ['resistor1.b', 'led1.anode'],
      ['led1.cathode', 'battery1.negative'],
      ['battery1.positive', 'slide_switch1.a'],
      ['slide_switch1.b', 'battery1.negative'],
    ])
    expect(sameLoop(switchAcrossBattery, LED, RESISTOR)).toBe(false)
  })

  it('fails for a part with a wire straight across it', () => {
    const circuit = board(seriesParts, [...switchAfter, ['led1.anode', 'led1.cathode']])
    expect(sameLoop(circuit, LED, SWITCH)).toBe(false)
    expect(sameLoop(circuit, RESISTOR, SWITCH)).toBe(true)
  })

  it('needs two different parts', () => {
    const circuit = board(seriesParts, switchAfter)
    expect(sameLoop(circuit, LED, LED)).toBe(false)
    expect(sameLoop(circuit, LED, { type: 'motor' })).toBe(false)
  })

  it('follows a loop through two batteries in series', () => {
    const circuit = board(
      [battery, makeComponent('battery', 2), led],
      [
        ['battery1.positive', 'led1.anode'],
        ['led1.cathode', 'battery2.positive'],
        ['battery2.negative', 'battery1.negative'],
      ]
    )
    expect(sameLoop(circuit, LED, { id: 'battery2' })).toBe(true)
  })

  it('reads a Micro Controller pin loop before the program has run', () => {
    const toGround = board(
      [micro, led, resistor],
      [
        ['microcontroller1.GP0', 'resistor1.a'],
        ['resistor1.b', 'led1.anode'],
        ['led1.cathode', 'microcontroller1.GND'],
      ]
    )
    expect(sameLoop(toGround, LED, RESISTOR)).toBe(true)
    expect(sameLoop(toGround, LED, { type: 'microcontroller' })).toBe(true)

    const twoPins = board(
      [micro, led, resistor, button],
      [
        ...toGround.wires.map(({ from, to }) => [from, to]),
        ['microcontroller1.GP1', 'push_button1.a'],
        ['push_button1.b', 'microcontroller1.GND'],
      ]
    )
    expect(sameLoop(twoPins, LED, { type: 'push_button' })).toBe(false)
    expect(sameLoop(twoPins, { type: 'push_button' }, { type: 'microcontroller' })).toBe(true)
  })
})

describe('LED colours', () => {
  it('offers six colours, each with its own lit, unlit and outline colour', () => {
    expect(LED_COLOR_OPTIONS.map((option) => option.value)).toEqual([
      'red',
      'green',
      'blue',
      'yellow',
      'white',
      'orange',
    ])
    LED_COLOR_OPTIONS.forEach(({ fill, offFill, stroke, glow }) => {
      expect(new Set([fill, offFill, stroke]).size).toBe(3)
      expect(glow).toMatch(/^#[0-9a-f]{6}$/)
    })
  })
})
