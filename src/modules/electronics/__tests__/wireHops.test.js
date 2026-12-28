import { describe, expect, it } from 'vitest'
import { addWireHops, findCrossings } from '../wireHops.js'

// Four parts nobody joins to each other, so any two wires are separate.
const circuit = {
  components: ['p', 'q', 'r', 's', 't', 'u'].map((id) => ({
    id,
    type: 'resistor',
    pins: ['a', 'b'],
  })),
  wires: [
    { id: 'w1', from: 'p.a', to: 'q.a' },
    { id: 'w2', from: 'r.a', to: 's.a' },
    { id: 'w3', from: 't.a', to: 'u.a' },
  ],
}
const plain = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ')
const route = (index, ...points) => ({
  wire: circuit.wires[index],
  points: points.map(([x, y]) => ({ x, y })),
  path: plain(points),
})
const drawn = (...routes) => addWireHops(circuit, routes).map((item) => item.drawn)
const across = route(0, [0, 50], [200, 50])

describe('little hops where wires cross without joining', () => {
  it('the level wire hops up over the other, which runs straight on', () => {
    const [level, upright] = drawn(across, route(1, [100, 0], [100, 100]))
    expect(level).toBe('M 0 50 L 93 50 A 7 7 0 0 1 100 43 L 100 43 A 7 7 0 0 1 107 50 L 200 50')
    expect(upright).toBe('M 100 0 L 100 100')
  })

  it('the way back (current running the other way) bumps the same side', () => {
    const [{ drawnBack }] = addWireHops(circuit, [across, route(1, [100, 0], [100, 100])])
    expect(drawnBack).toBe('M 200 50 L 107 50 A 7 7 0 0 0 100 43 L 100 43 A 7 7 0 0 0 93 50 L 0 50')
  })

  it('the plain path is left alone for pressing on', () => {
    const [level] = addWireHops(circuit, [across, route(1, [100, 0], [100, 100])])
    expect(level.path).toBe('M 0 50 L 200 50')
  })

  it('no hop where a wire only touches another, ends on it or runs along it', () => {
    const touching = [
      route(1, [100, 50], [100, 100]),
      route(1, [40, 0], [40, 50], [90, 50], [90, 100]),
      route(1, [20, 50], [180, 50]),
      route(1, [200, 0], [200, 100]),
    ]
    touching.forEach((other) => expect(drawn(across, other)).toEqual([across.path, other.path]))
  })

  it('no hop between wires that are joined, straight or through a third wire', () => {
    const joined = {
      ...circuit,
      wires: [
        { id: 'w1', from: 'p.a', to: 'q.a' },
        { id: 'w2', from: 'r.a', to: 's.a' },
        { id: 'w3', from: 'q.a', to: 'r.a' },
      ],
    }
    const routes = [across, { ...route(1, [100, 0], [100, 100]), wire: joined.wires[1] }]
    expect(findCrossings(joined, routes)).toEqual([])
    expect(findCrossings(circuit, routes)).toHaveLength(1)
  })

  it('crossings close together share one long hop; ones further apart get their own', () => {
    const [close] = drawn(across, route(1, [90, 0], [90, 100]), route(2, [100, 0], [100, 100]))
    expect(close).toBe('M 0 50 L 83 50 A 7 7 0 0 1 90 43 L 100 43 A 7 7 0 0 1 107 50 L 200 50')
    const [apart] = drawn(across, route(1, [60, 0], [60, 100]), route(2, [120, 0], [120, 100]))
    expect(apart.match(/A /g)).toHaveLength(4)
  })

  it('near a bend the hop is narrower, or the other wire hops when only it has room', () => {
    const bent = route(0, [0, 0], [0, 50], [200, 50])
    expect(drawn(bent, route(1, [5, 20], [5, 53]))[0]).toBe(
      'M 0 0 L 0 50 L 0 50 A 5 7 0 0 1 5 43 L 5 43 A 5 7 0 0 1 10 50 L 200 50'
    )
    const [level, upright] = drawn(bent, route(1, [2, 20], [2, 100]))
    expect(level).toBe(bent.path)
    expect(upright).toBe('M 2 20 L 2 43 A 7 7 0 0 1 9 50 L 9 50 A 7 7 0 0 1 2 57 L 2 100')
  })

  it('sees a crossing on a point the router left in the middle of a straight line', () => {
    const stub = route(0, [0, 50], [100, 50], [200, 50])
    expect(drawn(stub, route(1, [100, 0], [100, 50], [100, 100]))[0]).toMatch(/A 7 7/)
  })

  it('leaves a wire with a missing pin alone', () => {
    const lost = { wire: circuit.wires[1], points: [], path: null }
    expect(addWireHops(circuit, [across, lost])[1].path).toBeNull()
  })
})
