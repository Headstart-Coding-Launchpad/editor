import { describe, expect, it } from 'vitest'
import { followPart } from '../followPath.js'
import { DEFAULT_CIRCUIT, makeComponent } from '../circuit.js'

// 'bat:battery' etc.; the id is also the label. Wires are 'from-to' and use that as their id.
function board(parts, wires, controls = {}) {
  return {
    ...DEFAULT_CIRCUIT,
    components: parts.map((spec) => {
      const [id, type] = spec.split(':')
      return { ...makeComponent(type, 1), id, label: id }
    }),
    wires: wires.map((spec) => {
      const [from, to] = spec.split('-')
      return { id: spec, from, to }
    }),
    controls,
  }
}
const follow = (circuit, id) => {
  const { steps, arrow, note, wireIds, partIds, fades } = followPart(circuit, id)
  return {
    line: steps ? steps.map((step) => step.text).join(arrow) : note,
    wires: [...wireIds].sort(),
    parts: [...partIds].sort(),
    fades,
  }
}

const LOOP = ['bat.positive-res.a', 'res.b-led.anode', 'led.cathode-bat.negative']
const PARTS = ['bat:battery', 'res:resistor', 'led:led', 'horn:buzzer', 'btn:push_button']

describe('followPart: one path', () => {
  it('reads it from + to −, whichever way the wires were drawn', () => {
    const drawn = ['res.a-bat.positive', 'led.anode-res.b', 'bat.negative-led.cathode']
    for (const wires of [LOOP, drawn]) {
      for (const id of ['bat', 'res', 'led']) {
        const seen = follow(board(PARTS, wires), id)
        expect(seen.line).toBe('bat + → res → led → bat −')
        expect(seen.wires).toEqual([...wires].sort())
      }
    }
  })

  it('in a parallel circuit follows only the tapped branch', () => {
    const wires = [...LOOP, 'bat.positive-horn.positive', 'horn.negative-bat.negative']
    const seen = follow(board(PARTS, wires), 'horn')
    expect(seen.line).toBe('bat + → horn → bat −')
    expect(seen.wires).toEqual(['bat.positive-horn.positive', 'horn.negative-bat.negative'])
    expect(seen.parts).toEqual(['bat', 'horn'])
  })

  it('runs through another part’s pin without listing that part', () => {
    const wires = [...LOOP, 'res.a-horn.positive', 'horn.negative-led.cathode']
    const seen = follow(board(PARTS, wires), 'horn')
    expect(seen.line).toBe('bat + → horn → bat −')
    expect(seen.wires).toContain('bat.positive-res.a')
    expect(seen.parts).toEqual(['bat', 'horn'])
  })

  it('leaves out a loose wire, and lights both of a doubled wire', () => {
    const wires = [...LOOP, 'res.b-horn.positive', 'res.a-bat.positive']
    const seen = follow(board(PARTS, wires), 'led')
    expect(seen.line).toBe('bat + → res → led → bat −')
    expect(seen.wires).toEqual([...LOOP, 'res.a-bat.positive'].sort())
  })

  it('goes through a junction and lights it, without naming it', () => {
    const wires = ['bat.positive-j.pin', 'j.pin-led.anode', 'led.cathode-bat.negative']
    const seen = follow(board(['bat:battery', 'j:terminal', 'led:led'], wires), 'led')
    expect(seen.line).toBe('bat + → led → bat −')
    expect(seen.parts).toEqual(['bat', 'j', 'led'])
  })
})

