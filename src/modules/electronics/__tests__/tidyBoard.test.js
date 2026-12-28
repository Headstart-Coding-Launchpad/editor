import { describe, expect, it } from 'vitest'
import { DEFAULT_CIRCUIT, makeComponent } from '../circuit.js'
import { boardMetrics, partPoint, rotatedComponentRect } from '../boardGeometry.js'
import { boardMess, tidyBoard } from '../tidyBoard.js'

const part = (id, type, row, col, extra) => ({
  ...makeComponent(type, 1, { row, col }),
  id,
  ...extra,
})
const board = (components, wires, size = { rows: 14, cols: 20 }) => ({
  ...DEFAULT_CIRCUIT,
  board: size,
  components,
  wires: wires.map((spec) => {
    const [from, to] = spec.split('-')
    return { id: spec, from, to }
  }),
})
const LAUNCH = [
  'bat.positive-res.a',
  'res.b-led.anode',
  'led.cathode-sw.a',
  'sw.b-bat.negative',
  'bat.positive-btn.a',
  'btn.b-horn.positive',
  'horn.negative-bat.negative',
]
const launch = (extra = {}) => [
  part('bat', 'battery', 7, 14),
  part('res', 'resistor', 6, 17),
  part('led', 'led', 11, 16),
  part('sw', 'slide_switch', 4, 4),
  part('btn', 'push_button', 12, 8, extra.btn),
  part('horn', 'buzzer', 9, 2),
]
const LIGHTS = ['r', 'a', 'g'].flatMap((c, i) => [
  `pico.GP${i}-R${c}.a`,
  `R${c}.b-L${c}.anode`,
  `L${c}.cathode-pico.GND`,
])
const lights = [
  part('pico', 'microcontroller', 6, 9),
  ...['r', 'a', 'g'].flatMap((c, i) => [
    part(`R${c}`, 'resistor', 3 + 4 * i, 15 - 13 * (i % 2)),
    part(`L${c}`, 'led', 5 + 3 * i, 3 + 5 * i),
  ]),
  part('btn', 'push_button', 13, 14),
]
const BUTTON = ['btn.a-pico.GP3', 'btn.b-pico.3V3']

function tidied(circuit) {
  const positions = tidyBoard(circuit)
  if (!positions) return null
  const components = circuit.components.map((item) => ({
    ...item,
    position: positions.get(item.id) ?? item.position,
  }))
  return { ...circuit, components }
}
const rects = (circuit) => {
  const metrics = boardMetrics(circuit)
  return Object.fromEntries(
    circuit.components.map((c) => [c.id, rotatedComponentRect(partPoint(c, metrics), c)])
  )
}
const across = (circuit, ...ids) => {
  const at = rects(circuit)
  expect(new Set(ids.map((id) => (at[id].top + at[id].bottom) / 2)).size).toBe(1)
  ids.slice(1).forEach((id, i) => expect(at[id].left).toBeGreaterThan(at[ids[i]].right))
}
function expectSafe(circuit) {
  const { gridWidth, gridHeight } = boardMetrics(circuit)
  const list = Object.values(rects(circuit))
  list.forEach((a, i) => {
    expect(a.left).toBeGreaterThanOrEqual(0)
    expect(a.top).toBeGreaterThanOrEqual(0)
    expect(a.right).toBeLessThanOrEqual(gridWidth)
    expect(a.bottom).toBeLessThanOrEqual(gridHeight)
    list.slice(i + 1).forEach((b) => {
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
      expect(apart).toBe(true)
    })
  })
}

