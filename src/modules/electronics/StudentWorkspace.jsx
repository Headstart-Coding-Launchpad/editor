import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ElectronicsWorkspace from './ElectronicsWorkspace.jsx'
import CopyCodePanel from '../../app/components/CopyCodePanel'
import { taskShowsBlocks } from '../../shared/blockGuides'
import { DEFAULT_CIRCUIT, getMicrocontrollerCode, parseCircuit, serializeCircuit } from './circuit'
import { resolveSavedCarrySource } from '../../app/studentTaskContent'
import { useRemoteRunTrigger } from '../../shared/useRemoteRunTrigger'
import { getTaskLineHintSets } from '../../shared/lineHints'
import { getTaskLockSets } from '../../shared/lockedLines'
import { hasCopyText } from '../../shared/copyIdeas'
import { getCompleteStage, getStarterStage } from '../../shared/taskStages'

export default function StudentWorkspace({
  lesson,
  task,
  cs,
  viewingTaskId,
  isViewingPrev,
  isForcedTeacherLive,
  displayCode,
  displayOutput,
  displayRunStatus,
  displayOutputCollapsed,
  displayCheckPassed,
  isTeacherEditing,
  teacherLiveCode,
  teacherLiveWorkspace,
  onVisiblePanesChange,
  highlightedPanes,
  forcedPaneCommand,
  isMobile = false,
  isSandbox = false,
}) {
  const forcedTab =
    forcedPaneCommand?.panes?.find((p) => p === 'breadboard' || p === 'code') ?? null
  const viewedWork = isViewingPrev ? cs.readSavedTaskCode(viewingTaskId) : null
  const viewedCarry =
    isViewingPrev && viewedWork == null
      ? resolveSavedCarrySource({
          tasks: lesson.tasks,
          taskId: viewingTaskId,
          carryFromId: task?.carryCircuitFrom,
          carryField: 'carryCircuitFrom',
          readSavedState: cs.readSavedTaskCode,
          hasSavedState: (saved) =>
            saved != null && Object.prototype.hasOwnProperty.call(saved, 'code'),
        })
      : null
  const viewedCode =
    viewedWork?.code ??
    viewedCarry?.saved?.code ??
    serializeCircuit(task?.starterCircuit ?? DEFAULT_CIRCUIT)
  const raw = isForcedTeacherLive
    ? displayCode
    : isTeacherEditing
      ? teacherLiveCode
      : isViewingPrev
        ? viewedCode
        : cs.code
  const circuit = useMemo(
    () => parseCircuit(raw, task?.starterCircuit ?? DEFAULT_CIRCUIT),
    [raw, task?.starterCircuit]
  )
  const readOnly = isViewingPrev || isForcedTeacherLive || isTeacherEditing
  useRemoteRunTrigger(
    cs.remoteRunToken,
    () => {
      if (!cs.running) cs.handleRun()
    },
    { enabled: !readOnly, onHandled: cs.acknowledgeRemoteRun }
  )
  const showCodeTab = task?.microcontroller?.enabled === true
  const freePlay = isSandbox || !!cs.inPersonalSandbox
  // The task's copyCode in the MicroPython tab's "What to change" box, as on Python and Turtle
  // (a tutor's override is already in `task`: applyCopyCodeOverrides). Its place line is found
  // in the starter board's MicroPython. Not in free play.
  const whatToChange = useMemo(() => {
    if (freePlay || !hasCopyText(task?.copyCode)) return null
    const boardCode = (circuit) => (circuit ? getMicrocontrollerCode(circuit) : '')
    return {
      code: task.copyCode,
      after: task.copyAfter,
      before: task.copyBefore,
      starter: boardCode(getStarterStage(task)?.stage?.circuit ?? task.starterCircuit),
      complete: boardCode(getCompleteStage(task)?.stage?.circuit ?? task.completeCircuit),
    }
  }, [freePlay, task])
  // The box opens with the task and folds to one line on a tap, or once by itself when the check
  // first passes here (as the calm Python screen does); a tap reopens it. Kept per task and copy
  // text, so the next task's box opens again even when its lines are the same.
  const copyKey = whatToChange ? JSON.stringify([task?.id ?? null, whatToChange.code]) : null
  const passed = !readOnly && !!cs.checkPassed
  const [copyFoldedFor, setCopyFoldedFor] = useState(null)
  const copyFolded = copyKey != null && copyFoldedFor === copyKey
  const passedBeforeRef = useRef({ key: copyKey, passed })
  useEffect(() => {
    const before = passedBeforeRef.current
    passedBeforeRef.current = { key: copyKey, passed }
    if (copyKey != null && before.key === copyKey && !before.passed && passed) {
      setCopyFoldedFor(copyKey)
    }
  }, [copyKey, passed])
  const copyBox = whatToChange && (
    <CopyCodePanel
      calm
      language="python"
      {...whatToChange}
      folded={copyFolded}
      onToggleFolded={() => setCopyFoldedFor(copyFolded ? null : copyKey)}
    />
  )

  function handleCircuitChange(nextCircuit) {
    cs.handleCodeChange(serializeCircuit(nextCircuit))
  }

  // Stable identity matters here: ElectronicsWorkspace reports its visible tab from an
  // effect that lists this callback as a dependency. An inline arrow was rebuilt on every
  // render, so the effect re-ran every render, wrote a fresh array into the parent's pane
  // state, and re-rendered - an unbounded loop ("Maximum update depth exceeded") on every
  // electronics task. The other pane-reporting modules pass a plain state setter straight
  // through, which is already stable; this wrapper has to be memoised to match.
  const handleTabChange = useCallback(
    (pane) => {
      onVisiblePanesChange?.([pane])
    },
    [onVisiblePanesChange]
  )

  function handleLegacyCodeChange(nextCode) {
    handleCircuitChange({
      ...circuit,
      microcontroller: { ...(circuit.microcontroller ?? {}), enabled: true, code: nextCode },
    })
  }

  return (
    <ElectronicsWorkspace
      circuit={circuit}
      onChange={handleCircuitChange}
      availableComponents={task?.availableComponents}
      readOnly={readOnly}
      boardKey={`${isForcedTeacherLive}:${isTeacherEditing}:${isViewingPrev ? viewingTaskId : task?.id}`}
      showCodeTab={showCodeTab}
      showBlocks={taskShowsBlocks(task)}
      code={task?.microcontroller?.starterCode ?? ''}
      onCodeChange={handleLegacyCodeChange}
      // The MicroPython tab's 💡 line hints and the tutor's code highlights, as on Python (none
      // while viewing an earlier task, watching a broadcast or being edited; no hints once passed).
      lineHints={readOnly || cs.checkPassed ? null : getTaskLineHintSets(task)}
      // Locked lines (#@lock, as on Python and Turtle) show in every view, Go Live included.
      lockedLines={freePlay ? null : getTaskLockSets(task)}
      codeTop={copyBox}
      editorHighlights={{
        teacherHighlights: readOnly ? [] : cs.teacherHighlights,
        onHighlightDismiss: readOnly ? undefined : cs.dismissHighlight,
      }}
      onRunMicroPython={!readOnly ? cs.handleRun : undefined}
      onStopMicroPython={!readOnly ? cs.handleStop : undefined}
      onCheck={!readOnly ? cs.handleSubmit : undefined}
      onReset={!readOnly ? cs.handleResetCode : undefined}
      checkFailed={!readOnly && !!cs.checkAttempted && !cs.checkPassed}
      ledBurnout={!freePlay && task?.ledBurnout === true}
      popUndo
      output={isForcedTeacherLive ? displayOutput : cs.output}
      runStatus={isForcedTeacherLive ? displayRunStatus : cs.runStatus}
      running={cs.running}
      checkPassed={isForcedTeacherLive ? displayCheckPassed : cs.checkPassed}
      forcedOutputCollapsed={isForcedTeacherLive ? (displayOutputCollapsed ?? false) : null}
      onOutputCollapsedChange={cs.publishOutputCollapsed}
      // input() asks in the Output as on the Python screen, and a crash is explained in plain
      // words (ErrorHelp, capabilities.errorHelp) - on the student's own run only.
      outputProps={
        !readOnly && {
          inputPrompt: cs.inputPrompt ?? null,
          onInputSubmit: cs.handleInputSubmit,
          onInputChange: cs.handleInputChange,
          errorHelp: true,
          code: getMicrocontrollerCode(circuit),
        }
      }
      activeTab={isTeacherEditing ? teacherLiveWorkspace : undefined}
      onTabChange={handleTabChange}
      highlightedTabs={highlightedPanes}
      forcedTab={forcedTab}
      forcedTabToken={forcedPaneCommand?.pushedAt ?? null}
      title="Electronics"
      isMobile={isMobile}
    />
  )
}
