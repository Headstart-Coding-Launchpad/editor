import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsWorkspace from '../ElectronicsWorkspace.jsx'
import StudentWorkspace from '../StudentWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import { evaluateElectronicsCheck, makeComponent, serializeCircuit } from '../circuit.js'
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

// Fun moment (the LED goes "pop"; Ryan's "yes electronics two", 28 Dec 2026): Sam wires the
// battery straight to the floodlight, skipping the resistor. Pop! A puff of smoke, the LED is
// cracked, and a kind card says to give it a resistor, with one button: Undo that wire. He undoes
// it, wires it through the resistor instead, and the floodlight is whole again and lights. His
// tutor sees the cracked LED too, with no button. Only where the lesson task switches it on.

const [, toLed, toSwitch, home] = LOOP
const NOT_YET = [toSwitch, home] // the floodlight's + leg is still loose
const STRAIGHT = [wire('d', 'bat.positive', 'led.anode'), toSwitch, home]
const TEXT =
  'Pop! Too much power for that LED. Give it a resistor in its loop to slow the power down.'

const popped = () =>
  [...document.querySelectorAll('[data-led-popped]')].map((el) => el.dataset.ledPopped)
const puff = () => document.querySelector('[data-led-puff]')
const endPuff = () => fireEvent(puff(), new Event('webkitAnimationEnd', { bubbles: true })) // jsdom's name
const card = () => document.querySelector('[data-pop-card]')
const message = () => card()?.querySelector('p').textContent ?? null
const undo = () => screen.queryByRole('button', { name: /Undo that wire/ })
const tidy = () => screen.queryByRole('button', { name: /Tidy up/ })
const lampLit = () => !!partEl('Floodlight').querySelector('circle[r="27"]')

function Child({ start, onChange, ...props }) {
  const [circuit, setCircuit] = useState(start)
  const change = (next) => {
    onChange?.(next)
    setCircuit(next)
  }
  return <ElectronicsWorkspace ledBurnout popUndo circuit={circuit} onChange={change} {...props} />
}