// Each case lays out whole boards: slow under CI's coverage instrumentation.
describe('tidyBoard', { timeout: 60_000 }, () => {
  it('gives each circuit its own row, in the order the current meets the parts', () => {
    const before = board(launch(), LAUNCH)
    const after = tidied(before)
    expectSafe(after)
    across(after, 'res', 'led', 'sw')
    across(after, 'btn', 'horn')
    const at = rects(after)
    expect(at.res.top).toBeLessThan(at.btn.top) // the floodlight was above the horn
    expect(at.bat.right).toBeLessThan(at.res.left)
    expect(boardMess(after)).toBeLessThan(boardMess(before) / 2)
  })

  it('leaves a tidied board alone the next time', () => {
    expect(tidyBoard(tidied(board(launch(), LAUNCH)))).toBeNull()
  })

  it('never moves a locked part, and keeps the others off it', () => {
    const spots = [1, 6, 11, 16].flatMap((col) => [2, 5, 8, 11].map((row) => ({ row, col })))
    let moved = 0
    for (const position of spots) {
      const circuit = board(launch({ btn: { locked: true, position } }), LAUNCH)
      const positions = tidyBoard(circuit)
      expect(positions?.has('btn') ?? false).toBe(false)
      if (positions) expectSafe(tidied(circuit))
      if (positions) moved += 1
    }
    expect(moved).toBeGreaterThan(8)
  })

  it('a half-built board: what is wired goes together, then the spare parts', () => {
    const after = tidied(
      board(launch(), ['bat.positive-res.a', 'res.b-led.anode', 'btn.b-horn.positive'])
    )
    expectSafe(after)
    across(after, 'res', 'led')
    across(after, 'btn', 'horn')
    expect(rects(after).sw.top).toBeGreaterThan(rects(after).btn.top)
  })

  it('no wires at all: the parts still line up', () => {
    const after = tidied(board(launch(), []))
    expectSafe(after)
    expect(new Set(Object.values(rects(after)).map((rect) => rect.top)).size).toBe(2)
  })

  it('branches line up after the part they share', () => {
    const parts = [
      part('bat', 'battery', 7, 14),
      part('res', 'resistor', 6, 17),
      part('l1', 'led', 11, 16),
      part('l2', 'led', 4, 4),
      part('l3', 'led', 12, 8),
    ]
    const wires = ['bat.positive-res.a']
    for (const id of ['l1', 'l2', 'l3'])
      wires.push(`res.b-${id}.anode`, `${id}.cathode-bat.negative`)
    const at = rects(tidied(board(parts, wires)))
    expect(at.l2.left).toBe(at.l1.left)
    expect(at.l3.left).toBe(at.l1.left)
    expect(at.res.right).toBeLessThan(at.l1.left)
  })

  it('a Micro Controller board: one row per pin, sharing rows only when there are too many', () => {
    const wide = tidied(board(lights, [...LIGHTS, ...BUTTON], { rows: 18, cols: 30 }))
    expectSafe(wide)
    for (const c of ['r', 'a', 'g']) across(wide, `R${c}`, `L${c}`)
    const small = tidied(board(lights, [...LIGHTS, ...BUTTON]))
    expectSafe(small)
    for (const c of ['r', 'a', 'g']) across(small, `R${c}`, `L${c}`)
  })

  it('turned and big parts keep their turn and their room', () => {
    const parts = [
      part('pico', 'microcontroller', 6, 9),
      part('lcd', 'lcd1602', 6, 14),
      part('pot', 'potentiometer', 12, 4, { rotation: 90 }),
    ]
    const circuit = board(parts, ['pico.3V3-lcd.VCC', 'pot.left-pico.3V3', 'pot.wiper-pico.GP2'])
    expectSafe(tidied(circuit) ?? circuit)
  })

  it('too many parts for the board: leaves every one where it is', () => {
    const crowd = Array.from({ length: 16 }, (_, i) => part(`p${i}`, 'led', 2 + (i % 4) * 3, 1 + i))
    expect(tidyBoard(board(crowd, []))).toBeNull()
  })

  it('any scatter of parts and wires ends safe, or untouched', () => {
    let seed = 7
    const random = (n) => (seed = (seed * 16807) % 2147483647) % n
    const types = ['resistor', 'led', 'push_button', 'transistor', 'rgb_led', 'terminal', 'lcd1602']
    let moved = 0
    for (let round = 0; round < 25; round += 1) {
      const parts = [part('bat', 'battery', 1 + random(14), 1 + random(20))]
      for (let i = 0; i < 2 + random(6); i += 1) {
        const extra = { rotation: random(4) * 90 }
        parts.push(
          part(`p${i}`, types[random(types.length)], 1 + random(14), 1 + random(20), extra)
        )
      }
      const pins = parts.flatMap((item) => item.pins.map((pin) => `${item.id}.${pin}`))
      const wires = Array.from({ length: random(8) }, () =>
        [pins[random(pins.length)], pins[random(pins.length)]].join('-')
      )
      const after = tidied(board(parts, wires))
      if (!after) continue
      moved += 1
      expectSafe(after)
      expect(after.wires.map(({ id }) => id)).toEqual(wires)
    }
    expect(moved).toBeGreaterThan(12)
  }, 30000)
})
