import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsWorkspace from '../ElectronicsWorkspace.jsx'
import StudentWorkspace from '../StudentWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

// Fun moment (tap a part to follow its wires; Ryan's yes to sketch C, 22 Dec 2026): Sam's launch
// panel has seven wires that share lanes. He taps the Launch horn: its wires light up blue,
// everything else fades, and one line reads "Battery + → Horn button → Launch horn → Battery −".
// He taps the horn again (or the empty board) and the whole board is back. Holding the horn button
// still sounds the horn: a press on a control never starts following.

function launchPanel() {
  const part = (type, id, label, row, col, extra) => ({
    ...makeComponent(type, 1, { row, col }),
    id,
    label,
    ...extra,
  })
  const wire = (id, from, to) => ({ id, from, to, color: '#ef4444' })
  return {
    ...DEFAULT_CIRCUIT,
    components: [
      part('battery', 'bat', 'Battery', 2, 2),
      part('resistor', 'res', 'Resistor', 2, 8, { locked: true }),
      part('led', 'led', 'Floodlight', 2, 14),
      part('slide_switch', 'sw', 'Switch', 6, 8),
      part('push_button', 'btn', 'Horn button', 10, 2),
      part('buzzer', 'horn', 'Launch horn', 10, 14),
    ],
    wires: [
      wire('w0', 'res.b', 'led.anode'),
      wire('w1', 'bat.positive', 'res.a'),
      wire('w3', 'led.cathode', 'sw.a'),
      wire('w4', 'sw.b', 'bat.negative'),
      wire('w5', 'bat.positive', 'btn.a'),
      wire('w6', 'btn.b', 'horn.positive'),
      wire('w7', 'horn.negative', 'bat.negative'),
    ],
  }
}

const HORN_LINE = 'Battery + → Horn button → Launch horn → Battery −'
const part = (label) =>
  [...document.querySelectorAll('[data-component]')].find((el) => el.textContent.includes(label))
const line = () => document.querySelector('[data-follow-line]')?.textContent ?? null
const lit = () =>
  [...document.querySelectorAll('[data-follow-wire]')].map((el) => el.dataset.followWire).sort()
const faded = (label) => Number(part(label).style.opacity || 1) < 1
const board = () => part('Battery').parentElement
const partPanel = () => screen.queryByRole('complementary', { name: 'Part details' })

// A real tap: down and up, then the click browsers send either to the part or to the board.
function tap(target, { clickOn = target } = {}) {
  const at = { button: 0, pointerId: 1, clientX: 100, clientY: 100 }
  fireEvent.pointerDown(target, at)
  fireEvent.pointerUp(target, at)
  fireEvent.click(clickOn, { ...at, detail: 1 })
}

function Child({ onChange, ...props }) {
  const [circuit, setCircuit] = useState(launchPanel)
  function change(next) {
    onChange?.(next)
    setCircuit(next)
  }
  return <ElectronicsWorkspace circuit={circuit} onChange={change} {...props} />
}

function expectHornFollowed() {
  expect(line()).toBe(HORN_LINE)
  expect(lit()).toEqual(['w5', 'w6', 'w7'])
  expect(['Floodlight', 'Resistor', 'Switch'].map(faded)).toEqual([true, true, true])
  expect(['Battery', 'Horn button', 'Launch horn'].map(faded)).toEqual([false, false, false])
}

function expectWholeBoard() {
  expect(line()).toBeNull()
  expect(lit()).toEqual([])
  expect(faded('Floodlight')).toBe(false)
}