describe('followPart: not one path', () => {
  it('several branches: lights them all and reads out none', () => {
    const wires = [...LOOP, 'res.b-horn.positive', 'horn.negative-bat.negative']
    const seen = follow(board(PARTS, wires), 'res')
    expect(seen.line).toBe('res is on more than one path. They are all lit up.')
    expect(seen.wires).toEqual([...wires].sort())
    expect(follow(board(PARTS, wires), 'horn').line).toBe('bat + → res → horn → bat −')
  })

  it('an open end: says there is no full path and lights what is joined', () => {
    const wires = ['bat.positive-btn.a', 'btn.b-horn.positive', ...LOOP]
    const seen = follow(board(PARTS, wires), 'horn')
    expect(seen.line).toBe(
      'horn is not on a full path from + to − yet. The wires joined to it are lit up.'
    )
    expect(seen.wires).toEqual(['bat.positive-btn.a', 'btn.b-horn.positive'])
    expect(seen.parts).toEqual(['bat', 'btn', 'horn'])
  })

  it('both ways back to the same + is no path, and both ways are lit', () => {
    const wires = [
      'bat.positive-btn.a',
      'btn.b-horn.positive',
      'horn.negative-res.b',
      'res.a-bat.positive',
    ]
    const seen = follow(board(PARTS, [...wires, 'bat.positive-led.anode']), 'horn')
    expect(seen.line).toMatch(/not on a full path/)
    expect(seen.wires).toEqual([...wires].sort())
  })

  it('a ring with no battery in it is not a path', () => {
    const wires = ['res.a-led.anode', 'res.b-led.cathode']
    expect(follow(board(PARTS, wires), 'led').line).toMatch(/not on a full path/)
  })

  it('no wires: says so and fades nothing', () => {
    const seen = follow(board(PARTS, LOOP), 'horn')
    expect(seen).toMatchObject({ line: 'horn has no wires yet.', fades: false, wires: [] })
  })

  it('both ends on the same wires: skipped, not a path', () => {
    const wires = [...LOOP, 'led.anode-led.cathode']
    expect(follow(board(PARTS, wires), 'led').line).toBe(
      'Wires join both ends of led together, so it gets skipped.'
    )
    expect(follow(board(PARTS, wires), 'res').line).toBe('bat + → res → bat −')
  })

  it('an LED or diode the wrong way round says so instead of reading out a path', () => {
    const back = ['bat.positive-res.a', 'res.b-led.cathode', 'led.anode-bat.negative']
    for (const id of ['led', 'res', 'bat']) {
      const seen = follow(board(PARTS, back), id)
      expect(seen.line).toBe('led is the wrong way round. Swap the wires on its two pins.')
      expect(seen.wires).toEqual([...back].sort())
    }
    const diode = ['bat.positive-d.cathode', 'd.anode-horn.positive', 'horn.negative-bat.negative']
    expect(follow(board([...PARTS, 'd:diode'], diode), 'horn').line).toMatch(/^d is the wrong way/)
    // Beside a branch that works, the working one still reads.
    const both = [...LOOP, 'bat.positive-l2.cathode', 'l2.anode-bat.negative']
    const parts = [...PARTS, 'l2:led']
    expect(follow(board(parts, both), 'led').line).toBe('bat + → res → led → bat −')
    expect(follow(board(parts, both), 'l2').line).toMatch(/^l2 is the wrong way/)
  })

  it('a short circuit is never read out as a path', () => {
    const wires = [...LOOP, 'bat.positive-btn.a', 'btn.b-bat.negative']
    expect(follow(board(PARTS, wires), 'led').line).toBe('bat + → res → led → bat −')
    const held = board(PARTS, wires, { btn: { pressed: true } })
    expect(follow(held, 'led').line).toMatch(/short circuit/)
    const wired = board(PARTS, [...LOOP, 'bat.positive-bat.negative'])
    for (const id of ['bat', 'led']) expect(follow(wired, id).line).toMatch(/short circuit/)
  })

  it('two batteries that are not joined to each other are not one circuit', () => {
    const parts = ['one:battery', 'two:battery', 'led:led']
    const wires = ['one.positive-led.anode', 'led.cathode-two.negative']
    expect(follow(board(parts, wires), 'led').line).toMatch(/not on a full path/)
    const series = board(parts, [...wires, 'one.negative-two.positive'])
    expect(follow(series, 'led').line).toBe('one + → led → two −')
  })

  it('a knot of wires stays quick and claims no path', () => {
    const lots = Array.from({ length: 9 }, (_, i) => `r${i}:resistor`)
    const wires = lots.flatMap((_, i) =>
      lots.slice(i + 1).flatMap((__, k) => [`r${i}.a-r${i + k + 1}.b`, `r${i}.b-r${i + k + 1}.a`])
    )
    const knot = board(
      ['bat:battery', ...lots, 'out:led'],
      ['bat.positive-r0.a', 'r8.b-out.anode', 'out.cathode-bat.negative', ...wires]
    )
    const began = performance.now()
    expect(follow(knot, 'out').line).toMatch(/lots of joins|more than one path/)
    expect(performance.now() - began).toBeLessThan(1500)
  })
})

