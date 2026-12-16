// validateTask warns about authored wires that can never connect: an endpoint written as an
// object instead of a `componentId.pin` string, or one naming a part or pin the board lacks.
// Such wires pass silently, draw nothing and connect nothing (docs/authoring/electronics.md).
import { describe, expect, it } from 'vitest'
import electronics from '../definition.js'

const battery = {
  id: 'battery1',
  type: 'battery',
  position: { row: 1, col: 1 },
  pins: ['positive', 'negative'],
  props: { voltage: 5 },
}
const led = {
  id: 'led1',
  type: 'led',
  position: { row: 4, col: 8 },
  pins: ['anode', 'cathode'],
  props: {},
}

function board(wires, extraComponents = []) {
  return { version: 1, components: [battery, led, ...extraComponents], wires, controls: {} }
}

function validate(task) {
  const errors = []
  const warnings = []
  electronics.validateTask({ id: 1, title: 'Wire it', ...task }, { n: 1, errors, warnings })
  return { errors, warnings, wireWarnings: warnings.filter((w) => /wire/i.test(w)) }
}

describe('electronics validateTask: unconnectable wires', () => {
  it('warns (not errors) when a wire endpoint is written as an object', () => {
    const { errors, wireWarnings } = validate({
      starterCircuit: board([
        {
          id: 'w1',
          from: { component: 'battery1', pin: 'positive' },
          to: 'led1.anode',
          color: '#ef4444',
        },
      ]),
    })
    expect(errors).toEqual([])
    expect(wireWarnings).toHaveLength(1)
    expect(wireWarnings[0]).toContain('Task 1')
    expect(wireWarnings[0]).toContain('w1')
    expect(wireWarnings[0]).toMatch(/object/)
    expect(wireWarnings[0]).toContain('componentId.pin')
  })

  it('warns when a wire names a pin the part does not have', () => {
    const { errors, wireWarnings } = validate({
      starterCircuit: board([{ id: 'w2', from: 'battery1.positive', to: 'led1.positive' }]),
    })
    expect(errors).toEqual([])
    expect(wireWarnings).toHaveLength(1)
    expect(wireWarnings[0]).toContain('w2')
    expect(wireWarnings[0]).toContain('led1.positive')
  })

  it('warns when a wire names a part that is not on the board', () => {
    const { wireWarnings } = validate({
      starterCircuit: board([{ id: 'w3', from: 'battery1.positive', to: 'resistor1.a' }]),
    })
    expect(wireWarnings).toHaveLength(1)
    expect(wireWarnings[0]).toContain('resistor1.a')
  })

  it('warns when a wire has no from or to', () => {
    const { wireWarnings } = validate({
      starterCircuit: board([{ id: 'w4', from: 'battery1.positive' }]),
    })
    expect(wireWarnings).toHaveLength(1)
    expect(wireWarnings[0]).toContain('w4')
  })

  it('accepts string wires to real pins, junctions and Micro Controller GPIO pins', () => {
    const microcontroller = {
      id: 'microcontroller1',
      type: 'microcontroller',
      position: { row: 8, col: 2 },
      pins: ['3V3', 'GND', 'GP0', 'GP15'],
      props: { code: '' },
    }
    const terminal = {
      id: 'terminal1',
      type: 'terminal',
      position: { row: 6, col: 6 },
      pins: ['pin'],
      props: {},
    }
    const { warnings } = validate({
      starterCircuit: board(
        [
          { id: 'w1', from: 'battery1.positive', to: 'terminal1.pin' },
          { id: 'w2', from: 'terminal1.pin', to: 'led1.anode' },
          { id: 'w3', from: 'microcontroller1.GP15', to: 'led1.anode' },
          { id: 'w4', from: 'led1.cathode', to: 'microcontroller1.GND' },
        ],
        [microcontroller, terminal]
      ),
    })
    expect(warnings.filter((w) => /wire/i.test(w))).toEqual([])
  })

  it('accepts a real pin the authored pins list leaves out', () => {
    const { warnings } = validate({
      starterCircuit: {
        components: [battery, { ...led, pins: ['anode'] }],
        wires: [{ id: 'w1', from: 'battery1.negative', to: 'led1.cathode' }],
      },
    })
    expect(warnings.filter((w) => /wire/i.test(w))).toEqual([])
  })

  const mcBoard = (pins, to) =>
    board(
      [{ id: 'w1', from: 'led1.anode', to }],
      [{ id: 'mc', type: 'microcontroller', position: { row: 8, col: 2 }, pins, props: {} }]
    )

  it('matches Micro Controller pin names as the app normalises them', () => {
    const pins = ['GND', 'GP 1']
    expect(validate({ starterCircuit: mcBoard(pins, 'mc.GP_1') }).wireWarnings).toEqual([])
    expect(validate({ starterCircuit: mcBoard(pins, 'mc.GP 1') }).wireWarnings).toHaveLength(1)
  })

  it('warns when custom Micro Controller pins leave out a default pin', () => {
    const { wireWarnings } = validate({ starterCircuit: mcBoard(['GND', 'GP15'], 'mc.GP3') })
    expect(wireWarnings).toHaveLength(1)
    expect(wireWarnings[0]).toContain('mc.GP3')
  })

  it('accepts default Micro Controller pins when none are authored', () => {
    expect(validate({ starterCircuit: mcBoard(undefined, 'mc.GP3') }).wireWarnings).toEqual([])
  })

  it('reports a board shared by starterCircuit and the starter stage once', () => {
    const shared = board([{ id: 'w1', from: { component: 'battery1' }, to: 'led1.anode' }])
    const { wireWarnings } = validate({
      starterCircuit: shared,
      codeStages: [{ role: 'starter', label: 'Starter', circuit: shared }],
    })
    expect(wireWarnings).toHaveLength(1)
  })

  it('checks the complete board and support stage boards too', () => {
    const { wireWarnings } = validate({
      starterCircuit: board([]),
      completeCircuit: board([{ id: 'wc', from: 'battery1.positive', to: 'led1.plus' }]),
      codeStages: [
        { role: 'starter', label: 'Starter', circuit: board([]) },
        {
          role: 'support',
          label: 'Help',
          circuit: board([{ id: 'ws', from: 'battery1.pos', to: 'led1.anode' }]),
        },
      ],
    })
    expect(wireWarnings).toHaveLength(2)
    expect(wireWarnings.some((w) => w.includes('complete board') && w.includes('wc'))).toBe(true)
    expect(wireWarnings.some((w) => w.includes('Help') && w.includes('ws'))).toBe(true)
  })
})