describe('Electronics: an LED with no resistor goes pop', () => {
  it('pops once, Undo that wire puts it right, and a resistor in the loop lights it', () => {
    const onChange = vi.fn()
    render(<Child start={launchPad(NOT_YET)} onChange={onChange} />)
    expect(popped()).toEqual([])
    expect(tidy()).not.toBeNull()

    drawWire('bat.positive', 'led.anode')
    expect(popped()).toEqual(['led'])
    expect(puff()).not.toBeNull()
    expect(message()).toBe(TEXT)
    expect(lampLit()).toBe(false)
    expect(tidy()).toBeNull()
    endPuff()
    expect(puff()).toBeNull()
    expect(popped()).toEqual(['led'])

    fireEvent.click(undo())
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.calls[1][0].wires).toEqual(launchPad(NOT_YET).wires)
    expect(popped()).toEqual([])
    expect(card()).toBeNull()

    drawWire('bat.positive', 'res.a')
    drawWire('res.b', 'led.anode')
    expect(popped()).toEqual([])
    expect(lampLit()).toBe(true)
    expect(screen.getByText(/The resistor slows the power/)).toHaveTextContent(
      'The resistor slows the power. The Floodlight is safe.'
    )
    tapBoard()
    expect(screen.queryByText(/The resistor slows the power/)).toBeNull()
    expect(tidy()).not.toBeNull()
  }, 15_000) // a long walk-through: over 5 s on a busy PC

  it('stays an ordinary lit LED when the task does not switch it on', () => {
    render(<Child ledBurnout={false} start={launchPad(STRAIGHT)} />)
    expect(popped()).toEqual([])
    expect(card()).toBeNull()
    expect(lampLit()).toBe(true)
  })

  it('a saved board opened already popped shows the message only: no smoke, nothing to undo', () => {
    render(<Child start={launchPad(STRAIGHT)} />)
    expect(popped()).toEqual(['led'])
    expect(message()).toBe(TEXT)
    expect(puff()).toBeNull()
    expect(undo()).toBeNull()
  })

  it('is cracked only while the power goes through: every screen reads it off the board', () => {
    render(<Child start={launchPad(NOT_YET, { closed: false })} />)
    drawWire('bat.positive', 'led.anode')
    expect(popped()).toEqual([])
    flipSwitch()
    expect(popped()).toEqual(['led'])
    endPuff()
    flipSwitch()
    expect(popped()).toEqual([])
    flipSwitch()
    expect(popped()).toEqual(['led'])
    expect(puff()).toBeNull() // the same faulty wiring puffs once
  })

  it('puffs again only after the faulty wiring has been taken out and made again', () => {
    render(<Child start={launchPad(NOT_YET)} />)
    drawWire('bat.positive', 'led.anode')
    endPuff()
    flipSwitch()
    fireEvent.click(undo()) // still there with the switch off
    expect(card()).toBeNull()
    flipSwitch()
    drawWire('bat.positive', 'led.anode')
    expect(puff()).not.toBeNull()
  })

  it('a button in the loop: one puff over many presses, and Undo stays after letting go', () => {
    const extra = [{ ...makeComponent('led', 2, { row: 5, col: 17 }), id: 'led2', label: 'Lamp' }]
    render(<Child start={launchPad([...LOOP, wire('x', 'btn.b', 'led2.anode')], { extra })} />)
    const button = () => partEl('Horn button').querySelector('[data-control-action]')
    const press = () => fireEvent.pointerDown(button(), { button: 0, pointerId: 1 })
    const release = () => fireEvent.pointerUp(button(), { button: 0, pointerId: 1 })
    drawWire('led2.cathode', 'bat.negative')
    expect(card()).toBeNull() // nothing has popped yet

    press()
    expect(popped()).toEqual(['led2'])
    expect(puff()).not.toBeNull()
    endPuff()
    release()
    expect(popped()).toEqual([])
    expect(undo()).not.toBeNull()

    press()
    expect(popped()).toEqual(['led2'])
    expect(puff()).toBeNull()
    release()
    fireEvent.click(undo())
    expect(card()).toBeNull()
  })

  it('a blinking pin puffs once', () => {
    const mc = { ...makeComponent('microcontroller', 1, { row: 7, col: 12 }), id: 'mc' }
    const wires = [wire('p', 'mc.GP0', 'led.anode'), wire('g', 'led.cathode', 'mc.GND')]
    const blink = (GP0) => ({
      ...launchPad(wires, { extra: [mc] }),
      controls: { mc: { gpio: { GP0 } } },
    })
    const board = (GP0) => (
      <ElectronicsWorkspace ledBurnout running circuit={blink(GP0)} onChange={vi.fn()} />
    )
    const { rerender } = render(board(0))
    rerender(board(1))
    expect(puff()).not.toBeNull()
    endPuff()
    rerender(board(0))
    rerender(board(1))
    expect(popped()).toEqual(['led'])
    expect(puff()).toBeNull()
  })

  it('a popped LED never has the break glow too, tapped or after a failed Check', () => {
    render(<Child start={launchPad(NOT_YET)} onCheck={vi.fn()} checkFailed />)
    drawWire('bat.positive', 'led.anode')
    const noGlow = () => expect(document.querySelector('[data-break-glow]')).toBeNull()
    tap(partEl('Floodlight'))
    expect(popped()).toEqual(['led'])
    noGlow()
    fireEvent.click(screen.getByRole('button', { name: 'Check Circuit' }))
    expect(popped()).toEqual(['led'])
    noGlow()
  })

  it('a board that has been Reset shows nothing left over from the pop', () => {
    const { rerender } = render(
      <ElectronicsWorkspace ledBurnout circuit={launchPad(STRAIGHT)} onChange={vi.fn()} />
    )
    expect(popped()).toEqual(['led'])
    rerender(
      <ElectronicsWorkspace
        ledBurnout
        circuit={launchPad(STRAIGHT, { closed: false })}
        onChange={vi.fn()}
      />
    )
    expect(popped()).toEqual([])
  })

  it('leaves alone a resistor on either side, and an LED sharing one resistor', () => {
    const after = [toSwitch, wire('a', 'bat.positive', 'led.anode'), wire('b', 'sw.b', 'res.a')]
    const { unmount } = render(
      <Child start={launchPad([...after, wire('c', 'res.b', 'bat.negative')])} />
    )
    expect(popped()).toEqual([])
    unmount()
    const extra = [{ ...makeComponent('led', 2, { row: 5, col: 13 }), id: 'led2' }]
    const shared = [...LOOP, wire('x', 'res.b', 'led2.anode'), wire('y', 'led2.cathode', 'sw.a')]
    render(<Child start={launchPad(shared, { extra })} />)
    expect(popped()).toEqual([])
  })

  it('a wire round the resistor pops it', () => {
    render(<Child start={launchPad()} />)
    drawWire('res.a', 'res.b')
    expect(popped()).toEqual(['led'])
    fireEvent.click(undo())
    expect(popped()).toEqual([])
    expect(lampLit()).toBe(true)
  })

  it('tapping the cracked LED keeps the card; tapping another part shows its wires', () => {
    render(<Child start={launchPad(STRAIGHT)} />)
    tap(partEl('Floodlight'))
    expect(message()).toBe(TEXT)
    expect(document.querySelector('[data-follow-line]')).toBeNull()
    tap(partEl('Launch horn'))
    expect(card()).toBeNull()
    expect(document.querySelector('[data-follow-line]')).not.toBeNull()
  })

  it('a program’s pin set high pops an LED wired straight to it; a pin only reading does not', () => {
    const mc = { ...makeComponent('microcontroller', 1, { row: 7, col: 12 }), id: 'mc' }
    const pin = (wires, gpio) => ({
      ...launchPad([...wires, wire('g', 'led.cathode', 'mc.GND')], { extra: [mc] }),
      controls: { mc: { gpio } },
    })
    const straight = [wire('p', 'mc.GP0', 'led.anode')]
    const { rerender } = render(<Child key="low" start={pin(straight, { GP0: 0 })} />)
    expect(popped()).toEqual([])
    rerender(<Child key="high" start={pin(straight, { GP0: 1 })} />)
    expect(popped()).toEqual(['led'])
    const reads = [...straight, wire('q', 'mc.3V3', 'res.a'), toLed]
    rerender(<Child key="reads" start={pin(reads, {})} />)
    expect(popped()).toEqual([])
    expect(lampLit()).toBe(true)
  })

  it('never on the Builder’s setup board', () => {
    render(<Child setupMode start={launchPad(STRAIGHT)} />)
    expect(popped()).toEqual([])
  })

  it('scores the board as before: a popped LED still counts as powered', () => {
    const check = { type: 'circuit_component_powered', component: { type: 'led' } }
    expect(evaluateElectronicsCheck(check, launchPad(STRAIGHT))).toBe(true)
  })
})

