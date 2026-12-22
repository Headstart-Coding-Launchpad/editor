import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsWorkspace, {
  TOUCH_FIT_MIN_SCALE,
  boardFitScale,
} from '../ElectronicsWorkspace.jsx'
import { DEFAULT_CIRCUIT, makeComponent } from '../circuit.js'

function potentiometerCircuit(componentOverrides = {}) {
  const pot = { ...makeComponent('potentiometer', 1, { row: 2, col: 2 }), ...componentOverrides }
  return {
    ...DEFAULT_CIRCUIT,
    components: [pot],
    controls: { [pot.id]: { value: 50 } },
  }
}

function dragSlider(handle) {
  fireEvent.pointerDown(handle, { button: 0, clientX: 100, clientY: 100 })
  fireEvent.pointerMove(handle, { clientX: 116, clientY: 100 })
  fireEvent.pointerUp(handle, { clientX: 116, clientY: 100 })
}

describe('ElectronicsWorkspace — on-canvas potentiometer slider', () => {
  it('drags the slider handle to update the potentiometer value via the same onControl/update path', () => {
    const circuit = potentiometerCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    const handle = document.querySelector('[data-component] circle[data-control-action]')
    expect(handle).toBeTruthy()

    dragSlider(handle)

    expect(onChange).toHaveBeenCalled()
    const lastCircuit = onChange.mock.calls.at(-1)[0]
    expect(lastCircuit.controls[circuit.components[0].id].value).toBe(75)
  })

  it('does not change the value when the workspace is read-only', () => {
    const circuit = potentiometerCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} readOnly />)

    const handle = document.querySelector('[data-component] circle[data-control-action]')
    dragSlider(handle)

    expect(onChange).not.toHaveBeenCalled()
  })

  it('still turns a locked ("Fixed") potentiometer outside setup mode — the lock freezes structure, not operation', () => {
    const circuit = potentiometerCircuit({ locked: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} setupMode={false} />)

    const handle = document.querySelector('[data-component] circle[data-control-action]')
    dragSlider(handle)

    expect(onChange).toHaveBeenCalled()
    const lastCircuit = onChange.mock.calls.at(-1)[0]
    expect(lastCircuit.controls[circuit.components[0].id].value).toBe(75)
    // Operating it must not have moved or otherwise restructured the part.
    expect(lastCircuit.components[0].position).toEqual(circuit.components[0].position)
  })

  it('allows dragging a locked potentiometer while in setup mode (builder)', () => {
    const circuit = potentiometerCircuit({ locked: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} setupMode />)

    const handle = document.querySelector('[data-component] circle[data-control-action]')
    dragSlider(handle)

    expect(onChange).toHaveBeenCalled()
  })
})

function wireCircuit(locked) {
  const battery = makeComponent('battery', 1, { row: 1, col: 1 })
  const led = makeComponent('led', 1, { row: 2, col: 4 })
  return {
    ...DEFAULT_CIRCUIT,
    components: [battery, led],
    wires: [
      {
        id: 'wire1',
        from: `${battery.id}.positive`,
        to: `${led.id}.anode`,
        color: '#ef4444',
        locked,
      },
    ],
  }
}

function selectWire() {
  const hit = document.querySelector('[data-wire-hit]')
  fireEvent.pointerDown(hit, { button: 0 })
}

