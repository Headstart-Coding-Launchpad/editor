import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsWorkspace from '../ElectronicsWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import { makeComponent, serializeCircuit } from '../circuit.js'
import {
  LOOP,
  drawWire,
  flipSwitch,
  launchPad,
  partEl,
  tap,
  tapBoard,
  wire,
} from './helpers/launchPad.jsx'

// Fun moment (show me the break; Ryan's "yes electronics two", 28 Dec 2026): Sam's floodlight is
// dark. He taps it: the switch's loose leg glows, "This end has no wire", and the line under the
// board says "The loop stops here: one end of the Switch has no wire." It never says where the
// wire should go. He joins it, taps again: the switch itself glows, "Off = a gap". He flips it and
// the floodlight lights. The same glow comes after a failed Check, and never while he is wiring.

const LOOSE = LOOP.slice(0, 3) // the switch's far leg has no wire
const LEG = 'The loop stops here: one end of the Switch has no wire.'
const OFF = 'All joined up, but the Switch is off. Flip it to close the gap.'

const glow = () => document.querySelector('[data-break-glow]')
const ring = () => glow()?.dataset.breakGlow ?? null
const line = () => document.querySelector('[data-follow-line]')?.textContent ?? null
const check = () => fireEvent.click(screen.getByRole('button', { name: 'Check Circuit' }))

function Child({ start = launchPad(LOOSE), ...props }) {
  const [circuit, setCircuit] = useState(start)
  return <ElectronicsWorkspace circuit={circuit} onChange={setCircuit} {...props} />
}
const show = (start, props) => render(<Child start={start} {...props} />)

describe('Electronics: tapping a dark lamp shows the break', () => {
  it('rings the loose leg, then the switch that is off, then the lamp lights', () => {
    show(launchPad(LOOSE, { closed: false }))
    expect(glow()).toBeNull()
    tap(partEl('Floodlight'))
    expect(ring()).toBe('sw.b')
    expect(glow()).toHaveTextContent('This end has no wire')
    expect(line()).toBe(LEG)

    drawWire('sw.b', 'bat.negative')
    expect(glow()).toBeNull()
    expect(line()).toBeNull()
    tap(partEl('Floodlight'))
    expect(ring()).toBe('sw')
    expect(glow()).toHaveTextContent('Off = a gap')
    expect(line()).toBe(OFF)

    flipSwitch()
    expect(glow()).toBeNull()
    expect(line()).toBe('Battery + → Resistor → Floodlight → Switch → Battery −')
    tapBoard()
    expect(line()).toBeNull()
  })

  it('goes on the next tap or as soon as a wire is started', () => {
    show()
    tap(partEl('Floodlight'))
    tap(partEl('Floodlight'))
    expect(glow()).toBeNull()
    tap(partEl('Floodlight'))
    tapBoard()
    expect(glow()).toBeNull()
    tap(partEl('Floodlight'))
    fireEvent.pointerDown(document.querySelector('[data-pin-ref="sw.b"]'), { button: 0 })
    expect(glow()).toBeNull()
  })

  it('rings the lamp’s own leg first, and leaves a lamp with no wires at all as it was', () => {
    const { unmount } = show(launchPad(LOOP.slice(0, 2)))
    tap(partEl('Floodlight'))
    expect(ring()).toBe('led.cathode')
    expect(line()).toBe('The loop stops here: one end of the Floodlight has no wire.')
    unmount()
    show(launchPad([]))
    tap(partEl('Floodlight'))
    expect(glow()).toBeNull()
    expect(line()).toBe('Floodlight has no wires yet.')
  })

  it('ignores loose ends that are not the break', () => {
    // A spare switch hanging off the good side of the loop.
    const spare = { ...makeComponent('slide_switch', 2, { row: 5, col: 13 }), id: 'spare' }
    const wires = [...LOOSE, wire('s', 'res.b', 'spare.a')]
    show(launchPad(wires, { extra: [spare] }))
    tap(partEl('Floodlight'))
    expect(ring()).toBe('sw.b')
    tap(partEl('Resistor'))
    expect(glow()).toBeNull()
  })

  it('never rings a leg that is meant to stay empty', () => {
    const [first, toLed] = LOOP
    // Two legs of each part are used; the third, a signal, or a data pin is rightly empty.
    const spares = [
      ['potentiometer', 'left', 'wiper', 'right'],
      ['sensor', 'positive', 'negative', 'signal'],
      ['rgb_led', 'red', 'cathode', 'green'],
      ['lcd1602', 'VCC', 'GND', 'SDA'],
    ]
    for (const [type, into, out, empty] of spares) {
      const spare = { ...makeComponent(type, 2, { row: 5, col: 13 }), id: 'x' }
      // The lamp's far leg goes through the part to the switch, whose far leg is loose.
      const wires = [
        first,
        toLed,
        wire('i', 'led.cathode', `x.${into}`),
        wire('o', `x.${out}`, 'sw.a'),
      ]
      const { unmount } = show(launchPad(wires, { extra: [spare] }))
      tap(partEl('Floodlight'))
      expect([type, ring()]).toEqual([type, 'sw.b'])
      expect(ring()).not.toBe(`x.${empty}`)
      unmount()
    }
  })

  it('rings nothing when it cannot tell which leg the loop needs', () => {
    const pot = { ...makeComponent('potentiometer', 2, { row: 5, col: 13 }), id: 'x' }
    const wires = [...LOOP.slice(0, 2), wire('i', 'led.cathode', 'x.left')]
    show(launchPad(wires, { extra: [pot] }))
    tap(partEl('Floodlight'))
    expect(glow()).toBeNull()
  })

  it('never on a lamp that is lit', () => {
    show(launchPad())
    tap(partEl('Floodlight'))
    expect(glow()).toBeNull()
  })

  it('says nothing about a gap when the lamp is the wrong way round', () => {
    const [first, , , last] = LOOP
    const turned = [first, wire('x', 'res.b', 'led.cathode'), wire('y', 'led.anode', 'sw.a'), last]
    show(launchPad(turned, { closed: false }))
    tap(partEl('Floodlight'))
    expect(glow()).toBeNull()
    expect(line()).toMatch(/wrong way round/)
  })

  it('the tutor tapping the same lamp sees the same glow, and nothing is written', () => {
    const onChange = vi.fn()
    render(
      <TeacherLiveView
        task={{}}
        displayState={serializeCircuit(launchPad(LOOSE))}
        onChange={onChange}
        showOutput={false}
      />
    )
    expect(glow()).toBeNull()
    tap(partEl('Floodlight'))
    expect(ring()).toBe('sw.b')
    expect(line()).toBe(LEG)
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('Electronics: a failed Check shows the break', () => {
  it('glows once the Check has failed, and goes as soon as he wires on', () => {
    show(undefined, { onCheck: vi.fn(), checkFailed: true })
    expect(glow()).toBeNull() // an old failed check is not a reason to glow while he works
    check()
    expect(ring()).toBe('sw.b')
    expect(line()).toBe(LEG)
    drawWire('sw.b', 'bat.negative')
    expect(glow()).toBeNull()
    expect(line()).toBeNull()
    check()
    expect(line()).toBeNull() // nothing is broken now
  })

  it('a tap on the lamp or the board clears it', () => {
    show(undefined, { onCheck: vi.fn(), checkFailed: true })
    check()
    tap(partEl('Floodlight'))
    expect(glow()).toBeNull()
    check()
    tapBoard()
    expect(glow()).toBeNull()
  })

  it('never after a Check that passed', () => {
    show(undefined, { onCheck: vi.fn() })
    check()
    expect(glow()).toBeNull()
  })
})
