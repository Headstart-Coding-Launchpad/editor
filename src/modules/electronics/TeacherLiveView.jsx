import React, { useMemo } from 'react'
import ElectronicsWorkspace from './ElectronicsWorkspace.jsx'
import { taskShowsBlocks } from '../../shared/blockGuides'
import { DEFAULT_CIRCUIT, parseCircuit, serializeCircuit } from './circuit'

export default function ElectronicsTeacherLiveView({
  task,
  student,
  showMarks = true,
  displayState,
  readOnly = true,
  onChange,
  onTabChange,
  onActivity,
  isInSandbox,
}) {
  const circuit = useMemo(() => parseCircuit(displayState, DEFAULT_CIRCUIT), [displayState])
  function handleLegacyCodeChange(nextCode) {
    onChange?.(
      serializeCircuit({
        ...circuit,
        microcontroller: { ...(circuit.microcontroller ?? {}), enabled: true, code: nextCode },
      })
    )
  }
  return (
    <ElectronicsWorkspace
      circuit={circuit}
      onChange={(next) => onChange?.(serializeCircuit(next))}
      availableComponents={task?.availableComponents}
      readOnly={readOnly}
      showCodeTab={task?.microcontroller?.enabled === true}
      showBlocks={taskShowsBlocks(task)}
      code={task?.microcontroller?.starterCode ?? ''}
      onCodeChange={handleLegacyCodeChange}
      onTabChange={onTabChange}
      onActivity={onActivity}
      isInSandbox={isInSandbox}
      title="Electronics"
      // The watched student's output and input() question, read only, as for Python.
      {...(student && {
        output: student.currentOutput ?? '',
        runStatus: student.lastRunStatus ?? null,
        checkPassed: showMarks && !!student.checkPassed,
        outputProps: {
          hideStatus: !showMarks,
          inputPrompt: student.currentInputPrompt ?? null,
          inputReadOnly: true,
          mirroredInputValue: student.currentInput ?? '',
        },
      })}
    />
  )
}