describe('ElectronicsWorkspace — lockable wires', () => {
  it('renders and connects a locked wire normally', () => {
    const circuit = wireCircuit(true)
    render(<ElectronicsWorkspace circuit={circuit} onChange={vi.fn()} />)

    expect(document.querySelectorAll('[data-wire-hit]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-pin-ref]').length).toBeGreaterThan(0)
  })

  it('blocks deleting a locked wire via the Delete key and the inspector button', () => {
    const circuit = wireCircuit(true)
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    selectWire()
    expect(screen.getByText('Wire')).toBeInTheDocument()
    const deleteButton = screen.getByText('Delete wire')
    expect(deleteButton).toBeDisabled()

    const board = document.querySelector('[tabindex]')
    fireEvent.keyDown(board, { key: 'Delete' })

    expect(onChange).not.toHaveBeenCalled()
    expect(document.querySelectorAll('[data-wire-hit]')).toHaveLength(1)
  })

  it('blocks recoloring a locked wire', () => {
    const circuit = wireCircuit(true)
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    selectWire()
    // The palette also renders a "Wire colour" select for new wires; the
    // inspector's select for the currently-selected wire renders after it.
    const colorSelect = screen.getAllByRole('combobox').at(-1)
    expect(colorSelect).toBeDisabled()

    fireEvent.change(colorSelect, { target: { value: '#111827' } })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('allows deleting and recoloring an unlocked wire', () => {
    const circuit = wireCircuit(false)
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    selectWire()
    const colorSelect = screen.getAllByRole('combobox').at(-1)
    expect(colorSelect).not.toBeDisabled()
    fireEvent.change(colorSelect, { target: { value: '#111827' } })
    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.calls.at(-1)[0].wires[0].color).toBe('#111827')

    onChange.mockClear()
    const deleteButton = screen.getByText('Delete wire')
    expect(deleteButton).not.toBeDisabled()
    fireEvent.click(deleteButton)

    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.calls.at(-1)[0].wires).toHaveLength(0)
  })

  it('shows a "Fixed for students" lock checkbox in the wire inspector during setup', () => {
    const circuit = wireCircuit(false)
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} setupMode />)

    selectWire()
    const lockCheckbox = screen.getByLabelText('Fixed for students')
    expect(lockCheckbox).not.toBeChecked()

    fireEvent.click(lockCheckbox)

    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.calls.at(-1)[0].wires[0].locked).toBe(true)
  })
})

describe('ElectronicsWorkspace — onTabChange reporting (teacher live-status badge)', () => {
  it('reports the initial tab and each tab switch', () => {
    const onTabChange = vi.fn()
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        onTabChange={onTabChange}
      />
    )

    expect(onTabChange).toHaveBeenCalledWith('breadboard')

    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))
    expect(onTabChange).toHaveBeenLastCalledWith('code')

    fireEvent.click(screen.getByRole('button', { name: 'Breadboard' }))
    expect(onTabChange).toHaveBeenLastCalledWith('breadboard')
  })

  it('reports the externally controlled tab (teacher live view) without local clicks', () => {
    const onTabChange = vi.fn()
    const { rerender } = render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        activeTab="breadboard"
        onTabChange={onTabChange}
      />
    )
    expect(onTabChange).toHaveBeenLastCalledWith('breadboard')

    rerender(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        activeTab="code"
        onTabChange={onTabChange}
      />
    )
    expect(onTabChange).toHaveBeenLastCalledWith('code')
  })
})

describe('ElectronicsWorkspace — highlightedTabs (teacher highlight)', () => {
  it('pulses only the tab button named in highlightedTabs', () => {
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        highlightedTabs={['code']}
      />
    )

    expect(screen.getByRole('button', { name: 'Breadboard' })).not.toHaveClass(
      'pane-highlight-pulse'
    )
    expect(screen.getByRole('button', { name: 'MicroPython' })).toHaveClass('pane-highlight-pulse')
  })

  it('pulses nothing when highlightedTabs is omitted', () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} showCodeTab />)

    expect(screen.getByRole('button', { name: 'Breadboard' })).not.toHaveClass(
      'pane-highlight-pulse'
    )
    expect(screen.getByRole('button', { name: 'MicroPython' })).not.toHaveClass(
      'pane-highlight-pulse'
    )
  })
})

