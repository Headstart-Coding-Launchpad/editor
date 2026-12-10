import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace.jsx'
import electronicsModule from '../index.js'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

// Fun moment (Ryan, 10 Dec 2026: "make print and input work for Electronics - the Python should
// essentially work the same"): a child's Micro Controller program prints, asks "Name?" with
// input(), and the typing box appears under the Output as on the Python screen. They type their
// name, press Enter, and the board's program answers them by name.
// The worker is faked (no Pyodide in jsdom): it prints, waits for provideInput like the real
// worker does, then prints the answer. Everything between it and the screen is the real thing.

const waiting = vi.hoisted(() => ({ answer: null }))

vi.mock('../../python/pyodide', () => ({
  initPyodide: vi.fn(() => Promise.resolve()),
  isPyodideReady: vi.fn(() => true),
  stopPython: vi.fn(),
  provideInput: vi.fn((value) => waiting.answer?.(value)),
  runPython: vi.fn(async (_program, callbacks) => {
    callbacks.onOutput('hi\n', 'stdout')
    callbacks.onOutput('Name? ', 'stdout')
    const name = await new Promise((resolve) => {
      waiting.answer = resolve
      callbacks.onInputRequired('Name? ')
    })
    callbacks.onOutput(`Hello ${name}\n`, 'stdout')
    return { status: 'success' }
  }),
}))

const board = makeComponent('microcontroller', 1, { row: 2, col: 2 })
board.props = {
  ...(board.props ?? {}),
  code: 'print("hi")\nname = input("Name? ")\nprint("Hello", name)',
}
const CIRCUIT = serializeCircuit({ ...DEFAULT_CIRCUIT, components: [board] })
const TASK = { id: 't1', microcontroller: { enabled: true } }

// Stands in for useStudentCodeState: Run starts the module's runtime, input() sets the prompt,
// and the answer is echoed and handed back to the program (runWithRuntime.js, handleInputSubmit).
function Host() {
  const [output, setOutput] = useState('')
  const [inputPrompt, setInputPrompt] = useState(null)
  const [running, setRunning] = useState(false)
  const [runStatus, setRunStatus] = useState(null)
  const cs = {
    code: CIRCUIT,
    output,
    inputPrompt,
    running,
    runStatus,
    checkPassed: false,
    handleRun: async () => {
      setRunning(true)
      setOutput('')
      const result = await electronicsModule.runtime.run(CIRCUIT, TASK, {
        onOutput: (text) => setOutput((prev) => prev + text),
        onInputRequired: (prompt) => setInputPrompt(prompt),
      })
      setInputPrompt(null)
      setRunning(false)
      setRunStatus(result.status)
    },
    handleInputSubmit: (value) => {
      setInputPrompt(null)
      setOutput((prev) => prev + value + '\n')
      electronicsModule.runtime.provideInput(value)
    },
    handleInputChange: vi.fn(),
    handleStop: vi.fn(),
    handleSubmit: vi.fn(),
    handleCodeChange: vi.fn(),
    handleResetCode: vi.fn(),
    readSavedTaskCode: vi.fn(() => null),
    publishOutputCollapsed: vi.fn(),
  }
  return (
    <StudentWorkspace
      lesson={{ type: 'electronics', tasks: [TASK] }}
      task={TASK}
      cs={cs}
      viewingTaskId={null}
      isViewingPrev={false}
      isForcedTeacherLive={false}
      isTeacherEditing={false}
    />
  )
}

describe('Fun moment: the board asks your name and answers you', () => {
  it('prints, asks with input(), takes the typed answer and prints it back', async () => {
    render(<Host />)
    // The child had folded the Output away; a program that talks opens it again.
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Run MicroPython' }))
    })

    const panel = await screen.findByTestId('output-panel')
    const box = within(panel).getByPlaceholderText('Type your input…')
    // The output types itself out, as on the Python screen.
    await waitFor(() => expect(panel).toHaveTextContent(/hi\s*Name\?/))

    fireEvent.change(box, { target: { value: 'Sam' } })
    await act(async () => {
      fireEvent.submit(box.closest('form'))
    })

    await waitFor(() => expect(panel).toHaveTextContent(/Name\? Sam\s*Hello Sam/))
    expect(within(panel).queryByPlaceholderText('Type your input…')).toBeNull()
  }, 20000)
})