describe('Electronics: tap a part to follow its wires', () => {
  it('lights the horn’s wires, fades the rest and reads the path; a second tap clears it', () => {
    render(<Child />)
    expectWholeBoard()
    tap(part('Launch horn'))
    expectHornFollowed()
    expect(partPanel()).not.toBeNull()
    tap(part('Launch horn'))
    expectWholeBoard()
    expect(partPanel()).toBeNull()
  })

  it('works the same when the browser sends the click to the board', () => {
    render(<Child />)
    tap(part('Launch horn'), { clickOn: board() })
    expectHornFollowed()
    tap(part('Launch horn'), { clickOn: board() })
    expectWholeBoard()
  })

  it('Close on the part’s panel keeps the path lit on the full-width board', () => {
    render(<Child />)
    tap(part('Launch horn'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(partPanel()).toBeNull()
    expectHornFollowed()
    // The part is no longer selected: Delete must not take it.
    fireEvent.keyDown(board(), { key: 'Delete' })
    expect(part('Launch horn')).toBeTruthy()
    tap(part('Launch horn'))
    expectWholeBoard()
    expect(partPanel()).toBeNull()

    tap(part('Launch horn'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.keyDown(board(), { key: 'Escape' })
    expectWholeBoard()
  })

  it('a tap on the empty board clears it; dragging the board about does not', () => {
    render(<Child />)
    tap(part('Launch horn'))
    const at = { button: 0, pointerId: 1, clientX: 300, clientY: 300 }
    fireEvent.pointerDown(board(), at)
    fireEvent.pointerUp(board(), { ...at, clientX: 360 })
    expectHornFollowed()
    tap(board())
    expectWholeBoard()
  })

  it('tapping another part, fixed ones too, follows that one instead', () => {
    render(<Child />)
    tap(part('Launch horn'))
    tap(part('Resistor'))
    expect(line()).toBe('Battery + → Resistor → Floodlight → Switch → Battery −')
    expect(lit()).toEqual(['w0', 'w1', 'w3', 'w4'])
  })

  it('pressing the horn button or flipping the switch works them and follows nothing', () => {
    const onChange = vi.fn()
    render(<Child onChange={onChange} />)
    tap(part('Horn button').querySelector('[data-control-action]'))
    expect(onChange.mock.calls.map(([next]) => next.controls.btn.pressed)).toEqual([true, false])
    tap(part('Switch').querySelector('[data-control-action]'))
    expect(onChange.mock.calls.at(-1)[0].controls.sw.closed).toBe(true)
    expectWholeBoard()

    // While the horn is followed, holding its button leaves the lit path alone.
    tap(part('Launch horn'))
    tap(part('Horn button').querySelector('[data-control-action]'))
    expectHornFollowed()
  })

  it('dragging a part follows nothing, and tapping a wire swaps the path for that wire', () => {
    render(<Child />)
    const at = { button: 0, pointerId: 1, clientX: 100, clientY: 100 }
    fireEvent.pointerDown(part('Launch horn'), at)
    fireEvent.pointerMove(board(), { ...at, clientX: 180 })
    fireEvent.pointerUp(board(), { ...at, clientX: 180 })
    expectWholeBoard()

    tap(part('Launch horn'))
    fireEvent.pointerDown(document.querySelector('[data-wire-hit]'), { button: 0 })
    expectWholeBoard()
    expect(screen.getByText('Delete wire')).toBeInTheDocument()
  })

  it('keeps up when a wire of the path is deleted', () => {
    const { rerender } = render(<ElectronicsWorkspace circuit={launchPanel()} />)
    tap(part('Launch horn'))
    const cut = launchPanel()
    cut.wires = cut.wires.filter((wire) => wire.id !== 'w7')
    rerender(<ElectronicsWorkspace circuit={cut} />)
    expect(line()).toMatch(/not on a full path/)
    expect(lit()).toEqual(['w5', 'w6'])
  })

  it('a short circuit keeps its red glow: its wires are not painted blue', () => {
    const shorted = launchPanel()
    shorted.wires.push({ id: 's', from: 'bat.positive', to: 'bat.negative' })
    render(<ElectronicsWorkspace circuit={shorted} />)
    tap(part('Launch horn'))
    expect(line()).toMatch(/short circuit/)
    expect(lit()).toEqual(['w5', 'w6', 'w7'])
  })

  it('Escape clears the path after the panel is closed, from wherever the focus went', () => {
    render(<Child />)
    tap(part('Launch horn'))
    const close = screen.getByRole('button', { name: 'Close' })
    close.focus() // as a real press does; the button then goes with its panel
    fireEvent.click(close)
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expectWholeBoard()
  })

  it('deleting the followed part or pressing Reset gives the whole board back', () => {
    const onReset = vi.fn()
    const { rerender } = render(<Child key="a" />)
    tap(part('Launch horn'))
    fireEvent.keyDown(board(), { key: 'Delete' })
    expect(part('Launch horn')).toBeUndefined()
    expectWholeBoard()
    // The same board again, as after a reset: the horn is back, but not followed.
    rerender(<Child key="b" onReset={onReset} />)
    tap(part('Launch horn'))
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(onReset).toHaveBeenCalled()
    expectWholeBoard()
  })

  it('a deleted part that comes back under the same name is not followed', () => {
    const { rerender } = render(<ElectronicsWorkspace circuit={launchPanel()} />)
    tap(part('Launch horn'))
    fireEvent.keyDown(board(), { key: 'Delete' })
    rerender(<ElectronicsWorkspace circuit={{ ...launchPanel(), components: [] }} />)
    rerender(<ElectronicsWorkspace circuit={launchPanel()} />)
    expectWholeBoard()
  })

  it('adding a part or starting a wire gives the whole board back: new things are never faded', () => {
    render(<Child availableComponents={['push_button']} />)
    tap(part('Launch horn'))
    fireEvent.click(document.querySelector('button[draggable]'))
    expectWholeBoard()
    tap(part('Launch horn'))
    fireEvent.pointerDown(document.querySelector('[data-pin-ref="led.anode"]'), { button: 0 })
    expectWholeBoard()
  })

  it('a press that began on the button’s cap works it, even when the cap moves from under it', () => {
    render(<Child />)
    const at = { button: 0, pointerId: 1, clientX: 100, clientY: 100 }
    fireEvent.pointerDown(part('Horn button').querySelector('[data-control-action]'), at)
    fireEvent.pointerUp(part('Horn button'), at)
    fireEvent.click(part('Horn button'), { ...at, detail: 1 })
    expectWholeBoard()
  })

  it('the button’s name, over the top of its cap, lets a press through to the cap', () => {
    render(<Child />)
    expect(part('Horn button').querySelector('strong').style.pointerEvents).toBe('none')
    expect(part('Launch horn').querySelector('strong').style.pointerEvents).toBe('')
  })

  it('a new part never takes the id of one already there', () => {
    const onChange = vi.fn()
    render(<Child onChange={onChange} availableComponents={['push_button']} />)
    const add = document.querySelector('button[draggable]')
    fireEvent.click(add) // push_button2: Horn button is already one
    fireEvent.click(add) // push_button3
    const [first] = [...document.querySelectorAll('[data-component]')].filter((el) =>
      /Button/.test(el.textContent)
    )
    tap(first)
    fireEvent.keyDown(board(), { key: 'Delete' })
    fireEvent.click(add)
    const ids = onChange.mock.calls.at(-1)[0].components.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('the tutor taps a part on the student’s board and sees the same, with nothing written', () => {
    const onChange = vi.fn()
    render(
      <TeacherLiveView
        task={{}}
        displayState={serializeCircuit(launchPanel())}
        onChange={onChange}
        showOutput={false}
      />
    )
    tap(part('Launch horn'))
    expectHornFollowed()
    // Read only, the button's cap is part of the part: a tap there follows it too.
    tap(part('Horn button').querySelector('[data-control-action]'))
    expect(line()).toBe(HORN_LINE)
    tap(part('Horn button'))
    expectWholeBoard()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('the Builder’s setup board never fades', () => {
    render(<Child setupMode />)
    tap(part('Launch horn'))
    tap(part('Launch horn'))
    expectWholeBoard()
    expect(partPanel()).not.toBeNull()
  })
})

describe('Electronics: the lit path stays with what was lit', () => {
  it('dragging a part off the lit path gives the whole board back', () => {
    render(<Child />)
    tap(part('Launch horn'))
    const at = { button: 0, pointerId: 1, clientX: 100, clientY: 100 }
    fireEvent.pointerDown(part('Floodlight'), at)
    fireEvent.pointerMove(board(), { ...at, clientX: 103 })
    expectHornFollowed()
    fireEvent.pointerMove(board(), { ...at, clientX: 180 })
    expectWholeBoard()
  })

  it.each([
    ['the teacher goes live', { isForcedTeacherLive: true }],
    ['the tutor starts editing', { isTeacherEditing: true }],
  ])('clears the path and the panel when %s', (_, change) => {
    const code = serializeCircuit(launchPanel())
    const cs = { code, handleCodeChange() {}, readSavedTaskCode: () => null }
    const view = (props) => (
      <StudentWorkspace
        lesson={{ tasks: [] }}
        task={{}}
        cs={cs}
        displayCode={code}
        teacherLiveCode={code}
        {...props}
      />
    )
    const { rerender } = render(view())
    tap(part('Launch horn'))
    expectHornFollowed()
    rerender(view(change))
    expectWholeBoard()
    expect(partPanel()).toBeNull()
  })
})