describe('ElectronicsWorkspace — forcedTab (teacher force-switch)', () => {
  it('jumps to the forced tab once, then lets the student navigate away freely afterward', () => {
    const { rerender } = render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        forcedTab="code"
        forcedTabToken={1}
      />
    )
    expect(screen.getByRole('button', { name: 'MicroPython' })).toHaveClass('is-active')

    fireEvent.click(screen.getByRole('button', { name: 'Breadboard' }))
    expect(screen.getByRole('button', { name: 'Breadboard' })).toHaveClass('is-active')

    // Re-rendering with the SAME token must not snap it back to "code" — a force isn't a lock.
    rerender(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        forcedTab="code"
        forcedTabToken={1}
      />
    )
    expect(screen.getByRole('button', { name: 'Breadboard' })).toHaveClass('is-active')

    // A genuinely new token (different pushedAt) does jump again.
    rerender(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        forcedTab="code"
        forcedTabToken={2}
      />
    )
    expect(screen.getByRole('button', { name: 'MicroPython' })).toHaveClass('is-active')
  })

  it('does not force-jump while activeTab is actively controlling the tab (teacher live view)', () => {
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        activeTab="breadboard"
        forcedTab="code"
        forcedTabToken={1}
      />
    )
    expect(screen.getByRole('button', { name: 'Breadboard' })).toHaveClass('is-active')
  })
})

describe('ElectronicsWorkspace — breadboard zoom', () => {
  it('starts at 100% and zooms in/out via the toolbar buttons, clamped to the 30–150% range', () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} />)

    expect(screen.getByText('100%')).toBeInTheDocument()

    const zoomIn = screen.getByLabelText('Zoom in')
    const zoomOut = screen.getByLabelText('Zoom out')

    for (let i = 0; i < 10; i++) fireEvent.click(zoomIn)
    expect(screen.getByText('150%')).toBeInTheDocument()

    for (let i = 0; i < 20; i++) fireEvent.click(zoomOut)
    expect(screen.getByText('30%')).toBeInTheDocument()
  })

  it('zooms with Ctrl+wheel but leaves plain wheel scrolling alone', () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} />)

    const boardWrap = document.querySelector('[tabindex]').parentElement.parentElement

    fireEvent.wheel(boardWrap, { deltaY: -100, ctrlKey: true })
    expect(screen.getByText('110%')).toBeInTheDocument()

    fireEvent.wheel(boardWrap, { deltaY: 100 })
    expect(screen.getByText('110%')).toBeInTheDocument()
  })

  it('returns to a fitted board via the always-available Fit button', () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} />)

    // Fit replaced Reset and is always offered - the fitted scale is not necessarily
    // 100%, so "reset to 100%" was never the useful action.
    const fitBtn = screen.getByText('Fit')
    expect(fitBtn).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Zoom in'))
    expect(screen.getByText('110%')).toBeInTheDocument()

    fireEvent.click(fitBtn)
    // jsdom reports a zero-sized pane, so fitting cannot compute a scale and the manual
    // zoom is left alone; the button must still be present and must not throw.
    expect(screen.getByText('Fit')).toBeInTheDocument()
  })
})

function buttonCircuit(componentOverrides = {}) {
  const button = { ...makeComponent('push_button', 1, { row: 2, col: 2 }), ...componentOverrides }
  return { ...DEFAULT_CIRCUIT, components: [button], controls: {} }
}

