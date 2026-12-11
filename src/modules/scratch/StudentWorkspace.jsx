import React, { useMemo, useState } from 'react'
import ScratchWorkspace from './ScratchWorkspace'
import { resolveAssetsPath } from '../../shared/assetPaths'
import { loadPersonalSandboxCode } from '../../app/studentStorage'
import {
  selectScratchInitialProject,
  selectScratchToolboxSnippets,
} from '../../app/studentTaskContent'
import { parseScratchState } from '../../shared/workspaceData'
import { parseScratchSandboxStarter, scratchSandboxTask } from './sandboxStarter.js'
import { useIsLeavingTaskSlide } from '../../app/components/TaskSlideTransition'

// The personal sandbox's blocks, read where they are saved: under the module's key in a composed
// lesson, else (an older save, left where it is) under the lesson's.
function loadOwnSandbox(lessonId, identityId, moduleId) {
  const saved = moduleId && loadPersonalSandboxCode(lessonId, identityId, moduleId)?.state
  return saved || (loadPersonalSandboxCode(lessonId, identityId)?.state ?? null)
}

export default function StudentWorkspace({
  lesson,
  task,
  cs,
  lessonId,
  identityId,
  activeStudentView,
  viewingTaskId,
  currentTaskId,
  isSandbox,
  isViewingPrev,
  isForcedTeacherLive,
  isTeacherEditing,
  teacherLiveCode,
  displayCode,
  displaySpriteState,
  displayCursor,
  displayBlockDrag,
  onVisiblePanesChange,
  highlightedPanes,
  forcedPaneCommand,
  // A phone-width screen (LessonTaskContent's isMobile, under 640px: a phone held upright): the
  // phone Scratch layout (ScratchWorkspace phoneLayout). Never with `calm`.
  isMobile = false,
  // The calm screen (capabilities.calmScratch; LessonTaskContent): { stacked, aside,
  // paletteStartsOpen }, or null. Reset Blocks moves into the workspace's Blocks row.
  calm = null,
}) {
  // Outgoing slide of a task transition: render as a detached snapshot so the remounted
  // previous-task workspace can't save, broadcast, or report check results onto the new task.
  const isLeavingSlide = useIsLeavingTaskSlide()
  const detached = isViewingPrev || isForcedTeacherLive || isTeacherEditing || isLeavingSlide
  const forcedPane = forcedPaneCommand?.panes?.find((p) => p === 'blocks' || p === 'stage') ?? null
  // The lesson's sandbox sprites, toolbox and backdrops (null: default sprite, full toolbox).
  const personalSandboxTask = useMemo(
    () => (cs.inPersonalSandbox ? scratchSandboxTask(lesson) : null),
    [cs.inPersonalSandbox, lesson]
  )
  // Passed as a thunk: ScratchWorkspace resolves it inside its init effect, after
  // the previous task's workspace has unmounted and flushed its pending save.
  // Personal sandbox: its saved work, else the lesson's sandbox starter (a JSON string from the
  // Builder, or an object). A tutor sandbox opens on its own saved work, else the task's.
  const ownSandbox = cs.inPersonalSandbox && !isSandbox // a tutor sandbox wins
  const initialProject = ownSandbox
    ? () =>
        loadOwnSandbox(lessonId, identityId, lesson.lessonModule?.id) ??
        parseScratchSandboxStarter(lesson.sandboxStarter)
    : () =>
        (isSandbox ? cs.readTeacherSandboxWork?.() : null) ??
        selectScratchInitialProject({
          tasks: lesson.tasks,
          task,
          taskId: viewingTaskId ?? currentTaskId,
          readSavedCode: cs.readSavedTaskCode,
          onCarryFallback: cs.recordCarryFallback,
          // Cross-lesson carry (carryBlocksFromLesson): the workspace mounts once the hold ends.
          crossLesson: cs.crossLessonCarryFor?.(viewingTaskId ?? currentTaskId) ?? null,
        })
  // Memoized so an unrelated re-render (e.g. a live-view activity notice firing
  // mid-drag) doesn't hand ScratchWorkspace a new array reference — that would
  // re-trigger its toolbox-rebuild effect (Blockly's updateToolbox) and disrupt
  // whatever flyout drag is in progress.
  const { predefinedBlocks, prebuiltStacks } = useMemo(
    () =>
      selectScratchToolboxSnippets({
        task,
        activeStageIndex: cs.scratchActiveStageIndex,
        disabled: cs.inPersonalSandbox,
      }),
    [task, cs.scratchActiveStageIndex, cs.inPersonalSandbox]
  )

  // A teacher broadcast or tutor "Edit Blocks" loads into the live Blockly workspace itself, so
  // when it ends remount and rebuild from the student's own saved blocks. Done during render, so
  // the leaving instance never gets its save callback back to write the tutor's blocks with.
  const foreign = !!(isForcedTeacherLive || isTeacherEditing)
  const [wasForeign, setWasForeign] = useState(foreign)
  const [liveEndEpoch, setLiveEndEpoch] = useState(0)
  if (wasForeign !== foreign) {
    setWasForeign(foreign)
    if (!foreign) setLiveEndEpoch((epoch) => epoch + 1)
  }

  // Memoized on the raw code string, not recomputed on every render: a live cursor
  // or block-drag update (throttled ~50ms) re-renders this component far more often
  // than the code itself actually changes. Without this, ScratchWorkspace's "load
  // external state" effect (keyed on object identity) fires on every one of those
  // renders and fully reloads the mirror's Blockly workspace, fighting the live
  // block-drag mirror's moveTo() with a stale reload on the very next frame.
  const externalState = useMemo(() => {
    if (isTeacherEditing) return parseScratchState(teacherLiveCode)
    if (isForcedTeacherLive) return parseScratchState(displayCode)
    if (isSandbox) return cs.scratchSandboxProject
    if (cs.inPersonalSandbox) return null // loaded as the initial project, with its sprites
    return cs.scratchExternalState
  }, [
    isTeacherEditing,
    teacherLiveCode,
    isForcedTeacherLive,
    displayCode,
    isSandbox,
    cs.scratchSandboxProject,
    cs.inPersonalSandbox,
    cs.scratchExternalState,
  ])

  const showResetBlocks =
    !isViewingPrev &&
    !isSandbox &&
    !cs.inPersonalSandbox &&
    !isForcedTeacherLive &&
    !isTeacherEditing
  const calmConfig = calm
    ? { ...calm, onResetBlocks: showResetBlocks ? cs.handleResetCode : null }
    : null

  return (
    <div style={s.scratchStudentWorkspace}>
      {showResetBlocks && !calm && (
        <div style={{ display: 'flex', flexShrink: 0, paddingBottom: 4 }}>
          <button
            className="btn-ghost-outline"
            style={s.resetBtn}
            onClick={cs.handleResetCode}
            title="Reset blocks to the starter blocks for this task"
          >
            Reset Blocks
          </button>
        </div>
      )}
      <ScratchWorkspace
        key={`scratch-${viewingTaskId ?? currentTaskId}-${isSandbox ? 'sandbox' : cs.inPersonalSandbox ? 'personal-sandbox' : 'task'}-${liveEndEpoch}`}
        task={cs.inPersonalSandbox ? personalSandboxTask : task}
        predefinedBlocks={predefinedBlocks}
        prebuiltStacks={prebuiltStacks}
        respectStudentEditable={!cs.inPersonalSandbox}
        readOnly={isViewingPrev || isForcedTeacherLive || isTeacherEditing}
        unrestricted={isSandbox || (cs.inPersonalSandbox && !personalSandboxTask?.toolbox)}
        assetsPath={resolveAssetsPath(lesson.assetsPath) || undefined}
        initialState={initialProject}
        onStateChange={detached ? undefined : cs.handleScratchChange}
        onActivity={detached ? undefined : cs.handleScratchActivity}
        onSpriteStatesChange={detached ? undefined : cs.handleScratchSpriteState}
        onCursorMove={detached ? undefined : cs.handleScratchCursor}
        onBlockDragMove={detached ? undefined : cs.handleScratchBlockDrag}
        onCheckResult={detached || cs.inPersonalSandbox ? undefined : cs.handleScratchCheck}
        externalState={externalState}
        onExternalStateApplied={
          detached || ownSandbox ? undefined : () => cs.consumePushedWork?.(isSandbox)
        }
        externalSpriteState={isForcedTeacherLive ? displaySpriteState : null}
        externalCursor={isForcedTeacherLive ? displayCursor : null}
        externalBlockDrag={isForcedTeacherLive ? displayBlockDrag : null}
        syncNowKey={activeStudentView === identityId ? activeStudentView : null}
        onVisiblePanesChange={detached ? undefined : onVisiblePanesChange}
        highlightedPanes={highlightedPanes}
        forcedPane={forcedPane}
        forcedPaneToken={forcedPaneCommand?.pushedAt ?? null}
        runToken={detached ? null : cs.remoteRunToken}
        onRunTokenHandled={detached ? undefined : cs.acknowledgeRemoteRun}
        onSlowMoUse={detached ? undefined : cs.recordSlowMoUse}
        calm={calmConfig}
        phoneLayout={!!isMobile && !calm}
        // No cs.runtimeAwayRef: a preview or a throwaway copy, which remembers nothing.
        runtimeKey={
          detached || !cs.runtimeAwayRef
            ? null
            : `${lessonId}|${identityId}|${viewingTaskId ?? currentTaskId}|${cs.inPersonalSandbox ? 'personal' : isSandbox}`
        }
        runtimeAwayRef={cs.runtimeAwayRef}
      />
    </div>
  )
}

const s = {
  scratchStudentWorkspace: {
    flex: '1 1 auto',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    height: 'auto',
    overflow: 'hidden',
  },
  resetBtn: {
    fontSize: 14,
    padding: '9px 20px',
    color: '#6b7280',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    background: '#fff',
    cursor: 'pointer',
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
  },
}
