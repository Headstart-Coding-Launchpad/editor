import React from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsTeacherLiveView from '../TeacherLiveView.jsx'
import electronics from '../definition.js'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

const workspaceProps = vi.hoisted(() => ({ current: null }))

vi.mock('../ElectronicsWorkspace.jsx', () => ({
  default: (props) => {
    workspaceProps.current = props
    return null
  },
}))

describe('ElectronicsTeacherLiveView', () => {
  it("forwards onActivity and isInSandbox to ElectronicsWorkspace, matching every other module's TeacherLiveView", () => {
    const onActivity = vi.fn()
    render(
      <ElectronicsTeacherLiveView
        task={{}}
        displayState={null}
        readOnly
        onChange={vi.fn()}
        onTabChange={vi.fn()}
        onActivity={onActivity}
        isInSandbox
      />
    )

    expect(workspaceProps.current.onActivity).toBe(onActivity)
    expect(workspaceProps.current.isInSandbox).toBe(true)
  })

  it("shows the watched student's output and input() question read only, as for Python", () => {
    render(
      <ElectronicsTeacherLiveView
        task={{}}
        displayState={null}
        student={{
          currentOutput: 'hi\nName? ',
          lastRunStatus: 'success',
          currentInputPrompt: 'Name? ',
          currentInput: 'Sa',
          checkPassed: true,
        }}
        showMarks={false}
      />
    )

    expect(workspaceProps.current.output).toBe('hi\nName? ')
    expect(workspaceProps.current.checkPassed).toBe(false)
    expect(workspaceProps.current.running).toBe(true) // still asking: no old 'Ran OK'
    expect(workspaceProps.current.outputProps).toEqual({
      hideStatus: true,
      inputPrompt: 'Name? ',
      inputReadOnly: true,
      mirroredInputValue: 'Sa',
    })
  })

  it('leaves the output to the caller when showOutput is false (a shared snapshot)', () => {
    const student = { currentOutput: 'hi\n', currentInputPrompt: 'Name? ' }
    render(
      <ElectronicsTeacherLiveView
        task={{}}
        displayState={null}
        student={student}
        showOutput={false}
      />
    )
    expect(workspaceProps.current.output).toBeUndefined()
    expect(workspaceProps.current.outputProps).toBeUndefined()
    expect(workspaceProps.current.showOutput).toBe(false) // no second, empty Output panel
  })

  it('passes no student output when it is not watching a student (the tutor editing their own)', () => {
    render(<ElectronicsTeacherLiveView task={{}} displayState={null} readOnly={false} />)
    expect(workspaceProps.current.outputProps).toBeUndefined()
    expect(workspaceProps.current.output).toBeUndefined()
  })

  it("forwards StudentModal's line hints, code highlights and code-shown report", () => {
    const lineHints = [[{ line: 1, text: 'Hint', target: 'x = 1' }]]
    const editorHighlights = { teacherHighlights: [], mirror: true }
    const onCodeShownChange = vi.fn()
    render(
      <ElectronicsTeacherLiveView
        task={{}}
        displayState={null}
        lineHints={lineHints}
        editorHighlights={editorHighlights}
        onCodeShownChange={onCodeShownChange}
      />
    )
    expect(workspaceProps.current.lineHints).toBe(lineHints)
    expect(workspaceProps.current.editorHighlights).toBe(editorHighlights)
    expect(workspaceProps.current.onCodeShownChange).toBe(onCodeShownChange)
  })

  it('keeps the line hints and highlight bar props when the caller shows the output itself', () => {
    const lineHints = [[{ line: 1, text: 'Hint', target: 'x = 1' }]]
    const editorHighlights = { teacherHighlights: [], mirror: true }
    const onCodeShownChange = vi.fn()
    render(
      <ElectronicsTeacherLiveView
        task={{}}
        displayState={null}
        student={{ currentOutput: 'hi\n' }}
        showOutput={false}
        lineHints={lineHints}
        editorHighlights={editorHighlights}
        onCodeShownChange={onCodeShownChange}
      />
    )
    expect(workspaceProps.current.showOutput).toBe(false)
    expect(workspaceProps.current.lineHints).toBe(lineHints)
    expect(workspaceProps.current.editorHighlights).toBe(editorHighlights)
    expect(workspaceProps.current.onCodeShownChange).toBe(onCodeShownChange)
  })
})

describe('electronics mirrorCode', () => {
  it("is the Micro Controller's MicroPython, or the task's starter code on a board without one", () => {
    const pico = { ...makeComponent('microcontroller', 1), props: { code: 'led.on()' } }
    expect(
      electronics.mirrorCode(serializeCircuit({ ...DEFAULT_CIRCUIT, components: [pico] }))
    ).toBe('led.on()')
    expect(
      electronics.mirrorCode(serializeCircuit(DEFAULT_CIRCUIT), {
        microcontroller: { enabled: true, starterCode: 'print(1)' },
      })
    ).toBe('print(1)')
    expect(
      electronics.mirrorCode(serializeCircuit(DEFAULT_CIRCUIT), {
        microcontroller: { enabled: true },
      })
    ).toBe('')
  })

  it('is null when there is no MicroPython tab (so no 💡 hints are counted)', () => {
    const task = { microcontroller: { enabled: false, starterCode: '#> hint\nprint(1)' } }
    expect(electronics.mirrorCode(serializeCircuit(DEFAULT_CIRCUIT), task)).toBeNull()
    expect(electronics.mirrorCode(null, null)).toBeNull()
  })
})