describe('Electronics: the pop on the student’s and the tutor’s screens', () => {
  const task = { id: 1, ledBurnout: true, starterCircuit: launchPad(NOT_YET) }
  const student = (board, props) => (
    <StudentWorkspace
      lesson={{ id: 'l', tasks: [task] }}
      task={task}
      cs={{
        code: serializeCircuit(board),
        handleCodeChange: vi.fn(),
        readSavedTaskCode: () => null,
      }}
      {...props}
    />
  )
  const tutor = (board, props) => (
    <TeacherLiveView
      task={task}
      student={{ anonymousId: 's' }}
      displayState={serializeCircuit(board)}
      showOutput={false}
      {...props}
    />
  )

  it('the task’s ledBurnout switches it on for the student, never in free play', () => {
    const { rerender } = render(student(launchPad(STRAIGHT)))
    expect(popped()).toEqual(['led'])
    rerender(student(launchPad(STRAIGHT), { isSandbox: true }))
    expect(popped()).toEqual([])
  })

  it('a saved board that loads a moment after the screen opens does not puff', () => {
    const { rerender } = render(student(launchPad(NOT_YET)))
    rerender(student(launchPad(STRAIGHT)))
    expect(popped()).toEqual(['led'])
    expect(puff()).toBeNull()
  })

  it('the tutor sees it live, before any check, with no Undo even while editing', () => {
    const onChange = vi.fn()
    const { rerender } = render(tutor(launchPad(NOT_YET), { onChange }))
    expect(popped()).toEqual([])
    rerender(tutor(launchPad(STRAIGHT), { onChange }))
    expect(popped()).toEqual(['led'])
    expect(puff()).not.toBeNull()
    expect(message()).toBe(TEXT)
    expect(undo()).toBeNull()
    expect(onChange).not.toHaveBeenCalled()

    rerender(tutor(launchPad(NOT_YET), { onChange, readOnly: false }))
    drawWire('bat.positive', 'led.anode')
    expect(undo()).toBeNull()
  })

  it('not on a session sandbox board', () => {
    render(tutor(launchPad(STRAIGHT), { isInSandbox: true }))
    expect(popped()).toEqual([])
  })
})