describe('ElectronicsWorkspace — locked ("Fixed") parts stay operable', () => {
  it('presses and releases a locked push button on the canvas', () => {
    const circuit = buttonCircuit({ locked: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    const cap = document.querySelector('[data-component] rect[data-control-action]')
    expect(cap).toBeTruthy()

    fireEvent.pointerDown(cap, { button: 0 })
    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].pressed).toBe(true)

    fireEvent.pointerUp(cap, { button: 0 })
    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].pressed).toBe(false)
  })

  it('leaves the inspector Pressed toggle enabled for a locked push button but omits Rotate/Delete', () => {
    const circuit = buttonCircuit({ locked: true })
    render(<ElectronicsWorkspace circuit={circuit} onChange={vi.fn()} />)

    fireEvent.click(document.querySelector('[data-component]'))

    expect(screen.getByLabelText('Pressed')).not.toBeDisabled()
    // Structure controls a student can never use are left out rather than shown greyed.
    expect(screen.queryByText('Rotate 90 deg')).toBeNull()
    expect(screen.queryByText('Delete part')).toBeNull()
  })

  it('offers Rotate/Delete on an unlocked part, and in setup mode even when locked', () => {
    render(<ElectronicsWorkspace circuit={buttonCircuit()} onChange={vi.fn()} />)
    fireEvent.click(document.querySelector('[data-component]'))
    expect(screen.getByText('Rotate 90 deg')).not.toBeDisabled()
    expect(screen.getByText('Delete part')).not.toBeDisabled()
    cleanup()

    render(
      <ElectronicsWorkspace
        circuit={buttonCircuit({ locked: true })}
        onChange={vi.fn()}
        setupMode
      />
    )
    fireEvent.click(document.querySelector('[data-component]'))
    expect(screen.getByText('Rotate 90 deg')).not.toBeDisabled()
    expect(screen.getByText('Delete part')).not.toBeDisabled()
  })

  it('still refuses to drag a locked part even though its controls respond', () => {
    const circuit = buttonCircuit({ locked: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    const part = document.querySelector('[data-component]')
    const board = document.querySelector('[tabindex]')
    fireEvent.pointerDown(part, { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { clientX: 260, clientY: 220 })
    fireEvent.pointerUp(board, { clientX: 260, clientY: 220 })

    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps a read-only workspace fully inert — controls included', () => {
    const circuit = buttonCircuit({ locked: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} readOnly />)

    const cap = document.querySelector('[data-component] rect[data-control-action]')
    fireEvent.pointerDown(cap, { button: 0 })
    fireEvent.pointerUp(cap, { button: 0 })

    expect(onChange).not.toHaveBeenCalled()
  })
})

function switchCircuit(componentOverrides = {}, controls = {}) {
  const sw = { ...makeComponent('slide_switch', 1, { row: 2, col: 2 }), ...componentOverrides }
  return { ...DEFAULT_CIRCUIT, components: [sw], controls: { [sw.id]: controls } }
}

function switchBody() {
  return document.querySelector('[data-component] g[data-control-action]')
}

describe('ElectronicsWorkspace — slide switch hit target', () => {
  it('toggles when the grey body is clicked, not just the small knob', () => {
    const circuit = switchCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    const track = switchBody().querySelector('rect')
    expect(track).toBeTruthy()
    fireEvent.click(track)

    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].closed).toBe(true)
  })

  it('still toggles when the knob itself is clicked, and does not double-toggle', () => {
    const circuit = switchCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    fireEvent.click(switchBody().querySelector('circle'))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].closed).toBe(true)
  })

  it('toggles back off from the body when already closed', () => {
    const circuit = switchCircuit({}, { closed: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    fireEvent.click(switchBody().querySelector('rect'))

    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].closed).toBe(false)
  })

  it('toggles a locked ("Fixed") switch from its body', () => {
    const circuit = switchCircuit({ locked: true })
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    fireEvent.click(switchBody().querySelector('rect'))

    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].closed).toBe(true)
  })

  it('toggles from the keyboard via Enter and Space', () => {
    const circuit = switchCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    fireEvent.keyDown(switchBody(), { key: 'Enter' })
    expect(onChange.mock.calls.at(-1)[0].controls[circuit.components[0].id].closed).toBe(true)

    fireEvent.keyDown(switchBody(), { key: ' ' })
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('does not toggle in a read-only workspace', () => {
    const circuit = switchCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} readOnly />)

    fireEvent.click(switchBody().querySelector('rect'))
    fireEvent.keyDown(switchBody(), { key: 'Enter' })

    expect(onChange).not.toHaveBeenCalled()
  })

  // Positive control for the two "did not drag" assertions above and in the
  // locked-parts block: proves the drag machinery does fire in this environment,
  // so those tests cannot pass simply because dragging never works under jsdom.
  it('does drag an unlocked part when the press lands outside any control', () => {
    const circuit = switchCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    const part = document.querySelector('[data-component]')
    const board = document.querySelector('[tabindex]')
    fireEvent.pointerDown(part, { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { clientX: 300, clientY: 300 })
    fireEvent.pointerUp(board, { clientX: 300, clientY: 300 })

    expect(onChange).toHaveBeenCalled()
    expect(onChange.mock.calls.at(-1)[0].components[0].position).not.toEqual(
      circuit.components[0].position
    )
  })

  it('does not start a component drag when the switch body is pressed', () => {
    const circuit = switchCircuit()
    const onChange = vi.fn()
    render(<ElectronicsWorkspace circuit={circuit} onChange={onChange} />)

    const track = switchBody().querySelector('rect')
    const board =
      document.querySelector('[tabindex="0"][style]') ?? document.querySelector('[tabindex]')
    fireEvent.pointerDown(track, { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { clientX: 300, clientY: 300 })
    fireEvent.pointerUp(board, { clientX: 300, clientY: 300 })

    // Dragging never engaged, so the part did not move.
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('ElectronicsWorkspace — board chrome declutter', () => {
  it('drops the palette hint when the task supplies no draggable parts', () => {
    const { rerender } = render(
      <ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} availableComponents={[]} />
    )
    expect(screen.queryByText(/Drag a part onto the board/)).toBeNull()

    rerender(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        availableComponents={['led']}
      />
    )
    expect(screen.getByText(/Drag a part onto the board/)).toBeInTheDocument()
  })

  it('no longer renders the always-on status strip', () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} />)
    expect(screen.queryByText('0 motors on')).toBeNull()
    expect(screen.queryByText('0 buzzers on')).toBeNull()
    expect(screen.queryByText(/^0 parts$/)).toBeNull()
  })

  it('warns about a short circuit and marks the wire that causes it', () => {
    const battery = makeComponent('battery', 1, { row: 2, col: 2 })
    const circuit = {
      ...DEFAULT_CIRCUIT,
      components: [battery],
      wires: [
        {
          id: 'w1',
          from: `${battery.id}.positive`,
          to: `${battery.id}.negative`,
          color: '#ef4444',
        },
      ],
    }
    render(<ElectronicsWorkspace circuit={circuit} onChange={vi.fn()} />)

    expect(screen.getByText(/Short circuit/)).toBeInTheDocument()
    expect(document.querySelector('[data-component]').style.borderColor).toBe('rgb(239, 68, 68)')
  })

  it('says nothing about shorts on a healthy board', () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} />)
    expect(screen.queryByText(/Short circuit/)).toBeNull()
  })

  it('shows GPIO pin names as plain labels for students and as inputs in setup mode', () => {
    const microcontroller = makeComponent('microcontroller', 1, { row: 2, col: 2 })
    const circuit = { ...DEFAULT_CIRCUIT, components: [microcontroller] }

    const { rerender } = render(<ElectronicsWorkspace circuit={circuit} onChange={vi.fn()} />)
    fireEvent.click(document.querySelector('[data-component]'))
    expect(screen.getByText('Signal pins')).toBeInTheDocument()
    expect(document.querySelectorAll('input[type="text"], input:not([type])')).toHaveLength(0)

    rerender(<ElectronicsWorkspace circuit={circuit} onChange={vi.fn()} setupMode />)
    fireEvent.click(document.querySelector('[data-component]'))
    expect(document.querySelectorAll('input:not([type])').length).toBeGreaterThan(0)
  })
})

