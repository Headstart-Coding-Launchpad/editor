import React, { useMemo } from 'react'
import ScratchWorkspace from './ScratchWorkspace.jsx'
import { resolveAssetsPath } from '../../shared/assetPaths'
import { selectScratchToolboxSnippets } from '../../app/studentTaskContent'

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
  activeStage = null,
}) {
  const state = scratchState ?? displayState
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
      task={task}
      readOnly={readOnly}
      forceCompact={compact}
      watchView
      waitingNote={waitingNote}
      forcedPane={forcedPane}
      forcedPaneToken={forcedPaneToken}
      assetsPath={resolveAssetsPath(lesson?.assetsPath) || undefined}
      predefinedBlocks={snippets.predefinedBlocks}
      prebuiltStacks={snippets.prebuiltStacks}
      initialState={state}
      externalState={state}
      onStateChange={onChange}
      externalSpriteState={spriteState}
      externalCursor={cursorState}
      externalBlockDrag={blockDragState}
      unrestricted={isSessionSandbox || isInSandbox}
      remoteSelectedSpriteId={spriteState?.selectedSpriteId ?? null}
    />
  )
}
