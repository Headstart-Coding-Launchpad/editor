import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace.jsx'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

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

function renderWorkspace({ task = {}, onVisiblePanesChange, circuit = DEFAULT_CIRCUIT } = {}) {
  const cs = makeCs(serializeCircuit(circuit))
  return render(
    <StudentWorkspace
      lesson={{ type: 'electronics', tasks: [] }}
      task={task}
      cs={cs}
      viewingTaskId={null}
      isViewingPrev={false}
      isForcedTeacherLive={false}
      isTeacherEditing={false}
      onVisiblePanesChange={onVisiblePanesChange}
    />
  )
}

// Regression guard for an unbounded render loop: ElectronicsWorkspace reports its visible
// tab from an effect that depends on this callback, so an identity that changes every
// render re-ran the effect every render, wrote fresh pane state, and re-rendered forever
// ("Maximum update depth exceeded" on every electronics task).
describe('electronics StudentWorkspace — pane reporting is stable across renders', () => {
  it('reports the visible pane once, not once per render', () => {
    const onVisiblePanesChange = vi.fn()
    const { rerender } = renderWorkspace({ onVisiblePanesChange })

    expect(onVisiblePanesChange).toHaveBeenCalledTimes(1)
    expect(onVisiblePanesChange).toHaveBeenCalledWith(['breadboard'])

    const cs = makeCs(serializeCircuit(DEFAULT_CIRCUIT))
    for (let pass = 0; pass < 3; pass += 1) {
      rerender(
        <StudentWorkspace
          lesson={{ type: 'electronics', tasks: [] }}
          task={{}}
          cs={cs}
          viewingTaskId={null}
          isViewingPrev={false}
          isForcedTeacherLive={false}
          isTeacherEditing={false}
          onVisiblePanesChange={onVisiblePanesChange}
        />
      )
    }

    expect(onVisiblePanesChange).toHaveBeenCalledTimes(1)
  })

  it('still reports a real tab change', () => {
    const onVisiblePanesChange = vi.fn()
    renderWorkspace({
      task: { microcontroller: { enabled: true } },
      onVisiblePanesChange,
    })

    onVisiblePanesChange.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))

    expect(onVisiblePanesChange).toHaveBeenCalledTimes(1)
    expect(onVisiblePanesChange).toHaveBeenCalledWith(['code'])
  })
})

describe('electronics StudentWorkspace — output panel default', () => {
  it('opens the output panel when the Micro Controller comes from the circuit rather than the task flag', () => {
    const microcontroller = makeComponent('microcontroller', 1, { row: 2, col: 2 })
    renderWorkspace({
      task: {},
      circuit: { ...DEFAULT_CIRCUIT, components: [microcontroller] },
    })

    // The collapsed state renders an "Output" rail button instead of the panel.
    expect(screen.getByRole('button', { name: 'Hide' })).toBeInTheDocument()
  })
})

describe('electronics StudentWorkspace — forced-live output-collapse threading', () => {
  it('locks the panel to displayOutputCollapsed while forced-live, and publishes local toggles via cs.publishOutputCollapsed', () => {
    const cs = makeCs(serializeCircuit(DEFAULT_CIRCUIT))
    render(
      <StudentWorkspace
        lesson={{ type: 'electronics', tasks: [] }}
        task={{ microcontroller: { enabled: true } }}
        cs={cs}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive
        displayOutputCollapsed={true}
        isTeacherEditing={false}
      />
    )

    expect(screen.getByRole('button', { name: 'Output' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Output' }))
    expect(cs.publishOutputCollapsed).not.toHaveBeenCalled()
  })

  it('calls cs.publishOutputCollapsed on a local toggle when not forced-live', () => {
    const cs = makeCs(serializeCircuit(DEFAULT_CIRCUIT))
    render(
      <StudentWorkspace
        lesson={{ type: 'electronics', tasks: [] }}
        task={{ microcontroller: { enabled: true } }}
        cs={cs}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(cs.publishOutputCollapsed).toHaveBeenCalledWith(true)
  })
})

describe('electronics StudentWorkspace — print and input()', () => {
  const task = { microcontroller: { enabled: true } }
  function renderAsking({ isViewingPrev = false, isMobile = false } = {}) {
    const cs = {
      ...makeCs(serializeCircuit(DEFAULT_CIRCUIT)),
      output: 'Name? ',
      running: true,
      inputPrompt: 'Name? ',
      handleInputSubmit: vi.fn(),
      handleInputChange: vi.fn(),
    }
    render(
      <StudentWorkspace
        lesson={{ type: 'electronics', tasks: [] }}
        task={task}
        cs={cs}
        viewingTaskId={null}
        isViewingPrev={isViewingPrev}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
        isMobile={isMobile}
      />
    )
    return cs
  }

  it('asks under the board on a phone, where the typing box has the full width', () => {
    renderAsking({ isMobile: true })
    const box = screen.getByPlaceholderText('Type your input…')
    expect(box.closest('[data-layout="below"]')).not.toBeNull()
  })

  it('hands each typed letter and the answer to the code state (the tutor mirror and the program)', () => {
    const cs = renderAsking()
    const box = screen.getByPlaceholderText('Type your input…')
    fireEvent.change(box, { target: { value: 'Sam' } })
    expect(cs.handleInputChange).toHaveBeenCalledWith('Sam')
    fireEvent.submit(box.closest('form'))
    expect(cs.handleInputSubmit).toHaveBeenCalledWith('Sam')
  })

  it('opens the Output again when input() asks after the child hid what the run printed', () => {
    const props = { lesson: { type: 'electronics', tasks: [] }, task, viewingTaskId: null }
    const cs = { ...makeCs(serializeCircuit(DEFAULT_CIRCUIT)), output: 'hi\n', running: true }
    const { rerender } = render(<StudentWorkspace {...props} cs={cs} />)
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    rerender(
      <StudentWorkspace {...props} cs={{ ...cs, output: 'hi\nName? ', inputPrompt: 'Name? ' }} />
    )
    expect(screen.getByPlaceholderText('Type your input…')).toBeInTheDocument()
  })

  it('shows no typing box on a read-only view (an earlier task)', () => {
    renderAsking({ isViewingPrev: true })
    expect(screen.queryByPlaceholderText('Type your input…')).toBeNull()
  })

  it('never opens an Output the presenter has folded, even when the run asks', () => {
    const cs = { ...makeCs(serializeCircuit(DEFAULT_CIRCUIT)), output: 'hi\n' }
    render(
      <StudentWorkspace
        lesson={{ type: 'electronics', tasks: [] }}
        task={task}
        cs={cs}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive
        displayOutput="hi\n"
        displayOutputCollapsed
        isTeacherEditing={false}
      />
    )
    expect(screen.getByRole('button', { name: 'Output' })).toBeInTheDocument()
    expect(cs.publishOutputCollapsed).not.toHaveBeenCalled()
  })
})