describe('ElectronicsWorkspace — layout', () => {
  it('drops the palette column when the task offers no parts, keeping wiring available', () => {
    render(
      <ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} availableComponents={[]} />
    )

    expect(screen.queryByText(/Drag a part onto the board/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Battery/ })).toBeNull()
    // Wiring does not depend on the palette, so its colour control must survive.
    expect(screen.getByText('Wire colour')).toBeInTheDocument()
  })

  it('keeps the palette when the task offers parts', () => {
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        availableComponents={['battery', 'led']}
      />
    )

    expect(screen.getByText(/Drag a part onto the board/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Battery/ })).toBeInTheDocument()
  })

  it('keeps the board title out of the tab order so it does not read as a tab', () => {
    render(
      <ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} title="Starter board" />
    )

    expect(screen.getByText('Starter board')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Starter board' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Breadboard' })).toBeInTheDocument()
  })
})

describe('ElectronicsWorkspace — forced-live output-collapse lock', () => {
  it('mirrors forcedOutputCollapsed=true (collapsed) and ignores clicks on the collapsed rail', () => {
    const onOutputCollapsedChange = vi.fn()
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        forcedOutputCollapsed
        onOutputCollapsedChange={onOutputCollapsedChange}
      />
    )

    expect(screen.getByRole('button', { name: 'Output' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Output' }))
    expect(onOutputCollapsedChange).not.toHaveBeenCalled()
  })

  it('mirrors forcedOutputCollapsed=false (expanded) and hides the Hide toggle', () => {
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        forcedOutputCollapsed={false}
      />
    )

    expect(screen.queryByRole('button', { name: 'Output' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull()
  })

  it('publishes local toggles via onOutputCollapsedChange when not forced', () => {
    const onOutputCollapsedChange = vi.fn()
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        onOutputCollapsedChange={onOutputCollapsedChange}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(onOutputCollapsedChange).toHaveBeenCalledWith(true)
  })
})

describe('ElectronicsWorkspace — where the Output goes', () => {
  it('draws no Output panel or rail when showOutput is false (the caller shows the output)', () => {
    render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        showOutput={false}
        output="hi\n"
      />
    )

    expect(screen.getByRole('button', { name: 'MicroPython' })).toBeInTheDocument()
    expect(screen.queryByTestId('output-panel')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Output' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull()
  })

  it('puts the Output under the board on a phone, so the input() box is full width', () => {
    const { container } = render(
      <ElectronicsWorkspace
        circuit={DEFAULT_CIRCUIT}
        onChange={vi.fn()}
        showCodeTab
        isMobile
        output="Name? "
        outputProps={{ inputPrompt: 'Name? ', onInputSubmit: vi.fn() }}
      />
    )

    const stack = container.querySelector('[data-layout="below"]')
    expect(stack).not.toBeNull()
    expect(stack.contains(screen.getByTestId('output-panel'))).toBe(true)
    expect(screen.getByPlaceholderText('Type your input…')).toBeInTheDocument()

    // Hide folds it to a rail under the board, which opens it again.
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(screen.queryByTestId('output-panel')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Output' }))
    expect(screen.getByTestId('output-panel')).toBeInTheDocument()
  })

  it('keeps the Output beside the board on a computer', () => {
    const { container } = render(
      <ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} showCodeTab />
    )

    expect(container.querySelector('[data-layout="below"]')).toBeNull()
    expect(screen.getByTestId('output-panel')).toBeInTheDocument()
  })
})

describe('boardFitScale (auto-fit zoom)', () => {
  const board = { boardWidth: 1000, boardHeight: 600 }

  it('fits the board, never past 100%', () => {
    expect(boardFitScale({ availableWidth: 570, availableHeight: 600, ...board })).toBe(0.57)
    expect(boardFitScale({ availableWidth: 2000, availableHeight: 2000, ...board })).toBe(1)
  })

  it('stays at a touch-friendly zoom on touch screens (HSC Audit 09)', () => {
    expect(
      boardFitScale({
        availableWidth: 570,
        availableHeight: 600,
        ...board,
        minScale: TOUCH_FIT_MIN_SCALE,
      })
    ).toBe(TOUCH_FIT_MIN_SCALE)
  })

  it('Fit shows the whole board in a squeezed pane, down to 30%', () => {
    expect(boardFitScale({ availableWidth: 380, availableHeight: 600, ...board })).toBe(0.38)
  })

  it('returns null before the pane has any space', () => {
    expect(boardFitScale({ availableWidth: 0, availableHeight: 300, ...board })).toBeNull()
  })
})

describe('ElectronicsWorkspace Fit on a touch screen', () => {
  it('shows the whole board and keeps it fitted, past the touch floor of the first zoom', () => {
    const pane = { width: 440 }
    let resize
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          resize = () => act(() => callback([]))
        }
        observe() {}
        disconnect() {}
      }
    )
    vi.stubGlobal('ontouchstart', null)
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => pane.width)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(2000)
    const zoom = () => parseInt(screen.getByText(/^\d+%$/).textContent, 10)

    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} />)
    expect(zoom()).toBe(85)

    fireEvent.click(screen.getByText('Fit'))
    const fitted = zoom()
    expect(fitted).toBeLessThan(85)

    // The scrollbars going away resizes the pane: the board stays whole.
    resize()
    expect(zoom()).toBe(fitted)
    pane.width = 400
    resize()
    expect(zoom()).toBeLessThan(fitted)

    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
})

