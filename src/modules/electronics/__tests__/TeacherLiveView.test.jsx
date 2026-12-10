import React from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsTeacherLiveView from '../TeacherLiveView.jsx'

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
})
