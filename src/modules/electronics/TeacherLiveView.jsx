import React, { useMemo } from 'react'
import ElectronicsWorkspace from './ElectronicsWorkspace.jsx'
import { taskShowsBlocks } from '../../shared/blockGuides'
import { getTaskLockSets } from '../../shared/lockedLines'
import { DEFAULT_CIRCUIT, parseCircuit, serializeCircuit } from './circuit'

export default function ElectronicsTeacherLiveView({
  task,
  student,
  showMarks = true,
  showOutput = true, // false: the caller shows the output itself, or not at all
  displayState,
  readOnly = true,
  onChange,
  onTabChange,
  onActivity,
  isInSandbox,
  // StudentModal: the task's 💡 line hints on the MicroPython tab, the tutor's code highlight
  // props for its editor (PythonEditor props, or null) and whether that tab is on screen.
  lineHints = null,
  editorHighlights = null,
  onCodeShownChange,
  // The task's locked lines on the MicroPython tab, as the student sees them; defaults to the
  // task's own (src/shared/lockedLines.js). None in a sandbox.
  lockedLines,
}) {
  const watched = showOutput ? student : null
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
      boardKey={`${student?.anonymousId}:${task?.id}`}
      showCodeTab={task?.microcontroller?.enabled === true}
      showBlocks={taskShowsBlocks(task)}
      code={task?.microcontroller?.starterCode ?? ''}
      onCodeChange={handleLegacyCodeChange}
      onTabChange={onTabChange}
      onActivity={onActivity}
      isInSandbox={isInSandbox}
      lineHints={lineHints}
      lockedLines={isInSandbox ? null : (lockedLines ?? getTaskLockSets(task))}
      editorHighlights={editorHighlights}
      onCodeShownChange={onCodeShownChange}
      ledBurnout={!isInSandbox && task?.ledBurnout === true}
      title="Electronics"
      showOutput={showOutput}
      // The watched student's output and input() question, read only, as for Python.
      {...(watched && {
        output: watched.currentOutput ?? '',
        runStatus: watched.lastRunStatus ?? null,
        running: watched.currentInputPrompt != null, // asking: no old "Ran OK"
        checkPassed: showMarks && !!watched.checkPassed,
        outputProps: {
          hideStatus: !showMarks,
          inputPrompt: watched.currentInputPrompt ?? null,
          inputReadOnly: true,
          mirroredInputValue: watched.currentInput ?? '',
        },
      })}
    />
  )
}
