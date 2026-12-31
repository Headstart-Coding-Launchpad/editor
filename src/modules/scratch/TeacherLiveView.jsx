import React, { useMemo, useRef, useState } from 'react'
import ScratchWorkspace from './ScratchWorkspace.jsx'
import { resolveAssetsPath } from '../../shared/assetPaths'
import { selectScratchToolboxSnippets } from '../../app/studentTaskContent'

// The main panel's work can be replaced whole (another task's, Reset starter, no starter at all),
// even while Blockly is loading: a new workspace then, so no earlier blocks stay. Its own reports
// coming back are not a replacement, and a replaced workspace's last report is dropped.
function useReplacedWork(work, onChange) {
  const reportedRef = useRef()
  const [held, setHeld] = useState({ work, epoch: 0 })
  let { epoch } = held
  if (held.work !== work) {
    const same = work === reportedRef.current || JSON.stringify(work) === JSON.stringify(held.work)
    if (!same) epoch += 1
    setHeld({ work, epoch })
  }
  const epochRef = useRef(epoch)
  epochRef.current = epoch
  const report =
    onChange &&
    ((next) => {
      if (epochRef.current !== epoch) return
      reportedRef.current = next
      onChange(next)
    })
  return [epoch, report]
}

// Tutor views of Scratch: the watch modal and Show it (`scratchState`, read-only) and TeacherView's
// main panel (`displayState`, editable in the sandbox and a live demo). `compact={false}` (the
// modal on a PC screen) lays out like the student's own, blocks and Stage side by side.
export default function ScratchTeacherLiveView({
  task,
  lesson,
  readOnly = true,
  scratchState,
  spriteState,
  cursorState,
  blockDragState,
  isSessionSandbox = false,
  compact = true,
  forcedPane = null,
  forcedPaneToken = null,
  waitingNote = null,
  displayState,
  onChange,
  isInSandbox = false,
  inPersonalSandbox = false, // a watched child's own sandbox
  activeStage = null,
}) {
  const state = scratchState ?? displayState
  // A watched student's blocks stream in; only the main panel's work is ever replaced.
  const [epoch, report] = useReplacedWork(
    scratchState === undefined ? displayState : undefined,
    onChange
  )
  const noSnippets = isInSandbox || displayState === undefined
  const snippets = useMemo(
    () =>
      selectScratchToolboxSnippets({
        task,
        activeStageIndex: activeStage ? task?.codeStages?.indexOf(activeStage) : null,
        disabled: noSnippets,
      }),
    [task, activeStage, noSnippets]
  )
  return (
    <ScratchWorkspace
      key={epoch}
      task={task}
      readOnly={readOnly}
      forceCompact={compact}
      watchView
      inPersonalSandbox={inPersonalSandbox}
      waitingNote={waitingNote}
      forcedPane={forcedPane}
      forcedPaneToken={forcedPaneToken}
      assetsPath={resolveAssetsPath(lesson?.assetsPath) || undefined}
      predefinedBlocks={snippets.predefinedBlocks}
      prebuiltStacks={snippets.prebuiltStacks}
      initialState={state}
      externalState={state}
      onStateChange={report}
      externalSpriteState={spriteState}
      externalCursor={cursorState}
      externalBlockDrag={blockDragState}
      unrestricted={isSessionSandbox || isInSandbox}
      remoteSelectedSpriteId={spriteState?.selectedSpriteId ?? null}
    />
  )
}
