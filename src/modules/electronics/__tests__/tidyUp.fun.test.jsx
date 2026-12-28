import React, { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsWorkspace from '../ElectronicsWorkspace.jsx'
import StudentWorkspace from '../StudentWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import { DEFAULT_CIRCUIT, makeComponent, parseCircuit, serializeCircuit } from '../circuit.js'

// Fun moment (Ryan's "Yes hops and tidy", 22 Dec 2026): Sam's launch panel works but looks like
// spaghetti. He presses ✨ Tidy up: the floodlight's parts jump into one row and the horn's into
// another, every wire still joined to the same pins. The button now says Undo tidy; he presses it
// and his own layout is back exactly as it was. His tutor's copy moves with him.

function messy(extra = {}) {
  const part = (type, id, row, col) => ({
    ...makeComponent(type, 1, { row, col }),
    id,
    ...extra[id],
  })
  const wire = (id, from, to) => ({ id, from, to, color: '#ef4444' })
  return {
    ...DEFAULT_CIRCUIT,
    board: { rows: 14, cols: 20 },
    components: [
      part('battery', 'bat', 7, 14),
      part('resistor', 'res', 6, 17),
      part('led', 'led', 11, 16),
      part('slide_switch', 'sw', 4, 4),
      part('push_button', 'btn', 12, 8),
      part('buzzer', 'horn', 9, 2),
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
const spots = (circuit) => circuit.components.map(({ id, position }) => [id, position])
const tidyButton = () => screen.queryByRole('button', { name: /Tidy up/ })
const undoButton = () => screen.queryByRole('button', { name: /Undo tidy/ })

function Child({ start = messy(), onChange, ...props }) {
  const [circuit, setCircuit] = useState(start)
  const change = (next) => {
    onChange(next)
    setCircuit(next)
  }
  return <ElectronicsWorkspace circuit={circuit} onChange={change} {...props} />
}

describe('Electronics: Tidy up', () => {
  it('lines the parts up in one go, wiring untouched, and Undo tidy puts them back exactly', () => {
    const onChange = vi.fn()
    render(<Child onChange={onChange} />)
    fireEvent.click(tidyButton())
    expect(onChange).toHaveBeenCalledTimes(1)
    const [tidied] = onChange.mock.calls[0]
    expect(spots(tidied)).not.toEqual(spots(messy()))
    expect({ ...tidied, components: null }).toEqual({ ...parseCircuit(messy()), components: null })
    const row = (id) => tidied.components.find((c) => c.id === id).position.row
    expect([row('led'), row('sw')]).toEqual([row('res'), row('res')])
    expect(row('horn')).toBe(row('btn'))

    expect(tidyButton()).toBeNull()
    fireEvent.click(undoButton())
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.calls[1][0]).toEqual(parseCircuit(messy()))
    expect(tidyButton()).not.toBeNull()
  })

  it('Undo stays while he works the switch and looks at another tab, and goes once he moves on', () => {
    const onChange = vi.fn()
    render(<Child onChange={onChange} showCodeTab />)
    fireEvent.click(tidyButton())
    fireEvent.click(document.querySelector('[aria-label="Switch open"]'))
    expect(undoButton()).not.toBeNull()
    const led = [...document.querySelectorAll('[data-component]')].find((el) =>
      /^LED|LED$/.test(el.textContent)
    )
    const at = { button: 0, pointerId: 1, clientX: 100, clientY: 100 }
    fireEvent.pointerDown(led, at)
    fireEvent.pointerMove(led.parentElement, { ...at, clientX: 100, clientY: 260 })
    fireEvent.pointerUp(led.parentElement, { ...at, clientX: 100, clientY: 260 })
    expect(undoButton()).toBeNull()
    expect(tidyButton()).not.toBeNull()
  })

  it('Undo keeps the switch as he left it', () => {
    const onChange = vi.fn()
    render(<Child onChange={onChange} />)
    fireEvent.click(tidyButton())
    fireEvent.click(document.querySelector('[aria-label="Switch open"]'))
    fireEvent.click(undoButton())
    const last = onChange.mock.calls.at(-1)[0]
    expect(spots(last)).toEqual(spots(messy()))
    expect(last.controls.sw.closed).toBe(true)
  })

  it('a locked part stays put; a board it cannot make neater is left alone and says so', () => {
    const onChange = vi.fn()
    const { unmount } = render(
      <Child
        onChange={onChange}
        start={messy({ res: { locked: true, position: { row: 2, col: 8 } } })}
      />
    )
    fireEvent.click(tidyButton())
    const { position } = onChange.mock.calls[0][0].components.find((c) => c.id === 'res')
    expect(position).toEqual({ row: 2, col: 8 })
    unmount()

    const same = vi.fn()
    render(<Child onChange={same} start={onChange.mock.calls[0][0]} />)
    fireEvent.click(tidyButton())
    expect(same).not.toHaveBeenCalled()
    expect(screen.getByText('As neat as it gets')).toBeInTheDocument()
  })

  it('makes way for the follow line, which shares its place, and comes back after', () => {
    render(<Child onChange={vi.fn()} />)
    const battery = () => document.querySelector('[data-component]')
    fireEvent.click(battery(), { detail: 0 })
    expect(document.querySelector('[data-follow-line]')).not.toBeNull()
    expect(tidyButton()).toBeNull()
    fireEvent.click(battery(), { detail: 0 })
    expect(tidyButton()).not.toBeNull()
  })

  it('is not offered with nothing to move, on a read-only board or on the Builder’s', () => {
    const offered = (circuit, props) => {
      const { unmount } = render(<ElectronicsWorkspace circuit={circuit} {...props} />)
      const shown = !!tidyButton()
      unmount()
      return shown
    }
    expect(offered(messy())).toBe(true)
    expect(offered(messy(), { readOnly: true })).toBe(false)
    expect(offered(messy(), { setupMode: true })).toBe(false)
    expect(offered({ ...messy(), components: [], wires: [] })).toBe(false)
    const fixed = Object.fromEntries(messy().components.map(({ id }) => [id, { locked: true }]))
    expect(offered(messy(fixed))).toBe(false)
  })

  it('saves and syncs as one ordinary change to his board, as moving a part does', () => {
    const handleCodeChange = vi.fn()
    const task = { id: 1, starterCircuit: messy() }
    render(
      <StudentWorkspace
        lesson={{ id: 'l', tasks: [task] }}
        task={task}
        cs={{ code: serializeCircuit(messy()), handleCodeChange, readSavedTaskCode: () => null }}
      />
    )
    fireEvent.click(tidyButton())
    expect(handleCodeChange).toHaveBeenCalledTimes(1)
    const [saved] = handleCodeChange.mock.calls[0]
    expect(spots(JSON.parse(saved))).not.toEqual(spots(messy()))
  })

  it('the tutor sees it on a watched board, and can tidy only while editing it', () => {
    const onChange = vi.fn()
    const view = (props) => (
      <TeacherLiveView
        task={{}}
        displayState={serializeCircuit(messy())}
        showOutput={false}
        {...props}
      />
    )
    const { rerender } = render(view({ onChange }))
    expect(tidyButton()).toBeNull()
    rerender(view({ onChange, readOnly: false }))
    fireEvent.click(tidyButton())
    expect(spots(JSON.parse(onChange.mock.calls[0][0]))).not.toEqual(spots(messy()))
  })
})