describe('followPart: Micro Controller pins and three-pin parts', () => {
  const PICO = ['pico:microcontroller', 'res:resistor', 'led:led', 'btn:push_button']

  it('names the GPIO pin a path starts or ends on', () => {
    const out = ['pico.GP0-res.a', 'res.b-led.anode', 'led.cathode-pico.GND']
    const key = ['pico.3V3-btn.a', 'btn.b-pico.GP2']
    const circuit = board(PICO, [...out, ...key])
    expect(follow(circuit, 'led').line).toBe('pico GP0 → res → led → pico GND')
    expect(follow(circuit, 'led').wires).toEqual([...out].sort())
    expect(follow(circuit, 'btn').line).toBe('pico 3V3 → btn → pico GP2')
    expect(follow(circuit, 'pico').line).toMatch(/more than one path/)
  })

  it('between two GPIO pins gives no direction', () => {
    const circuit = board(PICO, ['pico.GP0-led.anode', 'led.cathode-pico.GP1'])
    expect(follow(circuit, 'led').line).toBe('pico GP0 ↔ led ↔ pico GP1')
  })

  it('a motor on a transistor: the motor’s path, and the base signal’s', () => {
    const circuit = board(
      ['bat:battery', 'pico:microcontroller', 'm:motor', 't:transistor'],
      [
        'bat.positive-m.positive',
        'm.negative-t.collector',
        't.emitter-bat.negative',
        'pico.GP0-t.base',
        'pico.GND-bat.negative',
      ]
    )
    expect(follow(circuit, 'm').line).toBe('bat + → m → t → bat −')
    expect(follow(circuit, 't').line).toMatch(/more than one path/)
    expect(follow(circuit, 't').wires).toHaveLength(5)
  })

  it('lights an LCD’s data wires as well as its power', () => {
    const wires = ['pico.3V3-lcd.VCC', 'lcd.GND-pico.GND', 'pico.GP0-lcd.SDA', 'pico.GP1-lcd.SCL']
    const seen = follow(board(['pico:microcontroller', 'lcd:lcd1602'], wires), 'lcd')
    expect(seen.line).toMatch(/more than one path/)
    expect(seen.wires).toEqual([...wires].sort())
  })

  it('ignores wires to a part that is gone, and an unknown part', () => {
    expect(follow(board(PARTS, [...LOOP, 'led.anode-gone.a']), 'led').line).toMatch(/^bat \+/)
    expect(followPart(board(PARTS, LOOP), 'gone')).toBeNull()
  })
})

describe('followPart: protection diodes and junctions', () => {
  it('a diode fitted across a motor or buzzer is not called the wrong way round', () => {
    for (const load of ['motor', 'buzzer']) {
      const circuit = board(
        ['bat:battery', `m:${load}`, 'd:diode'],
        [
          'bat.positive-m.positive',
          'm.negative-bat.negative',
          'd.cathode-m.positive',
          'd.anode-m.negative',
        ]
      )
      expect(follow(circuit, 'd').line).toBe(
        'd sits across m to protect it, the right way round: no current goes through d.'
      )
      expect(follow(circuit, 'm').line).toBe('bat + → m → bat −')
    }
  })

  it('joins all the pins of a junction that has several', () => {
    const circuit = board(
      ['bat:battery', 'j:terminal', 'led:led'],
      ['bat.positive-j.in', 'j.out-led.anode', 'led.cathode-bat.negative']
    )
    circuit.components[1].pins = ['in', 'out']
    const seen = follow(circuit, 'led')
    expect(seen.line).toBe('bat + → led → bat −')
    expect(seen.wires).toEqual(circuit.wires.map((wire) => wire.id).sort())
    expect(follow(circuit, 'j').line).toBe('bat + → led → bat −')
    circuit.wires = []
    expect(follow(circuit, 'j').line).toBe('j has no wires yet.')
  })
})
