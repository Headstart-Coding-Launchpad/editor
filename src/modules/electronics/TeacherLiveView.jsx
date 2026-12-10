import React, { useMemo } from 'react'
import ElectronicsWorkspace from './ElectronicsWorkspace.jsx'
import { taskShowsBlocks } from '../../shared/blockGuides'
import { DEFAULT_CIRCUIT, parseCircuit, serializeCircuit } from './circuit'

export default function ElectronicsTeacherLiveView({
  task,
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
      lineHints={lineHints}
      editorHighlights={editorHighlights}
      onCodeShownChange={onCodeShownChange}
      title="Electronics"
    />
  )
}