describe('ElectronicsWorkspace part labels', () => {
  it('keeps a long part name whole in its title', () => {
    const mcu = makeComponent('microcontroller', 1, { row: 2, col: 2 })
    render(<ElectronicsWorkspace circuit={{ ...DEFAULT_CIRCUIT, components: [mcu] }} />)
    const label = screen.getByTitle(mcu.label)
    expect(label.tagName).toBe('STRONG')
    expect(label.style.textOverflow).toBe('ellipsis')
    cleanup()
  })
})

describe('ElectronicsWorkspace — part panel opening rules (review fixes, 21 Dec 2026)', () => {
  const partPanel = () => screen.queryByRole('complementary', { name: 'Part details' })
  function twoPartCircuit() {
    const led = makeComponent('led', 1, { row: 2, col: 4 })
    const resistor = makeComponent('resistor', 1, { row: 8, col: 10 })
    return { ...DEFAULT_CIRCUIT, components: [led, resistor], wires: [] }
  }

  it('a cancelled press (pointercancel) never opens the panel', () => {
    render(<ElectronicsWorkspace circuit={twoPartCircuit()} onChange={vi.fn()} />)
    const board = document.querySelector('[tabindex="0"]')
    const part = document.querySelector('[data-component]')
    fireEvent.pointerDown(part, { button: 0, pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerCancel(board, { pointerId: 1, clientX: 100, clientY: 100 })
    expect(partPanel()).toBeNull()
    // The drag is over: a later lift does not count as a tap either.
    fireEvent.pointerUp(board, { pointerId: 1, clientX: 100, clientY: 100 })
    expect(partPanel()).toBeNull()
  })

  it('only the lift of the same pointer counts as a tap', () => {
    render(<ElectronicsWorkspace circuit={twoPartCircuit()} onChange={vi.fn()} />)
    const board = document.querySelector('[tabindex="0"]')
    const part = document.querySelector('[data-component]')
    fireEvent.pointerDown(part, { button: 0, pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(board, { pointerId: 2, clientX: 101, clientY: 100 })
    expect(partPanel()).toBeNull()

    fireEvent.pointerDown(part, { button: 0, pointerId: 3, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(board, { pointerId: 3, clientX: 101, clientY: 100 })
    expect(partPanel()).not.toBeNull()
  })

  it('in setup mode (Builder) the first part starts selected, as before', () => {
    const circuit = twoPartCircuit()
    render(<ElectronicsWorkspace circuit={circuit} onChange={vi.fn()} setupMode />)
    expect(partPanel()).not.toBeNull()
  })

  it('in setup mode, deleting a part selects the next first part', () => {
    function Board() {
      const [circuit, setCircuit] = React.useState(twoPartCircuit)
      return <ElectronicsWorkspace circuit={circuit} onChange={setCircuit} setupMode />
    }
    render(<Board />)
    fireEvent.click(screen.getByText('Delete part'))
    expect(document.querySelectorAll('[data-component]')).toHaveLength(1)
    expect(partPanel()).not.toBeNull()
    expect(screen.getByText('Delete part')).toBeInTheDocument()
  })

  it('a student still starts with nothing selected', () => {
    render(<ElectronicsWorkspace circuit={twoPartCircuit()} onChange={vi.fn()} />)
    expect(partPanel()).toBeNull()
  })

  it('Escape inside a dropdown in the panel leaves the panel open', () => {
    render(<ElectronicsWorkspace circuit={twoPartCircuit()} onChange={vi.fn()} />)
    fireEvent.click(document.querySelector('[data-component]'))
    const select = partPanel().querySelector('select')
    expect(select).toBeTruthy()
    fireEvent.keyDown(select, { key: 'Escape' })
    expect(partPanel()).not.toBeNull()
    fireEvent.keyDown(partPanel(), { key: 'Escape' })
    expect(partPanel()).toBeNull()
  })
})
