import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

// Fun moment (Electronics parity for the Mini Electronics trial, row 1688, Ryan's yes 21 Dec
// 2026): Sam opens the Safety Key board on a 1280x800 laptop. The whole board is his: no side
// panel has opened by itself over the lamps and the engine, so when he presses Run he sees the
// countdown and the engine spin. He taps the Engine to read about it, and one tap on Close gives
// him the board back. The tutor watching him sees the same board, nothing opened.

function safetyKeyBoard() {
  const pico = makeComponent('microcontroller', 1, { row: 4, col: 2 })
  const red = { ...makeComponent('led', 1, { row: 1, col: 12 }), id: 'red', label: 'Red' }
  const engine = { ...makeComponent('motor', 1, { row: 13, col: 20 }), id: 'engine' }
  engine.label = 'Engine'
  return {
    ...DEFAULT_CIRCUIT,
    components: [pico, red, engine],
    wires: [
      { id: 'w0', from: `${pico.id}.GP0`, to: 'red.anode', color: '#2563eb' },
      { id: 'w1', from: 'red.cathode', to: `${pico.id}.GND`, color: '#111827' },
    ],
  }
}

function makeCs(code) {
  return {
    code,
    output: '',
    runStatus: null,
    running: false,
    checkPassed: false,
    handleCodeChange: vi.fn(),
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleSubmit: vi.fn(),
    handleResetCode: vi.fn(),
    readSavedTaskCode: vi.fn(() => null),
    publishOutputCollapsed: vi.fn(),
  }
}

function renderChild(task = {}, cs = makeCs(serializeCircuit(safetyKeyBoard()))) {
  render(
    <StudentWorkspace
      lesson={{ type: 'electronics', tasks: [task] }}
      task={task}
      cs={cs}
      viewingTaskId={null}
      isViewingPrev={false}
      isForcedTeacherLive={false}
      isTeacherEditing={false}
    />
  )
  return cs
}

const partPanel = () => screen.queryByRole('complementary', { name: 'Part details' })
const part = (label) =>
  [...document.querySelectorAll('[data-component]')].find((el) => el.textContent.includes(label))

describe('Electronics: the board is the child’s until they open a part', () => {
  it('opens with nothing selected, so the side panel never covers the lamps and engine', () => {
    renderChild()
    expect(partPanel()).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Micro Controller' })).toBeNull()
  })

  it('opens the panel on a tap, and one tap on Close gives the board back', () => {
    renderChild()
    fireEvent.click(part('Engine'))
    const panel = partPanel()
    expect(within(panel).getByRole('heading', { name: 'Engine' })).toBeInTheDocument()

    fireEvent.click(within(panel).getByRole('button', { name: 'Close' }))
    expect(partPanel()).toBeNull()
  })

  it('closes on Escape too', () => {
    renderChild()
    fireEvent.click(part('Engine'))
    fireEvent.keyDown(partPanel(), { key: 'Escape' })
    expect(partPanel()).toBeNull()
  })

  it('after a wire is deleted, the panel closes rather than jumping to the first part', () => {
    const cs = renderChild()
    // A wire's hit path: select it, delete it from the panel.
    const hit = document.querySelector('[data-wire-hit]')
    fireEvent.pointerDown(hit, { button: 0 })
    fireEvent.click(within(partPanel()).getByRole('button', { name: 'Delete wire' }))
    expect(cs.handleCodeChange).toHaveBeenCalled()
    expect(partPanel()).toBeNull()
  })

  it('the tutor watching sees the same open board, nothing selected', () => {
    render(
      <TeacherLiveView
        task={{}}
        displayState={serializeCircuit(safetyKeyBoard())}
        readOnly
        showOutput={false}
      />
    )
    expect(partPanel()).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Micro Controller' })).toBeNull()
  })
})
