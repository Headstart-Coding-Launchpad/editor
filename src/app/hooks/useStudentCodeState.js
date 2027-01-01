import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import {
  FEEDBACK_TIMING,
  checkAllowedForSubmit,
  evaluateCheck,
  evaluateCheckWithCode,
  evaluateCheckWithFeedback,
  evaluateTaskWithoutRun,
  NO_RUN_RESULTS,
  getStageOfferMatchThreshold,
  normalizeChecks,
  normalizeFeedbackChecks,
  evaluateSingleCheck,
  outputForChecks,
  isCodeCheck,
  isRunAttemptedCheck,
  resolveTestCheck,
} from '../../modules/checks'
import {
  flattenTasks,
  findTaskById,
  getCompleteStage,
  getNextRevealableStage,
  getRevealableStages,
  getStageRole,
  getStarterStage,
  isRevealableStage,
} from '../../shared/taskUtils'
import {
  TEACHER_LIVE_PIN_REVEAL_KEY,
  TEACHER_LIVE_REVEAL_KEY,
  getTeacherLivePin,
  isTeacherLivePinLogged,
} from '../../shared/taskStages.js'
import { resolveAssetsPath } from '../../shared/assetPaths'
import { givenCodeOf } from '../../shared/emojiInCode.js'
import { isFlaggablePaste, isSamePasteText, measurePaste } from '../../shared/pasteDetection'
import { DEFAULT_FS, normaliseDirPath } from '../../modules/filesystem/filesystem'
import { DEFAULT_CIRCUIT } from '../../modules/electronics/circuit'
import { makeDefaultDesktop } from '../../modules/desktop/desktopState'
import { decodeFileKey } from '../../shared/fileKeys'
import { teacherHighlightsFor } from '../../shared/teacherHighlightsEditor'
import { AUTO_CHECK_LEAVE, isAutoAttempt } from '../../shared/autoCheck'
import { useCleanPreviewStore } from './useCleanPreviewStore'
import {
  resolveRemoteResetTarget,
  resolveSavedCarrySource,
  selectHtmlTaskFiles,
  selectPythonTaskCode,
  selectTaskMeta,
} from '../studentTaskContent'
import { decodeSessionFiles, getFileType } from '../../shared/workspaceData'
import { getPreviewDoc, resolveIframeErrorLocation } from '../../modules/html/iframe'
import { buildCodeCheckContext } from '../codeCheckContext'
import { useCheckFeedback } from './useCheckFeedback'
import { useLatestRef } from './useLatestRef'
import { useLastClassCode } from './useLastClassCode'
import { buildStudentHintState, lastErrorLine } from '../studentHints.js'
import { useSandboxCodePush } from './useSandboxCodePush'
import { undoSandboxRun } from './undoSandboxRun'
import { useStudentPresenceReporting } from './useStudentPresenceReporting'
import { createStudentPersistence } from './createStudentPersistence'
import { createScratchStore } from './createScratchStore'
import { useTeacherLivePublish } from './useTeacherLivePublish'
import { useHtmlInspectorLive } from './useHtmlInspectorLive'
import { useSlowMoLog } from './useSlowMoLog'
import { useCourseLog } from './useCourseLog'
import { useScrubLog } from './useScrubLog'
import { useScrubAfterPass } from './useScrubAfterPass'
import { useScrubPreview } from './useScrubPreview'
import { useActivityState } from './useActivityState'
import {
  getModuleHostedActivity,
  getTaskActivity,
  isHostedActivityTask,
  isModuleHostedActivityTask,
} from '../../activities/registry.pure.js'
import { solutionOrInitialState } from '../../activities/state.js'
import {
  assembleCodeArrangement,
  getAttemptPlacements,
  getCodeArrangeEntryFile,
  getCodeArrangeSlotCode,
} from '../../shared/codeArrange.js'
import { buildSharedWorkspaceSnapshot } from '../sharedWorkspacePayload'
import { useLessonStorageAssets } from '../../shared/useLessonStorageAssets'
import { useTypeAssets } from '../../shared/useTypeAssets'
import { getLessonModule } from '../../modules/registry'
import { getModuleDefinition } from '../../modules/definitions.js'
import { cloneArcadeDesign } from '../../modules/arcade/design'
import { runWithRuntime } from './runWithRuntime'
import { judgeRun, liveTickEligible, liveTickTaskEligible } from './runJudge'
import { missingRecordRunFields, recordRun } from './runRecord'
import { useVariablesPanel } from './useVariablesPanel'
import { useStudentBadgeSignals } from './useStudentBadgeSignals'
import { useStudentTypingStats } from './useStudentTypingStats'
import { runErrorFor, runErrorName, signalKey } from '../../badges/signals'
import { listTileHighlights } from '../../shared/tutorTileHighlights.js'
import { getPredictRunLock } from '../../shared/variablesPanel/variablesPanel.js'
import { combineRunLocks, getRunCountLock } from '../../shared/runCounts.js'
import { useCrossLessonCarry } from './useCrossLessonCarry'
import {
  crossLessonFallbackReason,
  crossLessonFallbackRecord,
} from '../../shared/roster/crossLessonCarry'
import {
  asleepNote,
  getPythonHealthLevel,
  isPythonStuck,
  onPythonStuckChange,
} from '../../modules/python/pythonHealth'
import { isReloadResume, markReloadResume, reloadPage } from '../pythonReload'
import { SOLO, forgetTyped, noteReset, noteTyped, typedEdit } from '../ownTyping'
import { initPyodide } from '../../modules/python/pyodide'

// The generic work slot before any module has loaded work into it.
const EMPTY_WORK = Object.freeze({ moduleType: null, taskId: null, value: null })
// A work-slot module's interaction before its workspace has reported one.
const DEFAULT_INTERACTION = Object.freeze({ currentDir: '/', openFile: null })

// A files module's work before any has loaded, and while the slot holds another module's.
const NO_FILES_WORK = Object.freeze({ files: Object.freeze([]), activeFile: '' })
const EMPTY_TILE_HIGHLIGHTS = Object.freeze([])

// A workspace that runs on the shared Pyodide (Python, Turtle, Electronics): the only ones that
// can be "Python stuck" (R3).
function usesPythonRuntime(type) {
  const init = getLessonModule(type)?.runtime?.init
  return !!init && init === initPyodide
}

// The module definition when `type` declares `workSlot` (every module since plan step 4.5).
function workSlotDefinition(type) {
  const definition = getModuleDefinition(type)
  return definition?.workSlot ? definition : null
}

// Whether a work-slot module's work is code the student writes, from capabilities.sandboxState
// 'code' / 'files' (python, turtle, arcade, electronics, html; plan step 4.8, not meta.language),
// rather than a structured state (scratch, filesystem, desktop). An info task clears code work.
function isCodeWork(definition) {
  const kind = definition?.capabilities.sandboxState
  return kind === 'code' || kind === 'files'
}

// Whether the work is one code string on the code channel (python, turtle, arcade, electronics):
// what the `code` alias and the code editor's handleCodeChange speak.
function isCodeStringWork(definition) {
  return isCodeWork(definition) && definition.wire.sandboxChannel === 'code'
}

// Whether the module's work travels on the files channel (html): its value is
// `{ files, activeFile }` (filesWorkSlot in src/modules/moduleContract.js).
function isFilesWork(definition) {
  return definition?.wire.sandboxChannel === 'files'
}

// The `code` alias: the code of the code-string module the slot holds, '' otherwise.
function codeOfSlot(slot) {
  const definition = workSlotDefinition(slot.moduleType)
  return isCodeStringWork(definition) ? definition.workSlot.stored(slot.value).work : ''
}

// The `files` / `activeFile` aliases: the files module's work the slot holds, else none.
function filesWorkOfSlot(slot) {
  return isFilesWork(workSlotDefinition(slot.moduleType)) ? slot.value : NO_FILES_WORK
}

// A module's work as its teacherLive / run fields: `{ code }` on the code channel, `{ files }`
// (a filename → content map) on the files channel.
function liveWorkFields(definition, stored) {
  return isFilesWork(definition)
    ? { files: definition.wire.toFilesMap(stored) }
    : { code: definition.wire.toCode(stored) }
}

/**
 * Owns all student editor/code workspace state: code, files, output, checks, personal sandbox,
 * Pyodide lifecycle, iframe, run handlers, and localStorage persistence.
 *
 * Receives currentTaskId, viewingTaskId, phase, and session write callbacks from the caller.
 */
export function useStudentCodeState({
  lessonId,
  // The Realtime Database key of the live class (src/shared/sessionKey.js); the lesson id for
  // links with no tutor on them.
  sessionKey = lessonId,
  lesson,
  currentTaskId,
  viewingTaskId,
  phase,
  effectiveIdentity,
  identity,
  session,
  connected,
  teacherPresentation,
  previewMode,
  // A throwaway copy that seeds the in-memory store before mounting (SharedWorkspaceViewer)
  // keeps what it seeded instead of starting clean.
  keepSeededWork = false,
  // Session write commands
  writeStudentRun,
  writeStudentHintState,
  logAttempt: logSessionAttempt,
  writeStudentAnswer,
  writeStudentDraft,
  writeStudentCode,
  writeStudentArcadeDesign,
  writeStudentTurtleResult,
  writeStudentStageResult,
  writeStudentTaskRun,
  writeStudentSpriteState,
  writeStudentCursor,
  writeStudentBlockDrag,
  writeStudentCodeArrangeSlots,
  writeStudentFiles,
  writeStudentOutput,
  writeStudentInputState,
  writeStudentInteraction,
  recordStudentCarryFallback,
  recordSupportStageReveal,
  recordStudentPaste,
  recordStudentTyping,
  recordStudentTileMiss,
  writeStudentVariables,
  recordVariablePredictions,
  writeStudentPersonalSandbox,
  writeStudentPresence,
  // students/{id}/health ('ok' | 'python_stuck' | 'screen_error'), written once on a change
  // (useSession.writeStudentHealth); reached through syncHealth.
  writeStudentHealth,
  registerPresence,
  removeStudent,
  updateTeacherLive,
  setTeacherLive,
  setTeacherLiveReference,
  removeTeacherHighlight,
  removeTeacherTileHighlights,
  clearTeacherAnswerEdit,
  clearRemoteRun,
  // Live badges: marks a logged attempt as errored after the fact (Arcade), and the
  // studentSignals writers useStudentBadgeSignals records through (see useSession).
  flagAttemptError,
  badgeSignalWriters,
}) {
  const [output, setOutput] = useState('')
  const [runStatus, setRunStatus] = useState(null)
  // Turtle module only: the { state, commands, calls } snapshot from the most recent run,
  // used by TurtleStudentWorkspace to redraw its canvas. Ephemeral/in-memory only (Phase 1) —
  // not persisted or synced to teacher-live yet, so it resets wherever output does.
  const [turtleResult, setTurtleResult] = useState(null)
  // Python only: the Python Stage drawing of the most recent run ({ commands }, src/shared/stage/),
  // null when cleared. Shown by the python workspace's stage pane; synced like turtleResult.
  const [stageResult, setStageResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [runningTests, setRunningTests] = useState(false)
  const [iframeSrc, setIframeSrc] = useState(null)
  const [inputPrompt, setInputPrompt] = useState(null)
  // Workspace-owned modules (workSlot.workspaceOwned: Scratch) keep their work in the workspace.
  // Restored work (reset, stage, complete, teacher edit) is pushed to it as `pushedWork` with its
  // code stage (`pushedStageIndex`, null = none); a teacher sandbox push: `sandboxPushedWork`.
  // Aliased as scratchExternalState, scratchActiveStageIndex and scratchSandboxProject.
  const [sandboxPushedWork, setSandboxPushedWork] = useState(null)
  const [pushedWork, setPushedWork] = useState(null)
  const [pushedStageIndex, setPushedStageIndex] = useState(null)
  // A tutor's complete code sent during a cross-lesson carry hold: its task id, until the
  // workspace loads it (reported then) or it is dropped.
  const heldCompleteTaskRef = useRef(null)
  // Generic work slot (module contract v2, plan steps 4.3–4.5; every definition declares
  // `workSlot` + `checking`): the work value tagged with its module and task, a code string,
  // Arcade's `{ code, arcadeDesign }`, html's `{ files, activeFile }`, Scratch's reported states, a
  // filesystem tree or a desktop state. Readers trust `value` only for the module in `moduleType`
  // (workValueFor), so a composed lesson switching modules never publishes, saves or checks the
  // previous module's work. The old `code` / `arcadeDesign` / `files` / `activeFile` derive from it
  // (codeOfSlot, filesWorkOfSlot). `interactions`: each module's latest { currentDir, openFile }.
  const [work, setWorkState] = useState(EMPTY_WORK)
  const [interactions, setInteractionsState] = useState({})
  const [editorSelection, setEditorSelection] = useState(null)
  const [editorActivity, setEditorActivity] = useState(null)
  // Runtime error-line highlight (src/shared/errorLine.js errorLineField). errorLine: Python's
  // failing line (single-file editor). htmlErrorLocation: { file, line }, as HTML/JS has several
  // files; the workspace shows the highlight only while that file's tab is active.
  const [errorLine, setErrorLine] = useState(null)
  const [htmlErrorLocation, setHtmlErrorLocation] = useState(null)
  const [inPersonalSandbox, setInPersonalSandbox] = useState(false)
  const [localSupportStageReveals, setLocalSupportStageReveals] = useState({})
  const [supportStageVisibility, setSupportStageVisibility] = useState({})
  const [supportStageOffers, setSupportStageOffers] = useState({})
  const [targetedStageOffer, setTargetedStageOffer] = useState(null)
  const [targetedPreviewStageIndex, setTargetedPreviewStageIndex] = useState(null)
  const targetedStageOfferMatchCountsRef = useRef({})

  const iframeRef = useRef(null)
  const appendOutputRef = useRef(null)
  // Bumped on every task change; a run started before it is a previous task's run
  // (runWithRuntime's stillOnTask).
  const runEpochRef = useRef(0)
  // Set by handleRun while a program is running: echoes a submitted input()
  // line into the output and mirrors it in one write (see handleInputSubmit).
  const submitInputEchoRef = useRef(null)
  const outputMirrorRef = useRef(null)
  // Tasks this tab has had a teacher edit the answer on (StudentModal "Edit
  // answers"): their logged attempts carry teacherAssisted for the report.
  const teacherAssistedTaskIdsRef = useRef(new Set())
  const appliedTeacherAnswerEditAtRef = useRef(null)
  // A teacher's "Edit answers" tiles for a code_arrange task (`{ slots, taskId, at }`), applied
  // once to that task's board by CodeArrangeTaskContainer (which acknowledges it) and dropped when
  // the student moves task, so it never lands on another task's board or later placements.
  const [teacherCodeArrangeEdit, setTeacherCodeArrangeEdit] = useState(null)
  // A teacher "Start again" / "Complete" reset of a code_arrange task: `{ slots, taskId, at }`,
  // applied to that task's tiles by CodeArrangeTaskContainer (which then acknowledges it) so the
  // board matches the reset code slot.
  const [codeArrangeReset, setCodeArrangeReset] = useState(null)
  const [teacherAnswerNoticeAt, setTeacherAnswerNoticeAt] = useState(null)
  // Bumped when the teacher presses Run for this student; each module
  // workspace reacts via useRemoteRunTrigger with its own Run action.
  const [remoteRunToken, setRemoteRunToken] = useState(null)
  // Latest in-progress input() state, kept regardless of whether a teacher is
  // watching, so opening StudentModal mid-prompt can publish it immediately.
  const inputPromptRef = useRef(null)
  // The input() answers of the Run in progress (handleRun, handleInputSubmit), handed to the
  // scrub previews afterwards so programs with input() can preview live (useScrubPreview).
  const runAnswersRef = useRef(null)
  // The latest handleRun, for the checks a scrub runs when it ends (useScrubPreview runChecks).
  const handleRunRef = useRef(null)
  // Request 131, a typed redraw's pass (commitLivePass): a Run always wins. Runs started and not
  // yet finished, and every Run ever started; the student's latest edit typed in the editor, with
  // the count it saw (null after any other edit); and the tutor's Mark Fail (its pushedAt) that
  // the student's own Run has answered (tutorHoldsLiveTick).
  const runIntentRef = useRef(0)
  const runCallsRef = useRef(0)
  const typedEditRef = useRef(null)
  const answeredMarkFailRef = useRef(null)
  // The transition rule (round 5): the judge's verdict on the last finished preview of this task
  // opening (`{ moduleType, taskId, passed }`, null when there is none yet), so a typed redraw
  // ticks only when the one before it did not pass. Forgotten whenever the work is replaced from
  // outside, the task changes, is un-solved or the tutor overrides it; kept when a preview of code
  // the student has since changed finishes (commitLivePass). The task a live pass ticked (a Run
  // of it hands the attempt over, recordContext); useScrubPreview's cancelTypedEdit (restoreWork).
  const lastRedrawRef = useRef(null)
  const livePassTaskRef = useRef(null)
  const cancelTypedEditRef = useRef(null)
  // The code restoreWork last put in (Reset, a tutor's edit, carried work), until the student's
  // own typing: an un-solve in the same commit keeps the editor's redraw of it (round 7).
  const restoredCodeRef = useRef(null)
  const inputValueRef = useRef('')
  const lastRuntimeCodeWriteRef = useRef(0)
  const outputRafIdRef = useRef(null)
  const runtimeCodeRafIdRef = useRef(null)
  const pendingRuntimeCodeRef = useRef(null)
  const idleFeedbackTimerRef = useRef(null)
  const htmlSupportAttemptsRef = useRef(new Map())
  // Latest code_arrange tile placement (owned by CodeArrangeTaskContainer), mirrored here so the
  // "teacher starts watching" effect below can publish it at once (handleCodeArrangeSlotsChange)
  // and Run can assemble the program from the tiles if the code slot lost it; the task id is the
  // task the board reported for.
  const codeArrangeSlotStateRef = useRef({})
  const codeArrangeSlotTaskIdRef = useRef(null)

  // Every attempt goes through here: a code_arrange attempt also records its tile placements
  // (blank id -> tile id) beside the assembled program, from the board this hook was last told
  // about for that task. Other tasks' attempts pass straight through.
  function logAttempt(anonymousId, taskId, fields = {}) {
    const placements =
      fields?.auto || fields?.placements !== undefined ? null : codeArrangeAttemptPlacements(taskId)
    // Whichever path logs it (Run, tests, Submit, Scratch, Arcade): a task the tutor edited is
    // never the child's unaided work.
    const assisted = teacherAssistedTaskIdsRef.current.has(taskId)
    return logSessionAttempt?.(anonymousId, taskId, {
      ...fields,
      ...(placements ? { placements } : {}),
      ...(assisted ? { teacherAssisted: true } : {}),
    })
  }

  function codeArrangeAttemptPlacements(taskId) {
    if (taskId == null || String(codeArrangeSlotTaskIdRef.current) !== String(taskId)) return null
    const task = findTaskById(lesson?.tasks, taskId)
    if (!isModuleHostedActivityTask(task)) return null
    return getAttemptPlacements(task, codeArrangeSlotStateRef.current)
  }

  const IDLE_FEEDBACK_DELAY_MS = 900

  // Stable refs for stale-closure-safe reads inside async handlers and callbacks
  const identityRef = useLatestRef(identity)
  const lessonRef = useLatestRef(lesson)
  const currentTaskIdRef = useLatestRef(currentTaskId)
  const phaseRef = useLatestRef(phase)
  // Turtle only: mirrors turtleResult so currentTeacherLivePayload (built in useTeacherLivePublish,
  // which gets refs only) reads the latest without a stale closure; set in the same pass as
  // setRunStatus, so the runStatus-keyed publish effect always sees the fresh value.
  const turtleResultRef = useLatestRef(turtleResult)
  const stageResultRef = useLatestRef(stageResult)
  const arcadeDesignWriteTimerRef = useRef(null)
  const spriteStateLastSentRef = useRef(0)
  const spriteStatePendingTimerRef = useRef(null)
  const spriteStatePendingPayloadRef = useRef(null)
  const outputRef = useLatestRef(output)
  const runStatusRef = useLatestRef(runStatus)
  const sessionRef = useLatestRef(session)
  const activeStudentViewRef = useLatestRef(session?.activeStudentView)
  const editorSelectionRef = useLatestRef(editorSelection)
  const editorActivityRef = useLatestRef(editorActivity)
  const inPersonalSandboxRef = useLatestRef(inPersonalSandbox)

  // The name-tag panel (a task's showVariables): see useVariablesPanel.js.
  const variablesPanel = useVariablesPanel({
    effectiveIdentity,
    currentTaskId,
    sessionRef,
    phaseRef,
    activeStudentViewRef,
    teacherPresentation,
    writeStudentVariables,
    recordVariablePredictions,
  })
  // Live badge signals (topic opens, shortcuts, first edits, complete shown, sandbox runs),
  // gated off for the presentation window, previews and solo.
  const badgeSignals = useStudentBadgeSignals({
    phase,
    identity,
    session,
    teacherPresentation,
    previewMode,
    currentTaskId,
    inPersonalSandbox,
    writers: badgeSignalWriters,
  })
  // Typing measures for the session report (src/shared/typingStats.js): live lesson code tasks
  // of a typing lesson type only, keyboard devices only. The editor reports keystrokes through
  // the BadgeSignalsContext; Run (handleRun) and task changes send the per-task totals.
  const typingStats = useStudentTypingStats({
    phase,
    identity,
    session,
    teacherPresentation,
    previewMode,
    currentTaskId,
    lessonType: lesson?.type,
    inPersonalSandbox,
    writers: { recordStudentTyping },
  })
  // Updated synchronously by setWork / setInteraction (not on render), so a handler that runs
  // straight after another in the same event — e.g. Desktop opening a file calls
  // handleDesktopChange then handleDesktopInteraction, or a MicroPython run rewriting the
  // circuit — sees the work it just set.
  const workRef = useRef(work)
  const taskWorkRef = useRef(work) // the task's work, kept while the personal sandbox has the slot
  const interactionsRef = useRef(interactions)
  // The old `codeRef`, now read through the slot (always as fresh as workRef): handed to
  // useTeacherLivePublish and read by handlers that still speak in code strings.
  const [codeRef] = useState(() => ({
    get current() {
      return codeOfSlot(workRef.current)
    },
  }))
  // The old `filesRef` / `activeFileRef`, likewise read through the slot (files modules: html).
  const [filesRef] = useState(() => ({
    get current() {
      return filesWorkOfSlot(workRef.current).files
    },
  }))
  const [activeFileRef] = useState(() => ({
    get current() {
      return filesWorkOfSlot(workRef.current).activeFile
    },
  }))
  // Each module's fallback work, created once per hook instance (a stable reference, like the
  // old per-module useState initialisers).
  const defaultWorkRef = useRef({})

  function defaultWorkFor(moduleType) {
    const slot = getModuleDefinition(moduleType)?.workSlot
    if (!slot) return null
    if (!Object.hasOwn(defaultWorkRef.current, moduleType)) {
      defaultWorkRef.current[moduleType] = slot.empty()
    }
    return defaultWorkRef.current[moduleType]
  }

  // The latest work for `moduleType`, or that module's default when the slot holds another
  // module's (or no) work.
  function workValueFor(moduleType) {
    const current = workRef.current
    return current.moduleType === moduleType ? current.value : defaultWorkFor(moduleType)
  }

  // workValueFor for render: from the rendered `work` state rather than the ref.
  function renderedWorkFor(moduleType) {
    return work.moduleType === moduleType ? work.value : defaultWorkFor(moduleType)
  }

  function setWork(moduleType, value) {
    const current = workRef.current
    const taskId = currentTaskIdRef.current ?? null
    if (current.moduleType === moduleType && current.value === value && current.taskId === taskId)
      return
    const next = { moduleType, taskId, value }
    workRef.current = next
    setWorkState(next)
  }

  // An information or activity task has no work: the slot forgets the code it held.
  function clearWork() {
    if (workRef.current === EMPTY_WORK) return
    workRef.current = EMPTY_WORK
    setWorkState(EMPTY_WORK)
  }

  // Restored work (load, reset, stage, complete, sandbox, teacher edit and push) is normalised by
  // the module (the student's own edits are stored as reported). A workspace-owned module's is
  // pushed to its workspace, with its code stage when `stageIndex` is given (null: none). Returns it.
  function restoreWork(moduleType, value, { stageIndex } = {}) {
    const { workSlot } = getModuleDefinition(moduleType)
    const restored = workSlot.normalise(value)
    // Work replaced from outside is not the student's typing: a typed redraw still to come may
    // not tick on it, nor paint over it, and no earlier redraw counts for the transition rule
    // (request 131, commitLivePass; cancelTypedEdit).
    typedEditRef.current = null
    lastRedrawRef.current = null
    cancelTypedEditRef.current?.()
    const restoredCode = workSlot.stored(restored)?.work
    restoredCodeRef.current = typeof restoredCode === 'string' ? restoredCode : null
    if (workSlot.workspaceOwned) {
      heldCompleteTaskRef.current = null
      setPushedWork(restored)
      if (stageIndex !== undefined) setPushedStageIndex(stageIndex)
    } else {
      setWork(moduleType, restored)
    }
    return restored
  }

  // A module's work as its storage and wire hooks take it: `{ work, meta }` (Arcade: the code,
  // plus `{ arcadeDesign }`).
  function storedWork(moduleType, value = workValueFor(moduleType)) {
    return getModuleDefinition(moduleType).workSlot.stored(value)
  }

  // Arcade's design has its own mirror: sent to a watching tutor on load, reset and watch start.
  function mirrorDesignIfWatched(moduleType, value) {
    const { arcadeDesign } = storedWork(moduleType, value).meta
    clearTimeout(arcadeDesignWriteTimerRef.current) // a pending edit is older than this
    const id = sessionRef.current?.activeStudentView
    if (arcadeDesign !== undefined && !teacherPresentation && id && id === identity?.anonymousId)
      writeStudentArcadeDesign?.(id, arcadeDesign)
  }

  // The work with `code` as its storage/wire work, the rest (Arcade's design) kept from `base`.
  function withCode(moduleType, code, base = workValueFor(moduleType)) {
    return getModuleDefinition(moduleType).workSlot.fromStored({ work: code, meta: {} }, base)
  }

  // Code modules treat the run as part of the code: restoring their work clears it (and html's
  // preview).
  function clearRunFor(moduleType) {
    if (getModuleDefinition(moduleType).workSlot.kind === 'code') clearRun()
  }
  function clearRun() {
    clearRunOutput()
    setIframeSrc(null)
  }
  function clearRunOutput() {
    setOutput('')
    setTurtleResult(null)
    variablesPanel.clear()
    setStageResult(null)
    setRunStatus(null)
  }

  // Saves restored work (show stage or complete, a persisting remote reset, a state module's Reset):
  // code-string modules save the cleared run with the code; others (html: one record per file) the
  // work through their storage adapter. Nothing is saved for missing work.
  function persistRestoredWork(moduleType, value) {
    const definition = getModuleDefinition(moduleType)
    const { workSlot } = definition
    const { work: stored, meta } = workSlot.stored(value)
    if (stored == null) return
    const actorId = effectiveIdentity?.anonymousId
    if (workSlot.kind === 'code' && definition.storage.layout === 'record') {
      persistence.saveRunRecord(moduleType, actorId, currentTaskId, stored, {
        output: '',
        runStatus: null,
        ...meta,
      })
    } else {
      persistence.saveWork(moduleType, actorId, currentTaskId, stored, meta)
    }
    // Arcade: a watching tutor gets it here; on Sprites or Tilemaps no code editor echoes it.
    const id = sessionRef.current?.activeStudentView
    if (workSlot.remoteResetPersists && !teacherPresentation && id === identity?.anonymousId && id)
      writeStudentCode(id, definition.wire.toCode(stored))
    mirrorDesignIfWatched(moduleType, value)
  }

  function interactionFor(moduleType) {
    return interactionsRef.current[moduleType] ?? DEFAULT_INTERACTION
  }

  function setInteraction(moduleType, interaction) {
    const next = { ...interactionsRef.current, [moduleType]: interaction }
    interactionsRef.current = next
    setInteractionsState(next)
  }

  // Render-time names derived from the slot: the old `code`, `files` and `activeFile` state,
  // and the current module's stored work, which useTeacherLivePublish tracks as a publish
  // trigger (null for a workspace-owned module, which publishes each report itself).
  const code = codeOfSlot(work)
  const { files, activeFile } = filesWorkOfSlot(work)
  // Predict mode's Run lock (showVariables.lockRun), shared by run-count boxes (runCounts:
  // predict, src/shared/runCounts.js, the boxes shown on the current code): never for the
  // presenter or in the personal sandbox. The workspaces disable Run and slow-mo while it is
  // set; a tutor's remote Run still runs.
  const predictRunLock = (() => {
    if (teacherPresentation || inPersonalSandbox) return null
    const lockTask = findTaskById(lesson?.tasks, currentTaskId)
    return combineRunLocks(
      getPredictRunLock(lockTask, variablesPanel.predictions),
      getRunCountLock(lockTask, variablesPanel.predictions, code)
    )
  })()
  const lessonSlotDefinition = workSlotDefinition(lesson?.type)
  const renderedStoredWork =
    lessonSlotDefinition && !lessonSlotDefinition.workSlot.workspaceOwned
      ? storedWork(lesson.type, renderedWorkFor(lesson.type)).work
      : null

  // ─── Runtime status ───────────────────────────────────────────────────────

  const [pyodideStatus, setPyodideStatus] = useState('idle')

  useEffect(() => {
    const mod = getLessonModule(lesson?.type)
    if (!lesson || !mod?.runtime?.init || mod.runtime.isReady()) return
    // No progress callback: nothing shows the raw progress text, and passing one once clobbered
    // pyodideStatus's 'loading'/'ready'/'error' enum, breaking the banner and Run-button state.
    setPyodideStatus('loading')
    mod.runtime
      .init()
      .then(() => setPyodideStatus('ready'))
      .catch(() => setPyodideStatus('error'))
  }, [lesson])

  // Python stuck (the worker died, or has not got ready in time: src/modules/python/
  // pythonHealth.js, R3) is 'error' too: the code pane shows "Python fell asleep" with one Reload
  // button; a slow load that finishes after all clears it. `pythonStuck` is that flag alone, for a
  // Python workspace only: a plain load error ('error' without it) keeps Run on so a Run retries
  // the load (initRuntimeIfNeeded), never reaching the tutor as Python stuck. Only a really stuck
  // worker (level 'stuck': errored, or 180 s) reaches the tutor; a slow load only shows the prompt.
  const [pythonWorkerStuck, setPythonWorkerStuck] = useState(isPythonStuck)
  const [pythonLevel, setPythonLevel] = useState(getPythonHealthLevel)
  const pythonStuck = pythonWorkerStuck && usesPythonRuntime(lesson?.type)
  const pythonStuckForTutor = pythonStuck && pythonLevel === 'stuck'
  useEffect(() => {
    const usesPython = () => usesPythonRuntime(lessonRef.current?.type)
    setPythonWorkerStuck(isPythonStuck())
    setPythonLevel(getPythonHealthLevel())
    if (isPythonStuck() && usesPython()) setPyodideStatus('error')
    return onPythonStuckChange((stuck, level) => {
      setPythonWorkerStuck(stuck)
      setPythonLevel(level)
      if (!usesPython()) return
      if (stuck) setPyodideStatus('error')
      else if (getLessonModule(lessonRef.current?.type)?.runtime?.isReady?.()) {
        setPyodideStatus('ready')
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function initRuntimeIfNeeded() {
    const mod = getLessonModule(lesson?.type)
    if (!mod?.runtime?.isReady || mod.runtime.isReady()) return
    setPyodideStatus('loading')
    try {
      await mod.runtime.init()
    } catch (err) {
      setPyodideStatus('error')
      throw err
    }
    setPyodideStatus('ready')
  }

  // The tutor's chip (students/{id}/health, R3): one value derived from every source, so no
  // source can clear another's problem. Sources: Python stuck (pythonStuckForTutor) and each
  // RenderErrorBoundary showing its fallback (setScreenError, by boundary name). A screen error
  // shows over Python stuck (its fallback hides the Python prompt). Sent when a source, Python's
  // status, the phase or the student changes (a fresh page clears what an earlier page left);
  // useSession.writeStudentHealth skips a value already on the node, so a healthy student writes
  // nothing. Own screen only. Outside a live lesson (waiting, solo, lesson complete) only while the
  // student's node exists: a fresh page still clears a stale problem, never makes a node (10 Nov).
  const pythonStuckRef = useRef(false)
  const screenErrorsRef = useRef(new Set())
  const hasStudentNode = !!session?.students?.[identity?.anonymousId]
  const healthWriterRef = useLatestRef({
    writeStudentHealth,
    teacherPresentation,
    previewMode,
    hasStudentNode,
  })
  const syncHealth = useCallback(() => {
    const {
      writeStudentHealth: write,
      teacherPresentation: tp,
      previewMode: pm,
      hasStudentNode: hasNode,
    } = healthWriterRef.current
    const anonymousId = identityRef.current?.anonymousId
    if (!anonymousId || !write || tp || pm) return
    const inLesson = phaseRef.current === 'lesson' || phaseRef.current === 'sandbox'
    if (!inLesson && !hasNode) return
    const health =
      screenErrorsRef.current.size > 0
        ? 'screen_error'
        : pythonStuckRef.current
          ? 'python_stuck'
          : 'ok'
    Promise.resolve(write(anonymousId, health)).catch(() => {})
    // Refs only: stable for the component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // A boundary's fallback showed (active) or went (Try again, or a task change resetting it).
  const setScreenError = useCallback(
    (source, active) => {
      const errors = screenErrorsRef.current
      const before = errors.size > 0
      if (active) errors.add(source)
      else errors.delete(source)
      if (errors.size > 0 !== before) syncHealth()
    },
    [syncHealth]
  )
  useEffect(() => {
    if (pythonStuckForTutor === pythonStuckRef.current) return
    pythonStuckRef.current = pythonStuckForTutor
    syncHealth()
  }, [pythonStuckForTutor, syncHealth])
  useEffect(() => {
    syncHealth()
  }, [phase, identity?.anonymousId, hasStudentNode, syncHealth])

  // The "Python fell asleep" Reload: save the code (the usual per-task save, or the personal
  // sandbox's), note that this task was reloaded from the prompt so a live lesson brings the own
  // save back (src/app/pythonReload.js), then load the page again: only a fresh page knows the
  // current worker file after a deploy. A save that throws (storage full) never stops the reload.
  function reloadAfterPythonStuck() {
    try {
      if (inPersonalSandboxRef.current) savePersonalSandboxSnapshot()
      else saveCurrentWorkSnapshot()
    } catch (err) {
      console.warn('[python reload] could not save before reloading', err)
    }
    if (phaseRef.current === 'lesson') {
      markReloadResume(lessonRef.current?.id ?? lessonId, currentTaskIdRef.current)
    }
    reloadPage()
  }
  // Whether that Reload brings this task's code back, so the prompt may say "Your code is safe":
  // a single-file code task (Python, Turtle) in a live lesson (the resume note above) or in solo
  // (the own save always wins). Not Code Arrange tiles, multi-file tasks or a sandbox.
  const pythonReloadRestoresCode = (() => {
    if (inPersonalSandbox || (phase !== 'lesson' && phase !== 'solo')) return false
    const definition = workSlotDefinition(lesson?.type)
    const slot = definition?.workSlot
    if (slot?.kind !== 'code' || slot.workspaceOwned) return false
    if (definition.storage?.layout === 'perFile') return false
    const task = findTaskById(lesson?.tasks, currentTaskId)
    return !!task && !isModuleHostedActivityTask(task)
  })()

  // ─── Sub-hooks ────────────────────────────────────────────────────────────

  // Keep HTML assets available for a teacher-live HTML task even when this
  // student is currently editing a different module in a composed lesson.
  const { typeStorageAssets: htmlTypeAssets } = useTypeAssets('html')
  const { storageAssets: lessonStorageAssets } = useLessonStorageAssets(
    lesson?.isPlayground ? null : (lesson?.id ?? lessonId),
    lesson?.storageAssets ?? []
  )
  const htmlSharedAssetNames = lesson?.sharedAssetNames ?? null
  const htmlIncludedTypeAssets =
    htmlSharedAssetNames !== null
      ? htmlTypeAssets.filter((a) => htmlSharedAssetNames.includes(a.name))
      : htmlTypeAssets
  const htmlIframeStorageAssets = [
    ...lessonStorageAssets.filter((a) => a.showInEditor),
    ...htmlIncludedTypeAssets.filter((a) => !lessonStorageAssets.some((b) => b.name === a.name)),
  ]

  const myStudentData = session?.students?.[identity?.anonymousId]
  const supportStageReveals = useMemo(
    () => ({
      ...(session?.supportRevealLog?.[effectiveIdentity?.anonymousId]?.[currentTaskId] ?? {}),
      ...(localSupportStageReveals[currentTaskId] ?? {}),
    }),
    [
      session?.supportRevealLog,
      effectiveIdentity?.anonymousId,
      currentTaskId,
      localSupportStageReveals,
    ]
  )
  const activeSupportStageIndex = useMemo(() => {
    const visibility = supportStageVisibility[currentTaskId]
    if (visibility !== undefined) return visibility
    const revealedIndexes = Object.keys(supportStageReveals).map(Number).filter(Number.isInteger)
    return revealedIndexes.length ? Math.max(...revealedIndexes) : null
  }, [currentTaskId, supportStageReveals, supportStageVisibility])
  const offeredSupportStageIndex = supportStageOffers[currentTaskId] ?? null

  // Teacher-live-code support reference: Presentation View's teacherLiveReference broadcast
  // (separate from teacherLive, the all-or-nothing "Go Live" takeover) shown read-only; only the
  // tutor turns it off. Two ways in (see docs/agents/classroom-behaviours.md):
  // - pinned ("Keep showing live code"): students.{id}.teacherLiveReferenceVisible or
  //   session.teacherLiveReferenceVisibleToAll, on every task until unpinned; a per-student
  //   `false` hides the class pin for that student (getTeacherLivePin);
  // - one-off ("Reveal live code"): a supportRevealLog entry for this task
  //   (TEACHER_LIVE_REVEAL_KEY), so it drops off on the next task like a stage reveal.
  // Derived reactively (no "clear" write), so it clears the instant Presentation closes or moves.
  const teacherLivePin = getTeacherLivePin(
    myStudentData?.teacherLiveReferenceVisible,
    session?.teacherLiveReferenceVisibleToAll
  )
  const teacherLiveReferenceRevealed = !!supportStageReveals[TEACHER_LIVE_REVEAL_KEY]
  const teacherLiveReferenceRequested = !!teacherLivePin || teacherLiveReferenceRevealed
  const teacherLiveReferenceActive =
    teacherLiveReferenceRequested &&
    !!session?.teacherLiveReference?.active &&
    session?.teacherLiveReference?.taskId === currentTaskId
  const teacherLiveReferencePinned = !!teacherLivePin && teacherLiveReferenceActive

  // Log a pinned reference once per pin, on the first task it shows, not on every task while
  // pinned (that made the teacher's "Support" chip reappear on every task). A one-off reveal is
  // logged when revealed (StudentModal; "Reveal live code to all" in the remote-reset effect).
  const loggedTeacherLivePinsRef = useRef(new Set())
  useEffect(() => {
    if (!teacherLiveReferencePinned) return
    if (teacherPresentation || phase !== 'lesson') return
    const anonymousId = effectiveIdentity?.anonymousId
    if (!anonymousId) return
    if (loggedTeacherLivePinsRef.current.has(teacherLivePin)) return
    if (isTeacherLivePinLogged(session?.supportRevealLog?.[anonymousId], teacherLivePin)) return
    loggedTeacherLivePinsRef.current.add(teacherLivePin)
    recordSupportStageReveal?.(anonymousId, currentTaskId, TEACHER_LIVE_PIN_REVEAL_KEY, {
      source: 'teacher-auto',
      stageLabel: "Teacher's live code (kept on)",
      pinnedAt: teacherLivePin,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    teacherLiveReferencePinned,
    teacherLivePin,
    teacherPresentation,
    phase,
    effectiveIdentity?.anonymousId,
    currentTaskId,
    recordSupportStageReveal,
  ])

  const teacherHighlights = useMemo(
    () => teacherHighlightsFor(myStudentData?.teacherHighlights, activeFile),
    [myStudentData?.teacherHighlights, activeFile]
  )

  const dismissHighlight = useCallback(
    (highlightId) => {
      if (!identity?.anonymousId) return
      removeTeacherHighlight?.(identity.anonymousId, highlightId)
    },
    [identity, removeTeacherHighlight]
  )

  // Tutor tile highlights on this task's drag-and-drop board (src/shared/tutorTileHighlights.js):
  // only the student's own live lesson work, never the presentation window or Builder preview.
  // The board's host (ActivityHost / CodeArrangeTaskContainer) draws the ones still current and
  // calls dismissTileHighlights when the student moves a highlighted tile.
  const tileHighlightsLive = phase === 'lesson' && !teacherPresentation && !previewMode
  const tileHighlights = useMemo(
    () =>
      tileHighlightsLive
        ? listTileHighlights(myStudentData?.teacherTileHighlights, currentTaskId)
        : EMPTY_TILE_HIGHLIGHTS,
    [tileHighlightsLive, myStudentData?.teacherTileHighlights, currentTaskId]
  )
  // The student's typing history, pushed by the tutor's client to the teacher-write-only
  // sessions/{lessonId}/typingHistory/{anonymousId} (src/shared/typingHistory.js): the Keyboard
  // activity's `showHistory` line. Live lesson only, like the tile highlights.
  const typingHistory = tileHighlightsLive
    ? (session?.typingHistory?.[identity?.anonymousId] ?? null)
    : null
  const dismissTileHighlights = useCallback(
    (highlightIds) => {
      if (!identity?.anonymousId || !highlightIds?.length) return
      removeTeacherTileHighlights?.(identity.anonymousId, highlightIds)
    },
    [identity, removeTeacherTileHighlights]
  )

  const {
    teacherHint,
    checkPassed,
    checkAttempted,
    checkSuggestion,
    repeatedSuggestionCount,
    checkFailCount,
    testResults,
    setTestResults,
    checkPassedRef,
    offeredStageIndex,
    setOfferedStageIndex,
    completePreviewShown,
    setCompletePreviewShown,
    stagePromptAccepted,
    markStagePromptAccepted,
    resetRunFeedback,
    resetCheckFeedback,
    applyCheckFeedback,
    restoreCheck,
  } = useCheckFeedback({ myStudentData, currentTaskId })

  // Mirror the hint on this student's check-feedback banner (and any unopened "Want a hint?"
  // offer) onto their student node so the teacher's card, modal and common-hints strip can
  // show it (src/app/studentHints.js). Live lesson tasks only: sandbox, personal-sandbox,
  // presentation and preview runs neither set nor clear it. Writes only on change.
  const hintSyncEnabled =
    phase === 'lesson' &&
    !teacherPresentation &&
    !previewMode &&
    !inPersonalSandbox &&
    !!effectiveIdentity?.anonymousId &&
    typeof writeStudentHintState === 'function'
  const lastHintSyncRef = useRef({})
  useEffect(() => {
    if (!hintSyncEnabled) return
    const next = buildStudentHintState({
      task: findTaskById(lesson?.tasks, currentTaskId),
      taskId: currentTaskId,
      checkAttempted,
      checkPassed,
      checkSuggestion,
      checkFailCount,
      studentData: myStudentData,
      teacherHint,
      targetedStageOffer,
      offeredSupportStageIndex,
    })
    const scope = `${effectiveIdentity.anonymousId}:${currentTaskId}`
    if (lastHintSyncRef.current.scope !== scope) lastHintSyncRef.current = { scope }
    const written = lastHintSyncRef.current
    const updates = {}
    for (const key of ['studentHint', 'hintOffer']) {
      if (next[key] === undefined) continue
      const serialised = JSON.stringify(next[key])
      if (written[key] === serialised) continue
      written[key] = serialised
      updates[key] = next[key] ? { ...next[key], at: Date.now() } : null
    }
    if (Object.keys(updates).length) {
      Promise.resolve(writeStudentHintState(effectiveIdentity.anonymousId, updates)).catch((err) =>
        console.warn('Failed to sync student hint:', err)
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hintSyncEnabled,
    currentTaskId,
    checkAttempted,
    checkPassed,
    checkSuggestion,
    checkFailCount,
    targetedStageOffer,
    offeredSupportStageIndex,
    myStudentData?.checkOverridePushedAt,
    teacherHint?.at,
  ])

  const sandboxModuleId = lesson?.lessonModule?.id ?? null
  const activityLivePayloadRef = useRef(null)
  const recordedRef = useRef(false) // Stop does not remount: once recorded, stays in memory
  const memorySandbox = (recordedRef.current ||= previewMode === 'recording')
  // Ryan, 23 Dec: tutor-sandbox work is scratch. Set from the sandbox opening until task work is
  // restored; `kept` is the task's work as the sandbox found it.
  const tutorSlotRef = useRef(null)
  const lastKeptRef = useRef(null)
  if (phase === 'sandbox' && !tutorSlotRef.current) {
    const held = inPersonalSandbox ? taskWorkRef.current : workRef.current
    const mine = held.taskId === currentTaskId && held.moduleType === lesson?.type
    lastKeptRef.current = mine ? { ...held } : null
    const reset = myStudentData?.remoteResetPushedAt
    const check = { checkPassed, checkAttempted, checkSuggestion, testResults }
    const override = myStudentData?.checkOverridePushedAt
    const kept = lastKeptRef.current
    tutorSlotRef.current = { kept, reset, taskId: currentTaskId, override, check }
  }
  const inMemory = (teacherPresentation || previewMode) && !keepSeededWork
  const leftRef = useCleanPreviewStore({ active: inMemory, endRun: resetForTaskChange })
  const storeOptions = {
    leftRef,
    memorySandbox,
    lessonId,
    teacherPresentation,
    previewMode,
    inPersonalSandboxRef,
    sandboxModuleId,
  }
  const persistence = createStudentPersistence({ ...storeOptions, tutorSlotRef })
  // Never shut: for the lesson's own work that lands while a tutor sandbox is up.
  const lessonStore = createStudentPersistence(storeOptions)
  const scratchStore = createScratchStore({
    options: storeOptions,
    inPersonalSandbox,
    phase,
    session,
    actorId: effectiveIdentity?.anonymousId,
    taskId: currentTaskId,
  })

  // Cross-lesson carry (carryCodeFromLesson / carryBlocksFromLesson, src/shared/roster/
  // crossLessonCarry.js) for the class's current task. A live task whose student has no save of
  // their own holds (LessonTaskContent shows CarryHoldNotice) until the tutor's client writes
  // their carry status, then loads from the carried work ('found') or its starter. Solo,
  // presentation and Builder preview never hold.
  function hasOwnTaskWork(taskId) {
    const anonymousId = effectiveIdentity?.anonymousId
    // An activity carry slot: the activity's own saved state for the task (its aux file).
    const activityTask = findTaskById(lesson?.tasks, taskId)
    if (isHostedActivityTask(activityTask)) {
      const file = getTaskActivity(activityTask)?.storage?.filename
      return !!anonymousId && !!file && persistence.readSavedFile(anonymousId, taskId, file) != null
    }
    const definition = workSlotDefinition(lesson?.type)
    if (!anonymousId || !definition) return false
    if (definition.storage.layout === 'perFile') {
      const task = findTaskById(lesson.tasks, taskId)
      const files = getStarterStage(task)?.stage?.files ?? task?.starterFiles ?? []
      return files.some((file) => persistence.readSavedFile(anonymousId, taskId, file.name) != null)
    }
    return persistence.readSavedCode(anonymousId, taskId) != null
  }
  const crossLessonCarry = useCrossLessonCarry({
    lessonId: sessionKey,
    lesson,
    taskId: currentTaskId,
    session,
    anonymousId: effectiveIdentity?.anonymousId ?? null,
    live: phase === 'lesson' && !teacherPresentation && !previewMode,
    hasOwnWork: hasOwnTaskWork,
  })
  const crossLessonCarryRef = useLatestRef(crossLessonCarry)
  // The cross-lesson carry of `taskId` when it is the task being loaded, else null.
  function crossLessonCarryFor(taskId) {
    const current = crossLessonCarryRef.current
    return current && String(current.taskId) === String(taskId) ? current : null
  }
  const crossLessonSeenRef = useRef({ taskId: null, state: null })
  useEffect(() => {
    const { state, carry, taskId } = crossLessonCarry
    const previous = crossLessonSeenRef.current
    crossLessonSeenRef.current = { taskId, state }
    // Starter fallbacks go in carryFallbackLog (recordCarryFallback: live students only).
    const reason = crossLessonFallbackReason(state)
    if (reason) recordCarryFallback(crossLessonFallbackRecord(taskId, carry, reason))
    // The hold ended: load the task again, now from the carried work or the starter. Nothing
    // was editable while held, so nothing of the student's is replaced.
    if (previous.taskId !== taskId || previous.state !== 'hold' || state === 'hold') return
    // Work pushed during the hold must not load over the child's carried work. With nothing
    // carried it stays for the workspace (Scratch) to load over the starter.
    const carried = state === 'found'
    if (carried) {
      heldCompleteTaskRef.current = null
      setPushedWork(null)
      setPushedStageIndex(null)
    }
    if (
      (phase === 'lesson' || phase === 'solo') &&
      effectiveIdentity &&
      lesson &&
      !inPersonalSandboxRef.current
    ) {
      loadTaskContent(taskId)
      // The load forgets the stage of pushed work that is still waiting.
      if (!carried) setPushedStageIndex(pushedStageIndex)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crossLessonCarry.state, crossLessonCarry.taskId])

  // The HTML Inspector's Go Live state (useHtmlInspectorLive), read by the html wire's liveExtras.
  const inspectorRef = useRef(null)
  const {
    teacherLiveIframeSrc,
    htmlPreviewCollapsed,
    setHtmlPreviewCollapsed,
    canPublishTeacherLive,
    currentTeacherLivePayload,
    publishTeacherLive,
    publishOutputCollapsed,
  } = useTeacherLivePublish({
    workRef,
    teacherPresentation,
    identityRef,
    sessionRef,
    lessonRef,
    currentTaskIdRef,
    inPersonalSandboxRef,
    codeRef,
    turtleResultRef,
    stageResultRef,
    inspectorRef,
    variablesPanelRef: variablesPanel.syncedRef,
    filesRef,
    activeFileRef,
    outputRef,
    runStatusRef,
    // Generic work slot: read at payload time (refs), and its stored work (the code string for
    // code modules, so an Arcade design edit adds no publish) as the publish trigger.
    readWorkValue: workValueFor,
    editorSelectionRef,
    editorActivityRef,
    lesson,
    session,
    identity,
    currentTaskId,
    code,
    files,
    activeFile,
    output,
    runStatus,
    checkPassed,
    checkAttempted,
    checkSuggestion,
    workValue: renderedStoredWork,
    variablesPanelState: variablesPanel.syncedState,
    iframeStorageAssets: htmlIframeStorageAssets,
    extraPayloadRef: activityLivePayloadRef,
    updateTeacherLive,
    setTeacherLiveReference,
  })
  const htmlInspector = useHtmlInspectorLive({
    lessonId: sessionKey,
    session,
    phase,
    teacherPresentation,
    previewMode,
    effectiveIdentity,
    currentTaskId,
    inPersonalSandboxRef,
    inspectorRef,
    canPublishTeacherLive,
  })

  // Scratch slow-mo use for the session report: recordSlowMoUse (useSlowMoLog).
  const slowMoLog = useSlowMoLog({
    lessonId: sessionKey,
    phase,
    teacherPresentation,
    previewMode,
    effectiveIdentity,
    currentTaskId,
    inPersonalSandboxRef,
  })

  // Turtle course runs for the session report: recordCourseRun (useCourseLog), from each Run.
  const courseLog = useCourseLog({
    lessonId: sessionKey,
    phase,
    teacherPresentation,
    previewMode,
    effectiveIdentity,
    currentTaskId,
    inPersonalSandboxRef,
  })

  // Live number / colour scrubbing in the code editor (a task's `scrub`, src/shared/scrub/):
  // preview re-runs while a value moves (useScrubPreview) and the report count (useScrubLog).
  const scrubLog = useScrubLog({
    lessonId: sessionKey,
    phase,
    teacherPresentation,
    previewMode,
    effectiveIdentity,
    currentTaskId,
    inPersonalSandboxRef,
  })
  const scrubPreview = useScrubPreview({
    moduleType: lesson?.type,
    task: findTaskById(lesson?.tasks, currentTaskId),
    running: running || runningTests,
    readWork: () => storedWork(lesson?.type).work,
    previewOptions: () => ({
      assets: lesson?.assets ?? [],
      assetsPath: resolveAssetsPath(lesson?.assetsPath),
      storageAssets: htmlIframeStorageAssets,
    }),
    setOutput,
    setTurtleResult,
    setStageResult,
    setIframeSrc,
    // Checks on release (scrub.checkOnRelease): a Run with `source: 'scrub'`, never past
    // predict mode's Run lock.
    runChecks: (options) => handleRunRef.current?.(options),
    isRunLocked: () => !!predictRunLock,
    // A preview redraw mirrored to a tutor who is watching this student (never otherwise: no
    // per-edit writes unless activeStudentView matches).
    publishPreview: ({ output, turtle, stage }) => {
      const id = effectiveIdentity?.anonymousId
      if (!id || teacherPresentation || activeStudentViewRef.current !== id) return
      if (typeof output === 'string') writeStudentOutput(id, output)
      if (turtle !== undefined) writeStudentTurtleResult(id, turtle)
      if (stage !== undefined) writeStudentStageResult?.(id, stage)
    },
    // Every finished preview is judged, and a typed redraw may tick the task (request 131):
    // commitLivePass. Synchronous: it runs nothing.
    onPreviewResult: (preview) => commitLivePass(preview),
    // Run on open (runOnOpen): a preview once the runtime is ready; never in free play.
    // (A runtime already warm from an earlier task never reports 'ready': it stays 'idle'.)
    runtimeReady:
      pyodideStatus === 'ready' ||
      (pyodideStatus === 'idle' && !!getLessonModule(lesson?.type)?.runtime?.isReady?.()),
    freePlay: phase === 'sandbox' || inPersonalSandbox,
  })

  // Request 131: a task un-solved (Reset, the tutor's Mark Fail, any other way) drops a typed
  // redraw still waiting, queued or running (it never paints over the un-solved state) and forgets
  // the last preview and its verdict, so identical passing code typed again redraws (the transition
  // rule starts again). A redraw of the work restoreWork just put in (Reset's starter) is kept.
  useEffect(() => {
    if (!checkPassed) {
      scrubPreview.cancelTypedEdit({ keepCode: restoredCodeRef.current })
      lastRedrawRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkPassed])
  // Any tutor override (Mark Pass or Mark Fail, even on a task that was not solved) drops a typed
  // redraw still waiting or running and the last redraw's verdict: nothing typed before it ticks.
  useEffect(() => {
    if (!myStudentData?.checkOverridePushedAt) return
    scrubPreview.cancelTypedEdit({ keepCode: restoredCodeRef.current })
    lastRedrawRef.current = null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStudentData?.checkOverridePushedAt])
  // A new task opening starts with no redraw judged.
  useEffect(() => {
    lastRedrawRef.current = null
  }, [currentTaskId, lesson?.type])
  cancelTypedEditRef.current = scrubPreview.cancelTypedEdit

  // A scrub that ended as an edit (the code editor's onScrubCommit): counted for the session
  // report (useScrubLog) and, with scrub.checkOnRelease, checked once as a Run (useScrubPreview).
  function handleScrubCommit(info) {
    scrubLog.recordScrub(info)
    scrubPreview.scrubCommitted()
    scrubAfterPass.dismissCue()
  }

  // scrub.afterPass: the scrub boxes and #@lock-values values stay shut until the task's first
  // pass (its checks or the tutor's pass), then open for good on this device.
  const scrubAfterPass = useScrubAfterPass({
    task: findTaskById(lesson?.tasks, currentTaskId),
    taskId: currentTaskId,
    checkPassed,
    actorId: effectiveIdentity?.anonymousId ?? null,
    persistence,
    inPersonalSandbox,
  })

  // Hosted activity tasks (taskType 'activity' and legacy quizzes): state, persistence, live
  // sync, grading, reset and teacher edits. See useActivityState.js for the write rules.
  const activity = useActivityState({
    lesson,
    currentTaskId,
    viewingTaskId,
    phase,
    teacherPresentation,
    identity,
    effectiveIdentity,
    session,
    myStudentData,
    persistence,
    writeStudentAnswer,
    writeStudentDraft,
    writeStudentRun,
    logAttempt,
    clearTeacherAnswerEdit,
    applyCheckFeedback,
    resetCheckFeedback,
    setRunStatus,
    canPublishTeacherLive,
    publishTeacherLive,
    teacherAssistedTaskIdsRef,
    onTeacherAnswerApplied: setTeacherAnswerNoticeAt,
    livePayloadRef: activityLivePayloadRef,
    crossLessonCarry,
  })

  const isAlreadySolved = () =>
    checkPassedRef.current && !inPersonalSandboxRef.current && phaseRef.current !== 'sandbox'
  // Ryan, 23 Dec: none in a tutor sandbox, so nothing there is checked against the task.
  const checkedTask = () =>
    phaseRef.current === 'sandbox' ? null : findTaskById(lesson?.tasks, currentTaskId)

  function clearIdleFeedbackTimer() {
    if (idleFeedbackTimerRef.current !== null) {
      clearTimeout(idleFeedbackTimerRef.current)
      idleFeedbackTimerRef.current = null
    }
  }

  function scheduleIdleFeedback(contextBuilder, options = {}) {
    clearIdleFeedbackTimer()
    if (isAlreadySolved() || inPersonalSandboxRef.current) return
    idleFeedbackTimerRef.current = setTimeout(() => {
      idleFeedbackTimerRef.current = null
      const currentLesson = lessonRef.current
      const taskId = currentTaskIdRef.current
      const task = findTaskById(currentLesson?.tasks, taskId)
      if (!task?.feedbackChecks && !task?.incorrectChecks) return
      const feedbackChecks = normalizeFeedbackChecks(task).filter((check) =>
        options.feedbackFilter ? options.feedbackFilter(check, task) : true
      )
      if (feedbackChecks.length === 0) return
      const feedbackTask = { ...task, feedbackChecks, incorrectChecks: null }
      const context = contextBuilder()
      const completionPassed = task?.check ? evaluateCheck(task.check, null, context) : false
      const evaluation = evaluateCheckWithFeedback(feedbackTask, '', context, {
        completionPassed,
        feedbackTiming: FEEDBACK_TIMING.ON_IDLE,
      })
      const matchedIdleFeedback = evaluation.feedbackResults.find((result) => result.passed)
      if (matchedIdleFeedback && !isAlreadySolved()) {
        applyCheckFeedback(evaluation.passed, evaluation.suggestion, { skipLog: true })
        updateTargetedStageOffer(task, evaluation, evaluation.passed)
      }
    }, IDLE_FEEDBACK_DELAY_MS)
  }

  useEffect(
    () => () => {
      if (idleFeedbackTimerRef.current !== null) {
        clearTimeout(idleFeedbackTimerRef.current)
        idleFeedbackTimerRef.current = null
      }
    },
    [lesson?.type, currentTaskId]
  )

  useEffect(
    () => () => {
      if (arcadeDesignWriteTimerRef.current !== null)
        clearTimeout(arcadeDesignWriteTimerRef.current)
    },
    []
  )

  // ─── localStorage snapshot helpers ────────────────────────────────────────

  function saveCurrentWorkSnapshot() {
    const id = effectiveIdentity
    const currentLesson = lessonRef.current
    const taskId = currentTaskIdRef.current
    if (!id || !currentLesson || inPersonalSandboxRef.current || isBorrowed(taskId)) return
    // A held task shows no workspace: saving its hidden starter would become "their own work".
    if (crossLessonCarryFor(taskId)?.state === 'hold') return

    const task = flattenTasks(currentLesson.tasks).find((t) => t.id === taskId)
    if (task?.taskType === 'information') return
    // Activities (quizzes included) save every change themselves (useActivityState).
    if (isHostedActivityTask(task)) return

    const definition = workSlotDefinition(currentLesson.type)
    // A workspace-owned module (Scratch) saves every change as it reports it — no snapshot.
    if (!definition || definition.workSlot.workspaceOwned) return
    // The storage adapter picks the record fields: python/turtle keep the run, Arcade adds its
    // design, electronics/filesystem/desktop save the work alone, html one record per file.
    // Nothing loaded (a child removed from the waiting room): the module's blank starter
    // would overwrite what they saved before.
    if (workRef.current.moduleType !== currentLesson.type) return
    const { work: stored, meta } = storedWork(currentLesson.type)
    persistence.saveWork(currentLesson.type, id.anonymousId, taskId, stored, {
      output: outputRef.current,
      runStatus: runStatusRef.current,
      ...meta,
    })
  }

  function savePersonalSandboxSnapshot() {
    const id = identityRef.current
    const currentLesson = lessonRef.current
    if (!id || teacherPresentation || !currentLesson) return
    const slotDefinition = workSlotDefinition(currentLesson.type)
    // A workspace-owned module (Scratch) saves incrementally as it reports each change.
    if (!slotDefinition || slotDefinition.workSlot.workspaceOwned) return
    // Written directly (not persistence.saveSandboxWork, which also skips builder preview) to
    // keep this snapshot's existing preview behaviour. Arcade's sandbox record keeps its design;
    // html writes one record per file.
    const { storage } = slotDefinition
    const { work: stored, meta } = storedWork(currentLesson.type)
    const moduleId = currentLesson.lessonModule?.id ?? null
    if (storage.layout === 'perFile') {
      for (const file of stored) {
        persistence.sandbox.savePersonalSandboxFileRecord(
          lessonId,
          file.name,
          id.anonymousId,
          storage.toSandboxRecord(file.content, meta),
          moduleId
        )
      }
    } else {
      persistence.sandbox.savePersonalSandboxCode(
        lessonId,
        id.anonymousId,
        storage.toSandboxRecord(stored, meta),
        moduleId
      )
    }
  }

  function recordCarryFallback(fallback) {
    const id = identityRef.current
    if (
      !fallback ||
      teacherPresentation ||
      previewMode ||
      phaseRef.current !== 'lesson' ||
      !id?.anonymousId
    )
      return
    if (sessionRef.current?.carryFallbackLog?.[id.anonymousId]?.[fallback.taskId]) return
    recordStudentCarryFallback?.(id.anonymousId, fallback.taskId, fallback)
  }

  // After a tutor sandbox: drop its run, put the task's work and check state back (unless moved on
  // or reset) and send that work to a watching tutor, who could otherwise commit the sandbox's.
  function restoreAfterTutorSandbox({ kept, reset, taskId, override, check, ...tutor }) {
    if ((running || runningTests) && tutor.before) handleStop() // one waiting at input()
    clearRun()
    const same = taskId === currentTaskId && reset === myStudentData?.remoteResetPushedAt
    const id = identity?.anonymousId
    undoSandboxRun(tutor.before, myStudentData, same, id, runWriters())
    if (same) {
      if (override === myStudentData?.checkOverridePushedAt) restoreCheck(check)
      const mine = kept?.moduleType === lesson.type
      if (mine && !workSlotDefinition(kept.moduleType).workSlot.workspaceOwned)
        restoreWork(kept.moduleType, kept.value)
    }
    mirrorToWatcher('')
  }

  // Whether this screen's Run is written to the child's run record.
  function writesRunRecord(isWatched) {
    if (teacherPresentation) return false
    const current = phaseRef.current
    return (
      current === 'lesson' || current === 'sandbox' || inPersonalSandboxRef.current || isWatched
    )
  }

  // The child's run record as the tutor sandbox's first Run found it (a lesson Run may have
  // finished since the sandbox opened).
  function noteSandboxRun() {
    const tutor = tutorSlotRef.current
    if (tutor) tutor.before ??= sessionRef.current?.students?.[identity?.anonymousId] ?? {}
  }

  // ─── Task content loading ──────────────────────────────────────────────────

  function loadTaskContent(taskId) {
    const activeIdentity = effectiveIdentity
    if (!lesson || !activeIdentity) return
    const task = flattenTasks(lesson.tasks).find((t) => t.id === taskId)
    if (!task) return
    // Only moving to another task counts as leaving one (a repeat load of this one does not).
    const trail = codeTrailFor(task, activeIdentity.anonymousId)
    if (trail?.at != null && String(trail.at) !== String(taskId)) trail.left.add(String(trail.at))
    if (trail) trail.at = taskId
    if (task.taskType === 'information' || isHostedActivityTask(task)) {
      // No code for an information or activity task (the old `setCode('')` / `setFiles([])`); a
      // state module's work (scratch, filesystem, desktop) is left as it was.
      if (isCodeWork(workSlotDefinition(workRef.current.moduleType))) clearWork()
      resetCheckFeedback()
      return
    }
    if (workSlotDefinition(lesson.type)) loadWorkSlotTask(task, taskId, activeIdentity)
  }

  // Ryan, 9 Dec: in a live lesson a code task left this run (or edited) opens the newest code, the
  // save of the task of its module last edited (`last`), then its own save; a task not reached yet
  // opens as before. Code from another task is `borrowed` until edited: leaving it saves,
  // auto-checks and moves nothing. In memory per lesson and student; not Code Arrange.
  const codeTrailRef = useRef({ key: null })
  function codeTrailFor(task, anonymousId) {
    if (phase !== 'lesson' || teacherPresentation || isModuleHostedActivityTask(task)) return null
    const key = `${lessonId}|${anonymousId}`
    if (codeTrailRef.current.key !== key) codeTrailRef.current = { key, left: new Set(), last: {} }
    return codeTrailRef.current
  }
  const isBorrowed = (taskId) => codeTrailRef.current.borrowed === String(taskId)
  // A module's last-edited task this live lesson (lesson end carry; in memory, lost on reload).
  const newestCodeTaskId = useRef((type) => codeTrailRef.current.last?.[type] ?? null).current
  // The child's own typing in this class (src/app/ownTyping.js): a reload gives it back. Solo too,
  // for the next class's "Bring back my last code".
  const ownLesson = !!lesson && !lesson.isPlayground && !teacherPresentation && !previewMode
  const myTyping = () => {
    const actorId = effectiveIdentity?.anonymousId
    const { createdAt, students } = sessionRef.current ?? {}
    const session = ownLesson && phaseRef.current === 'solo' ? SOLO : createdAt
    const reset = students?.[actorId]?.remoteResetPushedAt ?? null
    const edit = students?.[actorId]?.teacherEditAppliedAt ?? 0
    return { lessonId, actorId, session, reset, edit }
  }
  // For code replaced by anything else.
  const forgetMark = () => forgetTyped(myTyping(), currentTaskIdRef.current)
  const lastCode = useLastClassCode({
    where: ownLesson && ['lesson', 'sandbox', 'solo'].includes(phase) ? myTyping() : null,
    lesson,
    taskId: currentTaskId,
    offered: phase === 'lesson' && !inPersonalSandbox && work.taskId === currentTaskId,
    current: () => {
      const { work: shown, meta } = storedWork(lesson.type)
      return { code: shown, ...meta }
    },
    saved: () => persistence.readSavedCode(effectiveIdentity.anonymousId, currentTaskId),
    put: putKeptWork,
  })
  // Puts kept code on the task as the child's own edit (`typed` false: as it was, not theirs):
  // saved, live to the tutor, and the run and its pass gone as after Reset. No check runs.
  function putKeptWork({ code: work, arcadeDesign }, typed) {
    const definition = workSlotDefinition(lesson.type)
    const { workSlot } = definition
    const meta = { arcadeDesign }
    const value = restoreWork(lesson.type, workSlot.fromStored({ work, meta }, workSlot.empty()))
    noteCodeEdit(lesson.type)
    if (!typed) forgetMark()
    persistRestoredWork(lesson.type, value)
    publishUnrun(definition, work, workSlot.stored(value).meta)
    clearRun()
    resetCheckFeedback()
    mirrorToWatcher('')
  }
  // The child's own edit in a live lesson: this task's save now holds the newest code. Typing on
  // code is marked in solo too.
  function noteCodeEdit(moduleType) {
    const trail = codeTrailRef.current
    const taskId = currentTaskIdRef.current
    const live = phaseRef.current === 'lesson'
    if ((live ? !trail.last : phaseRef.current !== 'solo') || inPersonalSandboxRef.current) return
    if (isModuleHostedActivityTask(findTaskById(lessonRef.current?.tasks, taskId))) return
    if (live) {
      trail.last[moduleType] = taskId
      trail.borrowed = null
    }
    noteTyped(myTyping(), taskId)
  }

  // Loads a work-slot module's work for a task, per its workSlot.kind:
  // - workspaceOwned (scratch): the workspace loads its own save, carry or starter once the
  //   previous task's workspace has flushed its save; the slot starts empty (until the workspace
  //   reports), with no pushed stage, and check feedback is reset.
  // - 'code' (python, turtle, arcade, html): on a live revisit the newest code, else its own save
  //   (codeTrailFor); else the own save only in solo, else carryCodeFrom, else the starter
  //   (selectPythonTaskCode, or per file selectHtmlTaskFiles). Extras (Arcade's design): a
  //   revisit's as saved, else the own record's merged with the carry source's (selectTaskMeta);
  //   html opens its entry file. Check feedback is left alone.
  // - 'state' (electronics, filesystem, desktop): the own save, else the carry source when the
  //   task carries (carryThroughField), else the starter; the interaction keeps the previous
  //   directory only when carrying; check feedback is reset.
  function loadWorkSlotTask(task, taskId, activeIdentity) {
    const moduleType = lesson.type
    const definition = workSlotDefinition(moduleType)
    const { workSlot } = definition
    const readStored = (sourceTaskId, filename) =>
      persistence.readWork(moduleType, activeIdentity.anonymousId, sourceTaskId, { filename })
    if (workSlot.workspaceOwned) {
      setWork(moduleType, workSlot.empty(task))
      setPushedStageIndex(null)
      resetCheckFeedback()
      return
    }
    if (workSlot.kind === 'code') {
      const perFile = definition.storage.layout === 'perFile'
      const trail = codeTrailFor(task, activeIdentity.anonymousId)
      const from = trail?.last[moduleType] ?? null
      const seen = !!trail && (trail.left.has(String(taskId)) || String(from) === String(taskId))
      const revisitFrom = seen ? [from ?? taskId, taskId] : []
      const borrowed = seen && from != null && String(from) !== String(taskId)
      codeTrailRef.current.borrowed = borrowed ? String(taskId) : null
      // A reset made while away, since the class's task started, took it (not a reveal). One made
      // earlier may have been of another task: keep the work.
      if (
        phase === 'lesson' &&
        myStudentData &&
        String(session?.currentTaskId) === String(taskId)
      ) {
        const reveal = myStudentData.remoteResetAction?.startsWith('reveal_')
        const since = session.currentTaskStartedAt ?? Infinity
        const took = !reveal && myStudentData.remoteResetPushedAt >= since
        noteReset(myTyping(), took ? taskId : undefined)
      }
      const source = {
        tasks: lesson.tasks,
        task,
        taskId,
        phase,
        onCarryFallback: recordCarryFallback,
        crossLesson: crossLessonCarryFor(taskId),
        // Typed on in this class, or reloaded from "Python fell asleep" (R3): the own save.
        restoreOwn:
          phase === 'lesson' &&
          (isReloadResume(lesson.id ?? lessonId, taskId) || typedEdit(myTyping(), taskId) != null),
        revisitFrom,
      }
      const loaded = perFile
        ? selectHtmlTaskFiles({
            ...source,
            readSavedFile: (sourceTaskId, filename) =>
              readStored(sourceTaskId, filename)?.work ?? null,
          })
        : selectPythonTaskCode({
            ...source,
            readSavedCode: (sourceTaskId) =>
              persistence.readSavedCode(activeIdentity.anonymousId, sourceTaskId),
          })
      // A revisit's extras (Arcade's design) go with its code (selectTaskMeta's `revisit`).
      const revisitId = perFile ? null : revisitFrom.find((id) => readStored(id)?.work != null)
      const revisit = revisitId == null ? null : { ...readStored(revisitId), taskId: revisitId }
      const own = perFile ? null : readStored(taskId)
      const metaArgs = { tasks: lesson.tasks, task, taskId, workSlot, own, readStored }
      const meta = selectTaskMeta({ ...metaArgs, revisit })
      const restored = workSlot.fromStored({ work: loaded, meta }, workSlot.starter(task))
      mirrorDesignIfWatched(moduleType, restoreWork(moduleType, restored))
      return
    }
    const carryField = definition.carryThroughField
    const readSavedWork = (sourceTaskId) => readStored(sourceTaskId)?.work ?? null
    const carryId = task[carryField] ?? null
    const ownSaved = readSavedWork(taskId)
    const carried = resolveSavedCarrySource({
      tasks: lesson.tasks,
      taskId,
      carryFromId: carryId,
      carryField,
      readSavedState: readSavedWork,
      hasSavedState: (saved) => saved != null,
    })
    if (ownSaved == null) recordCarryFallback(carried.fallback)
    const starter = workSlot.starter(task)
    const initialWork =
      carryId != null ? (ownSaved ?? carried.saved ?? starter) : (ownSaved ?? starter)
    restoreWork(moduleType, initialWork)
    const defaultDir = task.startsInDir ? normaliseDirPath(task.startsInDir) : '/'
    setInteraction(moduleType, {
      currentDir: carryId ? (interactionFor(moduleType).currentDir ?? defaultDir) : defaultDir,
      openFile: null,
    })
    resetCheckFeedback()
  }

  // Exposed to StudentView for coordination (save before task change, navigation)
  function resetForTaskChange() {
    runEpochRef.current += 1
    // A python/electronics run left mid-flight (e.g. a loop or input() wait) must not
    // keep executing once the student has moved to a different task.
    if (running || runningTests) {
      getLessonModule(lesson?.type)?.runtime?.stop()
    }
    // A frame of the old run's output still waiting to paint would land on the new task.
    if (outputRafIdRef.current !== null) {
      cancelAnimationFrame(outputRafIdRef.current)
      outputRafIdRef.current = null
    }
    setRunning(false)
    setRunningTests(false)
    clearRun()
    setErrorLine(null)
    setHtmlErrorLocation(null)
    resetCheckFeedback()
    setTargetedStageOffer(null)
    setTargetedPreviewStageIndex(null)
    targetedStageOfferMatchCountsRef.current = {}
    // Clear any work pushed to a workspace-owned module (reset/stage/solution/teacher edit) so
    // it can't overwrite the next task's initial blocks after the workspace remounts.
    setPushedWork(null)
    heldCompleteTaskRef.current = null
  }

  function updateTargetedStageOffer(task, evaluation, passed) {
    if (passed || !evaluation?.stageOffer) {
      setTargetedStageOffer(null)
      if (passed) {
        setTargetedPreviewStageIndex(null)
        targetedStageOfferMatchCountsRef.current = {}
      }
      return
    }
    const stageIndex = Number(evaluation.stageOffer.stageIndex)
    if (!Number.isInteger(stageIndex) || !task?.codeStages?.[stageIndex]) {
      setTargetedStageOffer(null)
      return
    }
    // Do not interrupt a reference already on screen. A repeat of the same
    // targeted reference is the one exception: next time, offer its code as a
    // recovery copy rather than merely showing it again.
    if (targetedPreviewStageIndex != null) {
      if (targetedPreviewStageIndex !== stageIndex) {
        setTargetedStageOffer(null)
        return
      }
      setTargetedStageOffer({ ...evaluation.stageOffer, stageIndex, action: 'replace' })
      return
    }
    if (activeSupportStageIndex != null) {
      setTargetedStageOffer(null)
      return
    }
    const feedbackIndex = evaluation.feedbackResults?.indexOf(evaluation.matchedFeedback) ?? -1
    const matchKey = `${currentTaskId}:${feedbackIndex}`
    const matchCount = (targetedStageOfferMatchCountsRef.current[matchKey] ?? 0) + 1
    targetedStageOfferMatchCountsRef.current[matchKey] = matchCount
    if (matchCount < getStageOfferMatchThreshold(evaluation.stageOffer)) {
      setTargetedStageOffer(null)
      return
    }
    setTargetedStageOffer({ ...evaluation.stageOffer, stageIndex })
  }

  function exitPersonalSandbox() {
    if (!inPersonalSandboxRef.current) return
    savePersonalSandboxSnapshot()
    inPersonalSandboxRef.current = false
    setInPersonalSandbox(false)
    // Before anything saves "the current work": the sandbox's must never land on the task.
    workRef.current = taskWorkRef.current
    setWorkState(workRef.current)
    const id = identityRef.current
    if (id?.anonymousId) writeStudentPersonalSandbox(id.anonymousId, false)
  }

  // ─── Effects ──────────────────────────────────────────────────────────────

  // A preview module (html) starts each task with its preview collapsed.
  useEffect(() => {
    if (getModuleDefinition(lesson?.type)?.capabilities.run === 'preview') {
      setHtmlPreviewCollapsed(true)
    }
  }, [lesson?.type, currentTaskId])

  // Load task content when task or phase changes.
  // lesson is intentionally excluded: a lesson override push (lessonOverrideTasks) produces a new
  // lesson reference but should not reload the student's current work mid-task.
  useEffect(() => {
    if ((phase === 'lesson' || phase === 'solo') && effectiveIdentity && lesson) {
      const tutor = tutorSlotRef.current
      tutorSlotRef.current = null
      loadTaskContent(currentTaskId)
      if (tutor) restoreAfterTutorSandbox(tutor)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentTaskId, effectiveIdentity?.anonymousId])

  // The teacher's "every task" reference (students.{id}.autoRevealStage) is re-applied as each
  // task loads, so the teacher needn't reopen it every turn. Session-only (the student's session
  // node). Runs after the load effect above, whose resetCheckFeedback would hide it.
  const autoRevealStage = myStudentData?.autoRevealStage ?? null
  const autoRevealAppliedRef = useRef(null)
  useEffect(() => {
    if (phase !== 'lesson' || teacherPresentation || !autoRevealStage || !effectiveIdentity) {
      autoRevealAppliedRef.current = null
      return
    }
    const key = `${currentTaskId}|${autoRevealStage}`
    if (autoRevealAppliedRef.current === key) return
    autoRevealAppliedRef.current = key
    const task = findTaskById(lesson?.tasks, currentTaskId)
    if (!task || task.taskType === 'information' || isHostedActivityTask(task)) return
    if (!getModuleDefinition(lesson?.type)?.capabilities.unifiedStages) return
    applyAutoReveal(task, autoRevealStage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentTaskId, autoRevealStage, teacherPresentation, effectiveIdentity?.anonymousId])

  // When phase leaves lesson/solo, exit personal sandbox silently
  useEffect(() => {
    if (phase !== 'lesson' && phase !== 'solo') exitPersonalSandbox()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useStudentPresenceReporting({
    phase,
    identity,
    session,
    connected,
    teacherPresentation,
    registerPresence,
    writeStudentPresence,
    removeStudent,
  })

  useSandboxCodePush({
    phase,
    lesson,
    session,
    // The pushed work (decoded by the module's wire) replaces the slot's work; Arcade keeps its
    // current design. A workspace-owned module's push (Scratch) is held for the workspace, which
    // owns its blocks. Pushed files replace the files and open the first one.
    onPushedWork: (pushed) => {
      if (!getModuleDefinition(lesson.type).workSlot.workspaceOwned)
        restoreWork(lesson.type, withCode(lesson.type, pushed))
      else if (!scratchStore.pushApplied()) setSandboxPushedWork(pushed)
    },
    onPushedFiles: (pushed) => {
      const current = workValueFor(lesson.type)
      restoreWork(lesson.type, {
        ...current,
        files: pushed,
        activeFile: pushed.length > 0 ? pushed[0].name : current.activeFile,
      })
    },
  })

  // When teacher starts live-viewing this student, publish the current in-memory editor state
  useEffect(() => {
    mirrorToWatcher()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.activeStudentView])

  function mirrorToWatcher(shownOutput = output) {
    if (teacherPresentation) return
    if (!identity?.anonymousId || session?.activeStudentView !== identity.anonymousId) return
    if (phase !== 'lesson' && phase !== 'sandbox') return
    if (!lesson || viewingTaskId !== null) return
    // Activity and quiz tasks flush their own state (useActivityState); there is no code to
    // mirror. In a session sandbox the student works in the lesson's workspace whatever task
    // the session is parked on, so its code is still flushed there.
    if (phase !== 'sandbox' && isHostedActivityTask(findTaskById(lesson.tasks, currentTaskId)))
      return

    const slotDefinition = workSlotDefinition(lesson.type)
    if (slotDefinition?.workSlot.workspaceOwned) {
      // The workspace holds the work (the slot only has what it last reported, if anything), so
      // mirror the task's saved record.
      const saved =
        scratchStore.readSandbox() ??
        persistence.readWork(lesson.type, identity.anonymousId, currentTaskId)?.work
      if (saved) writeStudentCode(identity.anonymousId, slotDefinition.wire.toCode(saved))
    } else if (isFilesWork(slotDefinition)) {
      writeStudentFiles(
        identity.anonymousId,
        slotDefinition.wire.toFilesMap(storedWork(lesson.type).work)
      )
    } else if (slotDefinition) {
      writeStudentCode(
        identity.anonymousId,
        slotDefinition.wire.toCode(storedWork(lesson.type).work)
      )
      mirrorDesignIfWatched(lesson.type, workValueFor(lesson.type))
      // Modules checked on Run also mirror the run: its output and any pending input() prompt.
      // Modules checked on every change (filesystem, desktop) have no run to mirror.
      if (slotDefinition.checking.trigger !== 'change') {
        writeStudentOutput(identity.anonymousId, shownOutput)
        writeStudentInputState(identity.anonymousId, {
          prompt: inputPromptRef.current,
          value: inputPromptRef.current !== null ? inputValueRef.current : '',
        })
      }
    }
    // code_arrange is hosted by python/html (hostModules), not its own lesson.type, so it needs
    // its own branch: without it a teacher opening the modal mid-arrangement sees a blank board
    // (no currentCodeArrangeSlots written yet) that jumps to the student's board on their next
    // tile, instead of showing their in-progress board at once.
    if (isModuleHostedActivityTask(findTaskById(lesson.tasks, currentTaskId))) {
      writeStudentCodeArrangeSlots?.(identity.anonymousId, codeArrangeSlotStateRef.current)
    }
    writeStudentInteraction(identity.anonymousId, {
      selection: editorSelectionRef.current,
      activeFile: isFilesWork(slotDefinition) ? workValueFor(lesson.type).activeFile : undefined,
    })
  }

  // React to teacher remotely resetting or completing this student's code. Which content
  // the action maps to is resolveRemoteResetTarget's job; this only applies the result.
  useEffect(() => {
    // Seen here, so no later load takes it for a missed one.
    if (phase === 'lesson' || phase === 'sandbox') noteReset(myTyping())
    if (!myStudentData?.remoteResetPushedAt || (phase !== 'lesson' && phase !== 'solo')) return
    const action = myStudentData.remoteResetAction
    const task = findTaskById(lesson?.tasks, currentTaskId)
    if (!task || !action) return
    // Activity resets are applied by useActivityState.
    if (isHostedActivityTask(task)) return

    // "Reveal live code to all": a one-off reveal of the teacher's live code for
    // this task only (see teacherLiveReferenceActive).
    if (action === 'reveal_live') {
      handleRevealTeacherLiveReference()
      return
    }

    const revealMatch = action.match(/^reveal_stage_(\d+)$/)
    if (revealMatch) {
      const stageIndex = parseInt(revealMatch[1], 10)
      const stage = task.codeStages?.[stageIndex]
      if (getStageRole(stage) === 'support') handleRevealSupportStage(stageIndex, 'teacher')
      else if (getStageRole(stage) === 'complete') {
        // 'teacher': the tutor opened it (the calm screen labels it and never folds it away).
        setCompletePreviewShown('teacher')
        badgeSignals.reportCompleteShown(currentTaskId, 'preview')
      }
      return
    }

    const target = resolveRemoteResetTarget(task, action, lesson.type, {
      fs: DEFAULT_FS,
      circuit: DEFAULT_CIRCUIT,
      desktop: makeDefaultDesktop(task.availableApps),
    })
    if (!target) return
    // A reset to the complete code (the Complete tab, or a stage whose role is complete) puts
    // the answer in front of the student: a pass after it is not a real pass.
    const resetStage = action.match(/^stage_(\d+)$/)
    const showsComplete =
      action === 'complete' ||
      (resetStage && getStageRole(task.codeStages?.[parseInt(resetStage[1], 10)]) === 'complete')
    const slotDefinition = workSlotDefinition(lesson.type)
    // Sent during a carry hold it is not on screen yet, and may never be (Arcade saves it).
    const held =
      crossLessonCarryFor(currentTaskId)?.state === 'hold' &&
      !slotDefinition?.workSlot.remoteResetPersists
    if (showsComplete && !held) badgeSignals.reportCompleteShown(currentTaskId, 'teacherReset')
    if (slotDefinition) {
      // A workspace-owned module (Scratch) also learns which stage is now active (null for the
      // starter or complete).
      const restored = restoreWork(
        lesson.type,
        slotDefinition.workSlot.fromResetTarget(target, task, action),
        { stageIndex: target.stageIndex }
      )
      if (showsComplete && held) heldCompleteTaskRef.current = currentTaskId
      // Only a module whose extras have no other save on reset (Arcade's design) persists the
      // reset (mirrored too, while watched); everyone else's record is left until the
      // next edit or snapshot.
      if (slotDefinition.workSlot.remoteResetPersists) {
        persistRestoredWork(lesson.type, restored)
      }
      clearRunFor(lesson.type)
      forgetMark()
      // A workspace-owned module's feedback stays until its workspace reports its next check.
      if (!slotDefinition.workSlot.workspaceOwned) resetCheckFeedback()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStudentData?.remoteResetPushedAt])

  // A teacher reset of a code_arrange task also resets its tiles (empty, or the solution), or the
  // board would keep them over an empty code slot and Run an empty program. As in useActivityState,
  // a reset already on the student record when this tab first sees it is never re-applied.
  const seenCodeArrangeResetAtRef = useRef(undefined)
  const remoteResetPushedAt = myStudentData?.remoteResetPushedAt ?? null
  useEffect(() => {
    if (!myStudentData) return
    if (seenCodeArrangeResetAtRef.current === undefined) {
      seenCodeArrangeResetAtRef.current = remoteResetPushedAt
      return
    }
    if (!remoteResetPushedAt || remoteResetPushedAt === seenCodeArrangeResetAtRef.current) return
    if (phase !== 'lesson' && phase !== 'solo') return
    seenCodeArrangeResetAtRef.current = remoteResetPushedAt
    const task = findTaskById(lesson?.tasks, currentTaskId)
    const activity = getModuleHostedActivity(task)
    if (!activity) return
    const action = myStudentData.remoteResetAction
    if (action !== 'starter' && action !== 'complete') return
    const slots =
      action === 'complete' ? solutionOrInitialState(activity, task) : activity.initialState(task)
    setCodeArrangeReset({ slots, taskId: currentTaskId, at: remoteResetPushedAt })
    clearRunFor(lesson.type)
    resetCheckFeedback()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteResetPushedAt, !!myStudentData])

  // Apply a teacher's edit to this student's Code Arrange tiles (StudentModal "Edit answers").
  // Quiz and activity answer edits are applied by useActivityState, so marking, the Firebase
  // mirror and the attempt log behave exactly as if the student had answered — the only
  // difference is the teacherAssisted flag on the logged attempt.
  useEffect(() => {
    const edit = myStudentData?.teacherAnswerEdit
    if (!edit?.at || teacherPresentation || !lesson) return
    // Wait until the student is actually in the lesson on a loaded task —
    // applying earlier would skip the Firebase/attempt-log writes and then
    // never retry, since the edit is marked applied below.
    if (phase !== 'lesson' || currentTaskId == null) return
    if (appliedTeacherAnswerEditAtRef.current === edit.at) return
    appliedTeacherAnswerEditAtRef.current = edit.at
    if (edit.taskId != null && String(edit.taskId) !== String(currentTaskIdRef.current)) return
    if (viewingTaskId !== null) return
    const task = findTaskById(lesson.tasks, currentTaskId)
    if (isModuleHostedActivityTask(task) && (edit.codeArrangeSlots || edit.answer == null)) {
      teacherAssistedTaskIdsRef.current.add(currentTaskId)
      setTeacherCodeArrangeEdit({
        slots: edit.codeArrangeSlots ?? {},
        taskId: currentTaskId,
        at: edit.at,
      })
      setTeacherAnswerNoticeAt(edit.at)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStudentData?.teacherAnswerEdit?.at, lesson, phase, currentTaskId])

  // A pending code_arrange teacher edit belongs to one task: drop it once the student is on
  // another, so a later visit's board never re-applies it.
  useEffect(() => {
    setTeacherCodeArrangeEdit((current) =>
      current && String(current.taskId) !== String(currentTaskId) ? null : current
    )
  }, [currentTaskId])

  // Teacher pressed Run (StudentModal): cleared in Firebase once handed over, so it runs once.
  useEffect(() => {
    const pushedAt = myStudentData?.remoteRunPushedAt
    if (!pushedAt || teacherPresentation || !lesson || !identity?.anonymousId) return
    if (phase !== 'lesson' && phase !== 'sandbox') return
    if (viewingTaskId !== null || currentTaskId == null) return
    const requestedTaskId = myStudentData?.remoteRunTaskId
    clearRemoteRun?.(identity.anonymousId)
    if (requestedTaskId != null && String(requestedTaskId) !== String(currentTaskId)) return
    setRemoteRunToken(pushedAt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStudentData?.remoteRunPushedAt, lesson, phase, currentTaskId, viewingTaskId])

  function supersedeTeacherAnswerEdit() {
    if (!identity?.anonymousId || !myStudentData?.teacherAnswerEdit) return
    clearTeacherAnswerEdit?.(identity.anonymousId)
  }

  // A tutor's edit is saved to the task on screen: not before that is the class's task (a
  // reloaded page is on the lesson's first task for a moment, before and as the lesson opens).
  const onClassTask =
    phase === 'solo' ||
    phase === 'sandbox' ||
    (phase === 'lesson' &&
      String(session?.currentTaskId ?? currentTaskId) === String(currentTaskId))
  const scratchEditReady =
    !!workSlotDefinition(lesson?.type)?.workSlot.workspaceOwned &&
    !!effectiveIdentity?.anonymousId &&
    onClassTask

  // The session keeps which tasks a tutor edited, so a reloaded tab still logs them as assisted.
  useEffect(() => {
    const edited = myStudentData?.teacherEditedTasks
    if (!edited) return
    for (const { id } of flattenTasks(lesson?.tasks ?? [])) {
      if (edited[signalKey(id)]) teacherAssistedTaskIdsRef.current.add(id)
    }
  }, [myStudentData?.teacherEditedTasks, lesson])

  // Apply teacher-committed work when teacher finishes a live edit. The code and files branches
  // run once per edit (this effect also re-runs as the Scratch screen becomes ready, and must not
  // apply a Scratch edit's blocks to a later task of another module). Known limit: a late edit
  // lands on whatever task/screen this device is on (no target; one would change the data model).
  const seenEditAtRef = useRef(null)
  const sandboxEditAtRef = useRef(null)
  useEffect(() => {
    const editAt = myStudentData?.teacherEditAppliedAt
    if (!editAt) return
    const newCode = myStudentData?.teacherEditApplyCode
    const newFiles = myStudentData?.teacherEditApplyFiles
    const newArcadeDesign = myStudentData?.teacherEditApplyArcadeDesign
    // Modules without workSlot.teacherEdit (filesystem, desktop) never apply teacher edits.
    const slotDefinition = workSlotDefinition(lesson?.type)
    if (!slotDefinition?.workSlot.teacherEdit) return
    // An edit made during this task (not one left from an earlier task): its pass is assisted.
    // One made in the personal sandbox changed the sandbox, not the task.
    if (inPersonalSandboxRef.current) sandboxEditAtRef.current = editAt
    if (
      phase === 'lesson' &&
      onClassTask &&
      sandboxEditAtRef.current !== editAt &&
      editAt >= (session?.currentTaskStartedAt ?? 0)
    ) {
      teacherAssistedTaskIdsRef.current.add(currentTaskId)
    }
    const actorId = effectiveIdentity?.anonymousId
    const fresh = seenEditAtRef.current !== editAt
    // Code and files: one seen in a tutor sandbox never goes over task work, reload or not.
    if (!slotDefinition.workSlot.workspaceOwned) {
      if (phase === 'sandbox') scratchStore.markEditApplied(editAt)
      else if (scratchStore.editApplied(editAt)) return
    }
    if (slotDefinition.workSlot.workspaceOwned && newCode !== undefined) {
      seenEditAtRef.current = editAt
    }
    if (isFilesWork(slotDefinition)) {
      if (!fresh || !onClassTask) return
      seenEditAtRef.current = editAt
      // A files module (html) takes the teacher's files, keeping the active file while it
      // still exists; a teacher code edit means nothing to it.
      if (!newFiles || typedEdit(myTyping(), currentTaskId) === editAt) return
      if (phase !== 'sandbox') forgetMark()
      const nextFiles = decodeSessionFiles(newFiles, decodeFileKey, slotDefinition.meta.language)
      const { activeFile: current } = workValueFor(lesson.type)
      restoreWork(lesson.type, {
        files: nextFiles,
        activeFile: nextFiles.some((file) => file.name === current)
          ? current
          : (nextFiles[0]?.name ?? ''),
      })
      clearRunOutput()
      resetCheckFeedback()
      if (actorId) persistence.saveWork(lesson.type, actorId, currentTaskId, nextFiles)
    } else if (newCode !== undefined && slotDefinition.workSlot.workspaceOwned) {
      // The teacher edited Scratch blocks: pushed to the workspace and saved, once per device
      // (the session keeps the edit, so a reload would put it back over newer work). A tutor
      // sandbox's workspace opens on its own record, never the task's.
      if (!scratchEditReady || scratchStore.editApplied(editAt)) return
      const newState = slotDefinition.wire.fromCode(newCode)
      if (phase !== 'sandbox') restoreWork(lesson.type, newState)
      // In the sandbox the blocks on screen would later overwrite the save: hand them over once.
      else if (newState) setSandboxPushedWork(newState)
      resetCheckFeedback()
      if (newState) {
        scratchStore.save(lesson.type, newState)
        scratchStore.markEditApplied(editAt)
      }
    } else if (newCode !== undefined) {
      // The teacher edited code: a code module takes it (Arcade also the design the teacher
      // sent, else keeps its own).
      if (!fresh || !onClassTask) return
      seenEditAtRef.current = editAt
      // Typed on since seeing this edit (a reload finds it again): the child's code is newer.
      if (typedEdit(myTyping(), currentTaskId) === editAt) return
      if (phase !== 'sandbox') forgetMark()
      const { workSlot } = slotDefinition
      const restored = restoreWork(
        lesson.type,
        workSlot.fromStored(
          { work: newCode ?? '', meta: { arcadeDesign: newArcadeDesign } },
          workValueFor(lesson.type)
        )
      )
      clearRun()
      resetCheckFeedback()
      if (actorId) {
        const { work: stored, meta } = storedWork(lesson.type, restored)
        persistence.saveRunRecord(lesson.type, actorId, currentTaskId, stored, {
          output: '',
          runStatus: null,
          ...meta,
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStudentData?.teacherEditAppliedAt, scratchEditReady, onClassTask])

  // ─── Personal sandbox ──────────────────────────────────────────────────────

  function handleEnterPersonalSandbox() {
    if (!identity || teacherPresentation || !lesson) return
    const id = identity.anonymousId
    const slotDefinition = workSlotDefinition(lesson.type)
    taskWorkRef.current = workRef.current
    // A workspace-owned module's workspace (Scratch) reads its own sandbox work.
    if (slotDefinition && !slotDefinition.workSlot.workspaceOwned) {
      restoreWork(lesson.type, readPersonalSandboxWork(slotDefinition, id))
    }
    clearRun()
    resetCheckFeedback()
    setInPersonalSandbox(true)
    if (session) writeStudentPersonalSandbox(id, true)
  }

  // The saved personal-sandbox work (Arcade: with its saved design), else the lesson's sandbox
  // starter. A per-file module (html) reads each starter file's saved sandbox record.
  function readPersonalSandboxWork(definition, actorId) {
    const { type, workSlot } = definition
    const starter = workSlot.sandbox(lesson)
    if (definition.storage.layout !== 'perFile') {
      return workSlot.fromStored(persistence.readSandboxWork(type, actorId), starter)
    }
    const files = workSlot.stored(starter).work.map((file) => ({
      ...file,
      content:
        persistence.readSandboxWork(type, actorId, { filename: file.name })?.work ?? file.content,
    }))
    return workSlot.fromStored({ work: files, meta: {} }, starter)
  }

  function handleLeavePersonalSandbox() {
    if (!identity) return
    savePersonalSandboxSnapshot()
    setInPersonalSandbox(false)
    if (session) writeStudentPersonalSandbox(identity.anonymousId, false)
    clearRun()
    resetCheckFeedback()
    loadTaskContent(currentTaskId)
  }

  // ─── Run / Stop / Tests ────────────────────────────────────────────────────

  // Safety net for a code_arrange task: Run executes (and the attempt log records) the code slot,
  // never the tiles. CodeArrangeTaskContainer keeps the slot in step with a complete board, but if
  // the slot holds something else at Run (a reset landing that moment), the program is assembled
  // from the tiles first. Not in the personal or session sandbox (the slot holds its own code).
  function syncCodeArrangeSlotBeforeRun(task) {
    if (!isModuleHostedActivityTask(task)) return
    if (phase === 'sandbox' || inPersonalSandboxRef.current) return
    if (String(codeArrangeSlotTaskIdRef.current) !== String(currentTaskId)) return
    const assembled = assembleCodeArrangement(task, codeArrangeSlotStateRef.current)
    if (assembled === null) return
    const moduleType = lesson?.type
    const definition = workSlotDefinition(moduleType)
    if (!definition) return
    const slotCode = isFilesWork(definition)
      ? getCodeArrangeSlotCode(task, { files: workValueFor(moduleType)?.files ?? [] })
      : getCodeArrangeSlotCode(task, { code: storedWork(moduleType).work })
    if (slotCode === assembled) return
    if (isFilesWork(definition)) handleFileChange(getCodeArrangeEntryFile(task), assembled)
    else handleCodeChange(assembled)
  }

  // `runOptions` is a slow-mo Run's `{ slowMo: true, onResult }` or the checks a scrub runs when
  // it ends, `{ source: 'scrub', inputAnswers? }` (useScrubPreview; runWithRuntime replays the
  // answers and the attempt is logged with `source: 'scrub'`); anything else (a click event) is
  // a normal Run. `startedBy: 'remote'` (a normal or slow-mo Run) marks the tutor's remote Run
  // (useRemoteRunTrigger in the Python workspace), which never answers a Mark Fail (request 131).
  async function handleRun(runOptions = null) {
    // Any Run that starts (pressed, scrub, slow-mo, the tutor's) wins over a typed redraw's pass:
    // from then until it ends, and for any redraw of an edit typed before it (commitLivePass). A
    // call that returns at once (no student, already running, nothing to run here) counts for
    // nothing, so a stray press never cancels a pending pass.
    let started = false
    const startRun = () => {
      started = true
      runIntentRef.current += 1
      runCallsRef.current += 1
    }
    try {
      return await runTask(runOptions, startRun)
    } finally {
      if (started) runIntentRef.current -= 1
    }
  }

  async function runTask(runOptions, startRun) {
    const slowMoRun = runOptions?.slowMo === true ? runOptions : null
    const scrubRun = !slowMoRun && runOptions?.source === 'scrub' ? runOptions : null
    const actor = effectiveIdentity
    if (!actor || running) return
    const task = findTaskById(lesson?.tasks, currentTaskId)
    const moduleType = lesson?.type
    const mod = getLessonModule(moduleType)
    const definition = getModuleDefinition(moduleType)
    const isWatched = session?.activeStudentView === actor.anonymousId
    // Checked live on every mirror write, not captured once at run start: a
    // teacher can open (or close) StudentModal while the program is running.
    const isWatchedNow = () =>
      !teacherPresentation && activeStudentViewRef.current === actor.anonymousId
    const alreadySolved = isAlreadySolved()
    // Dispatch on the module's declared run capability. 'workspace' modules (Arcade, Scratch)
    // run inside their own workspace and 'none' modules (Filesystem, Desktop) have nothing to
    // run, so bail out before touching `running`; a 'preview' module needs its preview builder.
    const runKind = definition?.capabilities.run ?? 'none'
    const runsHere =
      runKind === 'runtime' ||
      (runKind === 'preview' && typeof mod?.runtime?.buildPreviewSrc === 'function')
    if (!runsHere) return
    // From here the Run starts: before it waits for a redraw to settle (handleRun).
    startRun()
    // The student's own Run (Run, or slow-mo, pressed by them) answers a tutor's "not yet": live
    // ticks may resume. Never the checks a scrub runs when it ends, nor the tutor's remote Run
    // (the workspace's useRemoteRunTrigger says so: `startedBy: 'remote'`, slow-mo too).
    if (!scrubRun && runOptions?.startedBy !== 'remote') {
      answeredMarkFailRef.current = myStudentData?.checkOverridePushedAt ?? null
    }
    // A scrub preview re-run (useScrubPreview) finishes first, so the two never overlap.
    await scrubPreview.settleScrubPreview()
    syncCodeArrangeSlotBeforeRun(task)
    // The session report's typing totals go with each Run; the first Run on a copyCode task
    // also records how far the code is from the copyCode (no-op outside a live lesson task).
    typingStats.noteRun({ copyCode: task?.copyCode, work: storedWork(moduleType).work })
    // 🤩 Emoji Artist: the first Run of code with an emoji in a string or HTML text (scanned on
    // Run only, never per keystroke; a no-op outside a live lesson or sandbox).
    badgeSignals.reportRunCode({
      work: storedWork(moduleType).work,
      language: definition?.meta?.language ?? null,
      // Emoji the task (or the tutor's sandbox code) gave them don't count.
      given: givenCodeOf(task, [session?.sandboxCode], lesson?.tasks),
    })

    setRunning(true)
    noteSandboxRun()
    clearRunOutput()
    setTestResults(null)
    setErrorLine(null)
    setHtmlErrorLocation(null)
    // A Run's output replaces a scrub preview's, so its "Using your last answers" note goes.
    scrubPreview.clearScrubReplay()
    if (!alreadySolved) resetRunFeedback()

    if (runKind === 'runtime') {
      // The answers given on this Run (typed, or replayed by a scrub's checks), for the scrub
      // previews after it (useScrubPreview rememberRunAnswers).
      const runAnswers = []
      runAnswersRef.current = runAnswers
      const runTaskId = currentTaskId
      // recordRun's fields, from the builder a typed redraw's pass uses too (recordContext).
      const record = recordContext({
        actor,
        definition,
        moduleType,
        currentTaskId,
        isWatched,
        alreadySolved,
      })
      await runWithRuntime({
        ...record,
        task,
        runtime: mod.runtime,
        startCode: storedWork(moduleType).work,
        isWatchedNow,
        // Through the slot, so a MicroPython update is visible to the next read at once.
        readCode: () => storedWork(moduleType).work,
        setCode: (nextCode) => setWork(moduleType, withCode(moduleType, nextCode)),
        refs: {
          ...record.refs,
          outputRafIdRef,
          outputMirrorRef,
          inputPromptRef,
          inputValueRef,
          submitInputEchoRef,
          appendOutputRef,
          runEpochRef,
          runtimeCodeRafIdRef,
          pendingRuntimeCodeRef,
          lastRuntimeCodeWriteRef,
          currentTaskIdRef,
        },
        setters: {
          setOutput,
          setInputPrompt,
          setErrorLine,
          setRunStatus,
          setTurtleResult,
          setStageResult,
          setRunning,
        },
        feedback: { applyCheckFeedback, updateTargetedStageOffer, updateSupportStageForAttempt },
        signals: badgeSignals,
        variablesPanel,
        runOptions: slowMoRun ?? scrubRun,
        onInputAnswer: (value) => runAnswers.push(value),
        recordCourseRun: courseLog.recordCourseRun,
      })
      if (runAnswersRef.current === runAnswers) runAnswersRef.current = null
      scrubPreview.rememberRunAnswers(runTaskId, runAnswers)
      return
    }

    // 'preview' (HTML) — build the iframe from the slot's files. The iframe is only ever rebuilt
    // here, on Run, never per keystroke.
    setHtmlPreviewCollapsed(false)
    const currentFiles = storedWork(moduleType).work
    const { wire } = definition
    const src = mod.runtime.buildPreviewSrc(
      { files: currentFiles, entryFile: task?.entryFile ?? 'index.html' },
      task,
      {
        assets: lesson.assets ?? [],
        assetsPath: resolveAssetsPath(lesson.assetsPath),
        storageAssets: htmlIframeStorageAssets,
      }
    )
    htmlSupportAttemptsRef.current.clear()
    htmlSupportAttemptsRef.current.set(src, {
      hasError: false,
      errorName: null,
      outcomeApplied: false,
      passed: false,
    })
    setIframeSrc(src)
    setRunStatus('success')

    const taskIdAtRunTime = currentTaskIdRef.current
    const epochAtRunTime = runEpochRef.current
    const newestFiles = workSinceRun(moduleType)
    const sandboxed = phaseRef.current === 'sandbox' // then the task is not checked
    mod.runtime.waitForPreviewText().then((text) => {
      // Its sandbox closed first: it counts for nothing.
      if (sandboxed && phaseRef.current !== 'sandbox') return setRunning(false)
      let passed,
        suggestion = '',
        scrubPassed = null
      if (scrubRun && alreadySolved && task?.check) {
        const iframeDoc = getPreviewDoc(src)
        scrubPassed = evaluateCheckWithFeedback(
          task,
          text,
          definition.checking.buildContext(currentFiles, { iframeDoc, ran: true })
        ).passed
      }
      if (!alreadySolved && !sandboxed) {
        const iframeDoc = getPreviewDoc(src)
        const evaluation = evaluateCheckWithFeedback(
          task,
          text,
          definition.checking.buildContext(currentFiles, { iframeDoc, ran: true })
        )
        passed = evaluation.passed
        suggestion = task?.check ? evaluation.suggestion : ''
        if (scrubRun && task?.check) scrubPassed = passed
        updateTargetedStageOffer(task, evaluation, passed)
        if (task?.check) applyCheckFeedback(passed, suggestion, { scrub: !!scrubRun })
        const supportAttempt = htmlSupportAttemptsRef.current.get(src)
        const supportPassed = !supportAttempt?.hasError && (!task?.check || passed)
        if (supportAttempt) {
          supportAttempt.outcomeApplied = true
          supportAttempt.passed = supportPassed
        }
        if (!(scrubRun && !supportPassed)) updateSupportStageForAttempt(supportPassed)
      } else if (!sandboxed) {
        passed = true
      }
      const nowFiles = newestFiles() // edited while the preview loaded
      const moved = taskIdAtRunTime !== currentTaskIdRef.current
      if (!moved && epochAtRunTime === runEpochRef.current && canPublishTeacherLive()) {
        publishTeacherLive({
          ranAt: Date.now(), // viewers rebuild a shown child's preview on this
          runStatus: 'success',
          checkPassed: passed ?? false,
          checkAttempted: !sandboxed && !alreadySolved && !!task?.check,
          checkSuggestion: suggestion,
          files: wire.toFilesMap(nowFiles ?? currentFiles),
        })
      }
      if (writesRunRecord(isWatched)) {
        if (taskIdAtRunTime === currentTaskIdRef.current) {
          // A runtime error the preview has already reported makes this an 'error' run for
          // the teacher's card; one reported later is written by handleHtmlRuntimeError.
          const attemptNow = htmlSupportAttemptsRef.current.get(src)
          writeStudentRun(actor.anonymousId, {
            files: wire.toFilesMap(nowFiles ?? currentFiles),
            status: attemptNow?.hasError ? 'error' : 'success',
            checkPassed: passed,
            ...(typeof scrubPassed === 'boolean' ? { scrubPassed } : {}),
            errorText: attemptNow?.errorMessage,
          })
          if (attemptNow) {
            attemptNow.runWrittenFor = actor.anonymousId
            attemptNow.errorWritten = !!attemptNow.hasError
          }
        }
      }
      // A runtime error the preview reported before its text came back (see
      // handleHtmlRuntimeError) is the attempt's and sandbox run's `error`.
      const htmlAttempt = htmlSupportAttemptsRef.current.get(src)
      const runError = htmlAttempt?.hasError ? (htmlAttempt.errorName ?? true) : false
      if (
        !teacherPresentation &&
        phaseRef.current === 'lesson' &&
        !alreadySolved &&
        task?.check &&
        taskIdAtRunTime === currentTaskIdRef.current
      ) {
        logAttempt(actor.anonymousId, taskIdAtRunTime, {
          submission: wire.submission(currentFiles),
          passed,
          suggestion,
          teacherAssisted: teacherAssistedTaskIdsRef.current.has(taskIdAtRunTime),
          error: runError,
          ...(scrubRun ? { source: 'scrub' } : {}),
        })
      }
      if (phaseRef.current === 'sandbox' || inPersonalSandboxRef.current) {
        badgeSignals.reportSandboxRun({
          error: runError,
          submission: wire.submission(currentFiles),
        })
      }
      const save = newestFiles.toSave(currentFiles, taskIdAtRunTime)
      save?.store.saveWork(moduleType, actor.anonymousId, taskIdAtRunTime, save.work)
      setRunning(false)
    })
  }

  handleRunRef.current = handleRun

  // The writers, Go Live functions and run record a runtime Run's records use (runWithRuntime,
  // recordRun): one list, for a Run and for a typed redraw's pass alike.
  function runWriters() {
    return {
      writeStudentInputState,
      writeStudentOutput,
      writeStudentCode,
      writeStudentRun,
      writeStudentTurtleResult,
      writeStudentStageResult,
      writeStudentTaskRun,
      logAttempt,
    }
  }
  function runLive() {
    return {
      canPublishTeacherLive,
      updateTeacherLive,
      currentTeacherLivePayload,
      publishTeacherLive,
    }
  }
  // Tutor sandboxes seen: after one, the screen may hold the tutor's code.
  const tutorSandboxesRef = useRef(0)
  useEffect(() => {
    if (phase === 'sandbox') tutorSandboxesRef.current += 1
  }, [phase])
  // At a Run's end: the child's code now, or null if the screen moved (`orRan`: saves, below).
  function workSinceRun(moduleType) {
    const startedInTutorSandbox = !!tutorSlotRef.current
    const at = () =>
      `${runEpochRef.current}|${currentTaskIdRef.current}|${inPersonalSandboxRef.current}|${tutorSandboxesRef.current}|${lessonRef.current?.type}`
    const from = at()
    const seen = inPersonalSandboxRef.current ? Infinity : tutorSandboxesRef.current
    const newest = () => (at() === from ? storedWork(moduleType).work : null)
    // A Run's save: none if it started in a tutor sandbox; after one, the lesson's work.
    newest.toSave = (ran, taskId) => {
      if (startedInTutorSandbox) return null
      if (!(tutorSandboxesRef.current > seen)) {
        const now = newest()
        return now == null ? null : { store: persistence, work: now }
      }
      const same = (slot) => slot?.taskId === taskId && slot.moduleType === moduleType
      const held = [!tutorSlotRef.current && workRef.current, lastKeptRef.current].find(same)
      return { store: lessonStore, work: held ? storedWork(moduleType, held.value).work : ran }
    }
    return newest
  }
  // A Run's record never saves the older copy it started with.
  function runSaveRecord(moduleType, actor, newest) {
    return (taskId, ranCode, fields) => {
      const save = newest.toSave(ranCode, taskId)
      save?.store.saveRunRecord(moduleType, actor.anonymousId, taskId, save.work, fields)
    }
  }

  // Every field recordRun reads (runRecord.js RECORD_RUN_CTX_FIELDS), for a Run (runTask, which
  // adds runWithRuntime's own) and for a typed redraw's pass (commitLivePass) alike.
  // `confirmsLivePass`: this task was ticked by a typed redraw, so a Run of it hands that attempt
  // to the Run (recordRun, useSession logAttempt `onSolvedTask`).
  function recordContext({
    actor,
    definition,
    moduleType,
    currentTaskId,
    isWatched,
    alreadySolved,
  }) {
    const newestCode = workSinceRun(moduleType)
    return {
      actor,
      definition,
      currentTaskId,
      isWatched,
      alreadySolved,
      teacherPresentation,
      refs: { phaseRef, inPersonalSandboxRef, teacherAssistedTaskIdsRef },
      writers: runWriters(),
      live: runLive(),
      newestCode,
      saveRunRecord: runSaveRecord(moduleType, actor, newestCode),
      confirmsLivePass:
        alreadySolved &&
        livePassTaskRef.current != null &&
        String(livePassTaskRef.current) === String(currentTaskId),
    }
  }

  // Request 131: a finished typed redraw (useScrubPreview onPreviewResult) whose own result
  // passes the task's checks ticks the task, without Run and without running anything: only the
  // redraw's own result is judged, by the Run's own judgeRun, and on a pass recorded by the Run's
  // own recordRun (the attempt marked source 'live'), so the tutor's card, Go Live, the report,
  // the share link and the save see a Run of that code. A Run's extras stay out: no typing stats,
  // badge signals, name tags, output reset or solo log. A miss does nothing at all (nothing shown,
  // written or counted).
  // The transition rule: every finished preview (scrub, run on open, typed redraw) of a task that
  // liveTickTaskEligible lets tick at all, and of code that is still the work, is judged and
  // remembered (lastRedrawRef), even one that then bails; a preview of code the student has since
  // changed is skipped and leaves the verdict before it; a task that can never tick is never
  // judged. A typed redraw ticks only when the preview judged before it, in this task opening, did
  // not pass (an error is not a pass). With no earlier judged preview it never ticks (the next
  // redraw can), so code that already passed (carried, the tutor's, pasted in one go) never ticks
  // by typing a space.
  // It also bails on any Run started since the edit (a Run always wins), an edit that was not the
  // student's own typing, a solved task, another task or module, code changed since the redraw,
  // a tutor's "not yet" the student has not answered with a Run, or code liveTickEligible leaves
  // out (the starter's, input()). A failed write never un-ticks (as after a Run); it, and any
  // throw, is logged. Returns true only when it ticked.
  function commitLivePass({ typed, code, taskId, moduleType, status, outputRaw, result }) {
    try {
      const previous = lastRedrawRef.current
      // A preview of code that is no longer the work (the student kept typing while it ran) is
      // not a verdict for the code now: it is neither recorded nor allowed to wipe the verdict
      // before it. Only a replacement from outside (Reset, a tutor's edit or override, carried or
      // restored work, a non-editor edit, a task change, an un-solve) forgets that one.
      const onWork =
        lessonRef.current?.type === moduleType &&
        String(currentTaskIdRef.current) === String(taskId) &&
        storedWork(moduleType).work === code
      if (!onWork) return false
      const task = findTaskById(lessonRef.current?.tasks, taskId)
      const definition = moduleType ? getModuleDefinition(moduleType) : null
      // A task no typed redraw could ever tick here is never judged (cheap, no code read).
      // Nor is a solved task (nothing can tick until it is un-solved, which forgets the verdict).
      if (!liveTickTaskEligible(liveTickWhere(task, definition)) || isAlreadySolved()) {
        lastRedrawRef.current = null
        return false
      }
      const judgement = judgeLive({ task, definition, code, status, outputRaw, result })
      lastRedrawRef.current = {
        moduleType,
        taskId: String(taskId),
        passed: judgement.passed === true,
      }
      if (!typed || status !== 'success' || judgement.passed !== true) return false
      const earlierMissed =
        previous?.passed === false &&
        previous.moduleType === moduleType &&
        previous.taskId === String(taskId)
      if (!earlierMissed || !livePassAllowed({ code, taskId, moduleType })) return false
      return tickLivePass({
        task,
        definition,
        judgement,
        code,
        taskId,
        moduleType,
        outputRaw,
        result,
      })
    } catch (err) {
      lastRedrawRef.current = null
      console.warn('Failed to check a live pass:', err)
      return false
    }
  }

  // The task and definition of a typed redraw of `code` on the current task when liveTickEligible
  // lets it tick at all (nothing judged or run), else null.
  function liveTickTask(code) {
    const moduleType = lessonRef.current?.type
    const task = findTaskById(lessonRef.current?.tasks, currentTaskIdRef.current)
    const definition = moduleType ? getModuleDefinition(moduleType) : null
    if (!task || !definition) return null
    // The task's starter work as code (its starter stage's, else starterCode).
    const starterCode = storedWork(moduleType, definition.workSlot.starter(task)).work
    const eligible = liveTickEligible({ ...liveTickWhere(task, definition), code, starterCode })
    return eligible ? { task, definition } : null
  }

  // The task, module and place a live tick is judged in (liveTickTaskEligible's arguments).
  function liveTickWhere(task, definition) {
    return {
      task,
      definition,
      phase: phaseRef.current,
      teacherPresentation,
      previewMode,
      inPersonalSandbox: inPersonalSandboxRef.current,
      predictRunLocked: !!predictRunLock,
    }
  }

  // Everything but the judge a live pass needs, read now (no side effects).
  function livePassAllowed({ code, taskId, moduleType }) {
    const typed = typedEditRef.current
    if (!effectiveIdentity || running || runIntentRef.current > 0) return false
    if (!typed || typed.code !== code || typed.runCalls !== runCallsRef.current) return false
    if (typed.epoch !== runEpochRef.current || isAlreadySolved()) return false
    if (String(currentTaskIdRef.current) !== String(taskId)) return false
    if (lessonRef.current?.type !== moduleType || storedWork(moduleType).work !== code) return false
    if (tutorHoldsLiveTick(taskId)) return false
    return liveTickTask(code) != null
  }

  // judgeRun as for a Run of `code` that is not solved yet and not free play.
  function judgeLive({ task, definition, code, status, outputRaw, result }) {
    return judgeRun({
      task,
      definition,
      code,
      status,
      outputRaw,
      result,
      panelContext: {},
      alreadySolved: false,
      isFreePlay: false,
      source: 'live',
    })
  }

  // The tick and records of a live pass. recordRun's ctx comes from the Run's own builder
  // (recordContext) and must have every field it requires (missingRecordRunFields) before
  // anything shows.
  function tickLivePass({
    task,
    definition,
    judgement,
    code,
    taskId,
    moduleType,
    outputRaw,
    result,
  }) {
    const actor = effectiveIdentity
    const status = 'success'
    const ctx = recordContext({
      actor,
      definition,
      moduleType,
      currentTaskId: currentTaskIdRef.current,
      isWatched: sessionRef.current?.activeStudentView === actor.anonymousId,
      alreadySolved: false,
    })
    const missing = missingRecordRunFields(ctx)
    if (missing.length > 0) {
      console.warn('A live pass was not ticked: its records would miss', missing)
      return false
    }
    // On screen as for a passing Run (the redraw already shows its output and drawing), with the
    // Run's own support-stage outcome.
    if (judgement.evaluation) updateTargetedStageOffer(task, judgement.evaluation, true)
    applyCheckFeedback(true, judgement.suggestion, { skipLog: true })
    updateSupportStageForAttempt(true)
    setRunStatus(status)
    setErrorLine(null)
    livePassTaskRef.current = taskId
    // A record that fails after the tick shows leaves the tick, as after a Run whose write fails
    // (runWithRuntime), and says so; a throw at once is treated the same way.
    let recording
    try {
      recording = recordRun(ctx, { code, outputRaw, status, result, judgement, source: 'live' })
    } catch (err) {
      recording = Promise.reject(err)
    }
    Promise.resolve(recording).catch((err) =>
      console.warn(
        'A live pass is ticked but its records failed (the tick stays, as after a Run):',
        err
      )
    )
    return true
  }

  // A tutor's "not yet" (Mark Fail) on the class's task holds live ticks there until the student
  // runs it themselves (answeredMarkFailRef, set in runTask). Read from the stored override at
  // the moment of the pass, so it holds on a fresh mount or reload too (there until the next Run:
  // nothing local remembers an earlier one). A new Mark Fail holds again.
  function tutorHoldsLiveTick(taskId) {
    const pushedAt = myStudentData?.checkOverridePushedAt
    if (!pushedAt || myStudentData?.checkOverridePassed !== false) return false
    const classTaskId = sessionRef.current?.currentTaskId
    if (classTaskId != null && String(classTaskId) !== String(taskId)) return false
    return answeredMarkFailRef.current !== pushedAt
  }

  function handleStop() {
    getLessonModule(lesson?.type)?.runtime?.stop()
  }

  function handleInputSubmit(value) {
    runAnswersRef.current?.push(value)
    inputPromptRef.current = null
    inputValueRef.current = ''
    setInputPrompt(null)
    if (submitInputEchoRef.current) {
      submitInputEchoRef.current(value)
    } else {
      appendOutputRef.current?.(value + '\n')
      if (identity && session?.activeStudentView === identity.anonymousId) {
        writeStudentInputState(identity.anonymousId, { prompt: null, value: '' })
      }
    }
    getLessonModule(lesson?.type)?.runtime?.provideInput(value)
  }

  // Mirrors the student's not-yet-submitted input() text to a watching
  // teacher, per keystroke — same activeStudentView gating AGENTS.md
  // requires for any per-keystroke Firebase write (see handleCodeChange).
  function handleInputChange(value) {
    inputValueRef.current = value
    if (identity && session?.activeStudentView === identity.anonymousId) {
      writeStudentInputState(identity.anonymousId, { prompt: inputPrompt, value })
    }
  }

  async function handleRunTests() {
    const actor = effectiveIdentity
    if (!actor || runningTests) return
    const task = findTaskById(lesson?.tasks, currentTaskId)
    if (!task?.tests?.length) return
    const isWatched = session?.activeStudentView === actor.anonymousId
    if (isAlreadySolved()) return
    const sandboxed = phaseRef.current === 'sandbox' // then no result counts for the task
    const newest = workSinceRun(lesson?.type)
    const startedAt = `${runEpochRef.current}|${currentTaskIdRef.current}`
    await scrubPreview.settleScrubPreview()
    badgeSignals.reportRunCode({
      work: code,
      language: getModuleDefinition(lesson?.type)?.meta?.language ?? null,
      given: givenCodeOf(task, [session?.sandboxCode], lesson?.tasks),
    })

    noteSandboxRun()
    setRunningTests(true)
    setOutput('')
    setTurtleResult(null)
    variablesPanel.clear()
    setStageResult(null)
    setRunStatus(null)
    setTestResults(null)
    resetRunFeedback()

    const results = []
    const mod = getLessonModule(lesson?.type)
    try {
      await initRuntimeIfNeeded()

      for (const test of task.tests) {
        const inputQueue = (test.inputs ?? []).map((inp) => inp.value ?? '')
        let accumulated = ''
        const result = await mod.runtime.run(code, task, {
          onOutput: (text) => {
            accumulated += text
          },
          onInputRequired: () => {
            mod.runtime.provideInput(inputQueue.shift() ?? '')
          },
        })
        const resolvedCheck = resolveTestCheck(test.check, test.inputs ?? [])
        const checks = normalizeChecks(resolvedCheck)
        const checkContext = {
          status: result.status,
          code,
          variables: result.variables ?? {},
          ran: true,
        }
        const passed =
          result.status !== 'error' &&
          checks.length > 0 &&
          checks.every((c) =>
            evaluateSingleCheck(c, outputForChecks(accumulated, result), checkContext)
          )
        results.push({
          id: test.id,
          name: test.name || `Test ${results.length + 1}`,
          passed,
          output: accumulated,
          status: result.status,
        })
        if (result.status === 'stopped') break
      }

      const allPassed = results.length > 0 && results.every((r) => r.passed)
      const finalStatus = results.some((r) => r.status === 'error')
        ? 'error'
        : results.some((r) => r.status === 'stopped')
          ? 'stopped'
          : 'success'
      const displayedOutput =
        results.find((r) => !r.passed)?.output ?? results[results.length - 1]?.output ?? ''
      if (sandboxed && phaseRef.current !== 'sandbox') return
      // Nothing from a run the class moved on from reaches the new task's screen or tutor.
      const moved = startedAt !== `${runEpochRef.current}|${currentTaskIdRef.current}`
      if (!moved) {
        setTestResults(results)
        setOutput(displayedOutput)
        setRunStatus(finalStatus)
      }
      if (!moved && finalStatus !== 'stopped' && !sandboxed) applyCheckFeedback(allPassed)
      if (finalStatus !== 'stopped') updateSupportStageForAttempt(allPassed)

      if (!moved && canPublishTeacherLive()) {
        publishTeacherLive({
          output: displayedOutput,
          runStatus: finalStatus,
          checkPassed: allPassed && !sandboxed,
          checkAttempted: !sandboxed,
        })
      }
      const fields = { output: displayedOutput, runStatus: finalStatus }
      runSaveRecord(lesson.type, actor, newest)(currentTaskId, code, fields)
      if (!moved && writesRunRecord(isWatched)) {
        await writeStudentRun(actor.anonymousId, {
          code: newest() ?? code, // as a Run: the tutor sees what was typed meanwhile
          output: displayedOutput,
          status: finalStatus,
          checkPassed: sandboxed ? undefined : allPassed,
          errorText: finalStatus === 'error' ? lastErrorLine(displayedOutput) : undefined,
        })
      }
      if (!teacherPresentation && phaseRef.current === 'lesson' && finalStatus !== 'stopped') {
        const failedTestNames = results
          .filter((r) => !r.passed)
          .map((r) => r.name)
          .join(', ')
        const erroredTest = results.find((r) => r.status === 'error')
        logAttempt(actor.anonymousId, currentTaskId, {
          submission: code,
          passed: allPassed,
          suggestion: failedTestNames,
          error: erroredTest ? runErrorFor('error', erroredTest.output) : false,
        })
      }
    } catch (err) {
      // A slow Python load still under way is left to finish (R3).
      if (!asleepNote(err)) getLessonModule(lesson?.type)?.runtime?.stop()
      setRunStatus('error')
      updateSupportStageForAttempt(false)
    } finally {
      setRunningTests(false)
    }
  }

  // ─── Editor change handlers ────────────────────────────────────────────────

  // The code editor's change handler (python, turtle, arcade, electronics, which sends its
  // serialised circuit): the new code replaces the module's code, keeping the rest of its work
  // (Arcade's design), through the work-slot pipeline. `origin: 'editor'` marks the student's own
  // edit (the Python workspace passes it only when CodeEditor's onChange says `userEdit`,
  // isUserEditUpdate): only such an edit may tick a task as it redraws (request 131,
  // commitLivePass). Any other edit (the editor's sync of a tutor's edit, Reset, carried or
  // restored code; a peer's accepted change,
  // copied shared work, Code Arrange tiles; the default) still redraws but never ticks, and
  // restoreWork forgets a typed edit still waiting for its redraw.
  function handleCodeChange(newCode, { origin = null } = {}) {
    if (errorLine != null) setErrorLine(null)
    const moduleType = lesson?.type
    if (!isCodeStringWork(workSlotDefinition(moduleType))) return
    // Any other edit is not the student's typing: no earlier redraw counts for the transition
    // rule (request 131, commitLivePass).
    if (origin !== 'editor') lastRedrawRef.current = null
    else restoredCodeRef.current = null
    if (newCode !== codeRef.current) noteCodeEdit(moduleType) // not an echo of loaded code
    handleWorkChange(withCode(moduleType, newCode), { moduleType })
    // A scrub task redraws a moment after typing pauses, as a scrub does (useScrubPreview); a
    // typed edit, with the Runs started so far, is what a live pass must still match.
    typedEditRef.current =
      origin === 'editor'
        ? { code: newCode, runCalls: runCallsRef.current, epoch: runEpochRef.current }
        : null
    scrubPreview.typedEdit(newCode)
  }

  // Arcade's sprite/sound design editor. The design is part of Arcade's work; it is saved with
  // the code and published at once, but mirrored to a watching teacher on its own debounced
  // channel (writeStudentArcadeDesign) rather than with the code.
  function handleArcadeDesignChange(nextDesign, { reset = false } = {}) {
    badgeSignals.reportUserEdit('arcade_design')
    const next = cloneArcadeDesign(nextDesign)
    const value = { ...workValueFor('arcade'), arcadeDesign: next }
    setWork('arcade', value)
    noteCodeEdit('arcade')
    if (effectiveIdentity) {
      const { work: stored, meta } = storedWork('arcade', value)
      persistence.saveRunRecord('arcade', effectiveIdentity.anonymousId, currentTaskId, stored, {
        output: outputRef.current,
        runStatus: runStatusRef.current,
        ...meta,
      })
    }
    // The child keeps a design made in a tutor sandbox (not after its Reset: the starter's).
    const tutor = tutorSlotRef.current
    if (tutor && reset) tutor.kept = null
    const kept = tutor?.kept
    if (
      kept &&
      effectiveIdentity &&
      'arcadeDesign' in storedWork(kept.moduleType, kept.value).meta
    ) {
      kept.value = { ...kept.value, arcadeDesign: next }
      const actorId = effectiveIdentity.anonymousId
      // Borrowed code (a revisit): the design goes with the task that code came from.
      const target = isBorrowed(kept.taskId) ? codeTrailRef.current.last.arcade : kept.taskId
      const saved = persistence.readSavedCode(actorId, target)
      lessonStore.saveRunRecord('arcade', actorId, target, saved?.code ?? kept.value.code, {
        ...saved,
        arcadeDesign: next,
      })
    }
    if (canPublishTeacherLive()) publishTeacherLive({ arcadeDesign: next })
    if (!teacherPresentation && identity && session?.activeStudentView === identity.anonymousId) {
      if (arcadeDesignWriteTimerRef.current !== null)
        clearTimeout(arcadeDesignWriteTimerRef.current)
      arcadeDesignWriteTimerRef.current = setTimeout(() => {
        writeStudentArcadeDesign?.(identity.anonymousId, next)
        arcadeDesignWriteTimerRef.current = null
      }, 600)
    }
  }

  // A 'workspace'-run module on the work slot (Arcade: "Run game") reports a run it made in
  // its own iframe. There is no captured text output, so on a run only the task's generic code
  // checks and run_attempted (the run itself) can be evaluated; other check types saved on the
  // task are ignored here (the Builder warns about them) rather than failing every attempt.
  function handleWorkspaceRun(runCode) {
    noteSandboxRun()
    const actor = effectiveIdentity
    const moduleType = lesson?.type
    const definition = workSlotDefinition(moduleType)
    // Only a workspace-run module checked on Run (Arcade); Scratch reports checked runs through
    // reportRun.
    if (
      !actor ||
      definition?.capabilities.run !== 'workspace' ||
      definition.checking.trigger !== 'run'
    )
      return
    const task = checkedTask()
    const alreadySolved = isAlreadySolved()
    const runChecks = normalizeChecks(task?.check).filter(
      (check) => isCodeCheck(check) || isRunAttemptedCheck(check)
    )
    const checkTask = task
      ? {
          ...task,
          check: runChecks.length > 0 ? runChecks : null,
          feedbackChecks: normalizeFeedbackChecks(task).filter(isCodeCheck),
          incorrectChecks: null,
        }
      : null
    const hasCheck = !!checkTask?.check

    if (!alreadySolved) resetRunFeedback()
    setRunStatus('success')

    let passed = alreadySolved
    let suggestion = ''
    if (!alreadySolved) {
      if (hasCheck) {
        // `ran`: this is a real run, so a run_attempted check passes (see checks.js).
        const context = definition.checking.buildContext(runCode, { status: 'success', ran: true })
        const evaluation = evaluateCheckWithFeedback(checkTask, '', context)
        passed = evaluation.passed
        suggestion = evaluation.suggestion
        updateTargetedStageOffer(task, evaluation, passed)
        applyCheckFeedback(passed, suggestion)
      }
      updateSupportStageForAttempt(!hasCheck || passed)
    }

    if (canPublishTeacherLive()) {
      publishTeacherLive({
        code: runCode,
        runStatus: 'success',
        checkPassed: passed,
        checkAttempted: !alreadySolved && hasCheck,
        checkSuggestion: suggestion,
      })
    }
    persistence.saveRunRecord(moduleType, actor.anonymousId, currentTaskId, runCode, {
      output: outputRef.current,
      runStatus: 'success',
      ...storedWork(moduleType).meta,
    })
    const isWatched = session?.activeStudentView === actor.anonymousId
    if (writesRunRecord(isWatched)) {
      writeStudentRun(actor.anonymousId, {
        code: runCode,
        output: '',
        status: 'success',
        checkPassed: task ? passed : undefined,
      })
    }
    if (!teacherPresentation && phaseRef.current === 'lesson' && !alreadySolved && hasCheck) {
      logAttempt(actor.anonymousId, currentTaskId, { submission: runCode, passed, suggestion })
    }
    // The game's own error (if any) arrives later, through handleWorkspaceRunError.
    if (phaseRef.current === 'sandbox' || inPersonalSandboxRef.current) {
      badgeSignals.reportSandboxRun({ error: false, submission: runCode })
    }
  }

  /**
   * A 'workspace'-run module's run failed after it started (Arcade: the game iframe reports a
   * Python error once it has loaded, after handleWorkspaceRun logged the run). Shows the error
   * as the run status, mirrors it like a run, and marks the logged attempt or sandbox run as
   * errored for the badge data. `message` is the formatted error ("Line 3: NameError: ...").
   */
  function handleWorkspaceRunError(message) {
    const actor = effectiveIdentity
    if (!actor) return
    const error = runErrorName(message) ?? true
    noteSandboxRun()
    setRunStatus('error')
    if (canPublishTeacherLive()) publishTeacherLive({ runStatus: 'error' })
    const isWatched = session?.activeStudentView === actor.anonymousId
    if (writesRunRecord(isWatched)) {
      writeStudentRun(actor.anonymousId, { status: 'error', errorText: message })
    }
    if (!teacherPresentation && phaseRef.current === 'lesson' && !inPersonalSandboxRef.current) {
      flagAttemptError?.(actor.anonymousId, currentTaskId, error)
    }
    if (phaseRef.current === 'sandbox' || inPersonalSandboxRef.current) {
      badgeSignals.reportSandboxRunError(error)
    }
  }

  function handleEditorSelection(selection, filename = null) {
    const nextSelection = { ...selection, ...(filename ? { file: filename } : {}) }
    editorSelectionRef.current = nextSelection
    setEditorSelection(nextSelection)
    if (canPublishTeacherLive()) publishTeacherLive({ selection: nextSelection })
    if (!teacherPresentation && session?.activeStudentView === identity?.anonymousId) {
      writeStudentInteraction(identity.anonymousId, { selection: nextSelection })
    }
  }

  function handleEditorActivity(activity, filename = null) {
    const nextActivity = { ...activity, ...(filename ? { file: filename } : {}) }
    editorActivityRef.current = nextActivity
    setEditorActivity(nextActivity)
    if (canPublishTeacherLive()) publishTeacherLive({ activity: nextActivity })
    if (!teacherPresentation && session?.activeStudentView === identity?.anonymousId) {
      writeStudentInteraction(identity.anonymousId, { activity: nextActivity })
    }
  }

  function handleScratchActivity(activity) {
    const nextActivity = { ...activity }
    editorActivityRef.current = nextActivity
    setEditorActivity(nextActivity)
    if (canPublishTeacherLive()) publishTeacherLive({ activity: nextActivity })
    if (!teacherPresentation && session?.activeStudentView === identity?.anonymousId) {
      writeStudentInteraction(identity.anonymousId, { activity: nextActivity })
    }
  }

  function handleFileTabChange(filename) {
    const definition = workSlotDefinition(lesson?.type)
    if (isFilesWork(definition)) {
      setWork(definition.type, { ...workValueFor(definition.type), activeFile: filename })
    }
    editorSelectionRef.current = null
    setEditorSelection(null)
    if (canPublishTeacherLive()) publishTeacherLive({ activeFile: filename, selection: null })
    if (!teacherPresentation && session?.activeStudentView === identity?.anonymousId) {
      writeStudentInteraction(identity.anonymousId, { selection: null, activeFile: filename })
    }
  }

  // A files module's (html) editor change to one file, through the files pipeline (see
  // handleFilesWorkChange): a real edit saves every file (the typed mark vouches for all of them),
  // unless the slot still holds another task's (a code_arrange board syncs before the task loads).
  // The file need not be one of the work's (code_arrange saves its assembled entry file this way).
  function handleFileChange(filename, content) {
    const definition = workSlotDefinition(lesson?.type)
    if (!isFilesWork(definition)) return
    const current = workValueFor(definition.type)
    // A file the work doesn't hold yet is added (a code_arrange html task's entry file when the
    // starter files lack it), so the change is never silently dropped.
    const nextFiles = current.files.some((f) => f.name === filename)
      ? current.files.map((f) => (f.name === filename ? { ...f, content } : f))
      : [...current.files, { name: filename, type: getFileType(filename, 'html'), content }]
    if (htmlErrorLocation?.file === filename) setHtmlErrorLocation(null)
    const own = workRef.current.taskId === currentTaskIdRef.current
    const edited = own && current.files.find((f) => f.name === filename)?.content !== content
    if (edited) noteCodeEdit(definition.type)
    handleFilesWorkChange(
      definition,
      { ...current, files: nextFiles },
      { changed: edited ? nextFiles : [{ name: filename, content }], editedFile: filename }
    )
  }

  // Scratch's workspace reports its blocks after every settled edit.
  function handleScratchChange(workspaceStates) {
    handleWorkChange(workspaceStates, { moduleType: 'scratch' })
  }

  const SPRITE_STATE_THROTTLE_MS = 120

  function handleScratchSpriteState(
    spriteStates,
    cloneStates,
    backdropName,
    selectedSpriteId,
    slowMo = null,
    variables
  ) {
    if (!identity && !teacherPresentation) return // the Present window has no child
    const payload = {
      spriteStates,
      cloneStates,
      backdropName,
      selectedSpriteId: selectedSpriteId ?? null,
      // Slow-mo's glow and step (src/modules/scratch/slowMo/live.js), null when not running.
      slowMo: slowMo ?? null,
      ...(variables && { variables }),
      updatedAt: Date.now(),
    }
    // A throttled send carries the newest payload, not the first one held back (slow-mo's
    // glow and the stage it drew arrive within one throttle window).
    spriteStatePendingPayloadRef.current = payload
    const flush = () => {
      const latest = spriteStatePendingPayloadRef.current ?? payload
      spriteStatePendingPayloadRef.current = null
      spriteStateLastSentRef.current = Date.now()
      if (canPublishTeacherLive()) publishTeacherLive({ spriteState: latest })
      if (!teacherPresentation && session?.activeStudentView === identity.anonymousId) {
        writeStudentSpriteState?.(identity.anonymousId, latest)
      }
    }
    const elapsed = Date.now() - spriteStateLastSentRef.current
    if (elapsed >= SPRITE_STATE_THROTTLE_MS) {
      clearTimeout(spriteStatePendingTimerRef.current)
      spriteStatePendingTimerRef.current = null
      flush()
    } else if (!spriteStatePendingTimerRef.current) {
      spriteStatePendingTimerRef.current = setTimeout(() => {
        spriteStatePendingTimerRef.current = null
        flush()
      }, SPRITE_STATE_THROTTLE_MS - elapsed)
    }
  }

  function handleScratchCursor(payload) {
    if (!identity) return
    if (canPublishTeacherLive()) publishTeacherLive({ cursor: payload })
    if (!teacherPresentation && session?.activeStudentView === identity.anonymousId) {
      writeStudentCursor?.(identity.anonymousId, payload)
    }
  }

  function handleScratchBlockDrag(payload) {
    if (!identity) return
    if (canPublishTeacherLive()) publishTeacherLive({ blockDrag: payload })
    if (!teacherPresentation && session?.activeStudentView === identity.anonymousId) {
      writeStudentBlockDrag?.(identity.anonymousId, payload)
    }
  }

  // Live tile-placement mirror for code_arrange tasks: the assembled code only syncs once every
  // blank is filled (handleCodeChange / handleFileChange), so without this a watching teacher
  // would see a previous task's code until the student finishes, and a "Go Live to Students"
  // viewer nothing move. Same two destinations as handleScratchSpriteState/handleScratchCursor:
  // teacherLive for Go Live/presentation, currentCodeArrangeSlots for a teacher watching them.
  function handleCodeArrangeSlotsChange(slotState, { fromTeacher = false } = {}) {
    codeArrangeSlotStateRef.current = slotState
    codeArrangeSlotTaskIdRef.current = currentTaskIdRef.current ?? null
    if (!identity) return
    if (!fromTeacher) supersedeTeacherAnswerEdit()
    if (canPublishTeacherLive()) publishTeacherLive({ codeArrangeSlots: slotState })
    // Written on every tile placement (a discrete action, like a quiz answer — not per keystroke),
    // watched or not, so the teacher's StudentCard can show "X/N slots filled" for the whole class.
    if (!teacherPresentation && (phase === 'lesson' || phase === 'sandbox')) {
      writeStudentCodeArrangeSlots?.(identity.anonymousId, slotState)
    }
  }

  // A tile the student dropped into a blank where it is known to be wrong (code_arrange tile
  // feedback, see CodeArrangeTaskContainer): logged for the session report as a tile miss, never
  // an attempt. Only the student's own lesson work, like a flagged paste.
  function recordCodeArrangeTileMiss({ slotId, tileId } = {}) {
    if (phase !== 'lesson' || teacherPresentation || previewMode || inPersonalSandboxRef.current)
      return
    if (!effectiveIdentity?.anonymousId || currentTaskId == null || !slotId || !tileId) return
    recordStudentTileMiss?.(effectiveIdentity.anonymousId, currentTaskId, { slotId, tileId })
  }

  // Live drag-position mirror for code_arrange tasks, broadcast-only (Go Live/presentation):
  // StudentModal needs only the settled board, not the in-flight drag, so there is no per-student
  // destination. Payload is null on drag end, clearing the mirror at once rather than going stale.
  function handleCodeArrangeDragCursor(payload) {
    if (!identity) return
    if (canPublishTeacherLive()) publishTeacherLive({ codeArrangeCursor: payload })
  }

  /**
   * A 'workspace'-checked module (Scratch) evaluated the task check itself and reports the
   * outcome: `passed`, the workspace's own `suggestion` (empty → the generic banner), and
   * the `work` it checked (else the task's saved work). Applies local feedback; then, in a live
   * lesson, the teacher sandbox or while watched, writes the run (the work as `code` via
   * wire.toCode) and, in a live lesson while unsolved, the attempt (wire.submission).
   */
  function reportRun({ passed, suggestion: reportedSuggestion, work: reportedWork } = {}) {
    noteSandboxRun()
    const task = checkedTask()
    const alreadySolved = isAlreadySolved()
    const effectivePassed = alreadySolved ? true : passed
    // The workspace already applied the shared hint rule (checks.js buildCheckFeedbackResult);
    // an empty suggestion means no failed check had a hint, so the generic banner shows.
    const suggestion = effectivePassed ? '' : String(reportedSuggestion ?? '').trim()
    if (!alreadySolved && task?.check) applyCheckFeedback(passed, suggestion)
    const definition = workSlotDefinition(lesson?.type)
    if (!identity || definition?.checking.trigger !== 'workspace') return
    if (
      phase === 'lesson' ||
      phase === 'sandbox' ||
      activeStudentViewRef.current === identity.anonymousId
    ) {
      const { wire } = definition
      const checkedWork =
        reportedWork ??
        persistence.readWork(lesson.type, identity.anonymousId, currentTaskId)?.work ??
        null
      writeStudentRun(identity.anonymousId, {
        code: checkedWork ? wire.toCode(checkedWork) : undefined,
        status: 'success',
        checkPassed: task ? effectivePassed : undefined,
      })
      if (!teacherPresentation && phase === 'lesson' && !alreadySolved && task?.check) {
        // Scratch has no console: its runs never carry an error.
        logAttempt(identity.anonymousId, currentTaskId, {
          submission: wire.submission(checkedWork),
          passed,
          suggestion,
        })
      }
    }
    if (phase === 'sandbox' || inPersonalSandboxRef.current) {
      const submission = definition.wire.submission(reportedWork ?? null)
      badgeSignals.reportSandboxRun({ error: false, submission })
    }
  }

  // The Scratch workspace's check report: onCheckResult(passed, { suggestion, workspaceStates }).
  function handleScratchCheck(passed, snapshot) {
    reportRun({ passed, suggestion: snapshot?.suggestion, work: snapshot?.workspaceStates })
  }

  // ─── Generic work slot handlers ──────────────────────────────────────────────

  // Evaluates the task check against a work-slot module's work and reports the outcome: local
  // feedback (a failing interaction-only re-check stays quiet), then — in a live lesson, outside
  // the personal sandbox — the run record (the work as `code` via wire.toCode) and, while the
  // task is unsolved, the attempt log (wire.submission).
  function evaluateAndReport({ moduleType, work: workValue, context }, opts = {}) {
    const { suppressFailFeedback = false } = opts
    const { wire } = getModuleDefinition(moduleType)
    const alreadySolved = isAlreadySolved()
    const task = checkedTask()
    const completionPassed = task?.check ? evaluateCheck(task.check, null, context) : false
    const evaluation = task?.check
      ? evaluateCheckWithFeedback(task, '', context, {
          completionPassed,
          feedbackTiming: FEEDBACK_TIMING.AFTER_ATTEMPT,
        })
      : { passed: false, suggestion: '' }
    const evaluatedPassed = evaluation.passed
    const passed = alreadySolved ? true : evaluatedPassed
    const suggestion = passed ? '' : evaluation.suggestion
    if (!alreadySolved && task?.check && (evaluatedPassed || !suppressFailFeedback)) {
      applyCheckFeedback(evaluatedPassed, suggestion)
      updateTargetedStageOffer(task, evaluation, evaluatedPassed)
    }
    if (
      !teacherPresentation &&
      phase === 'lesson' &&
      !inPersonalSandboxRef.current &&
      effectiveIdentity?.anonymousId
    ) {
      writeStudentRun(effectiveIdentity.anonymousId, {
        code: wire.toCode(workValue),
        // A failed check is not a crash: 'error' is kept for runs that actually errored, so
        // the teacher's card can tell "Error" from "Failed" (src/app/studentHints.js).
        status: task?.check ? 'success' : null,
        checkPassed: evaluatedPassed,
      })
      if (!alreadySolved && task?.check) {
        // A failed filesystem / desktop check is not a console error: no `error` here.
        logAttempt(effectiveIdentity.anonymousId, currentTaskId, {
          submission: wire.submission(workValue),
          passed: evaluatedPassed,
          suggestion,
        })
      }
    }
  }

  // ─── Auto-check on leave ─────────────────────────────────────────────────────

  // The work to auto-check for the leaving task: the slot's work when it holds this task's work
  // for this module, else (personal sandbox, or the slot not loaded) the task's saved work.
  // Null when there is none, or for a per-file module (html) whose saved files can't be listed.
  function leavingTaskWork(moduleType, taskId, definition) {
    const slot = workRef.current
    if (
      !inPersonalSandboxRef.current &&
      !tutorSlotRef.current &&
      slot.moduleType === moduleType &&
      (slot.taskId == null || slot.taskId === taskId) &&
      slot.value != null
    ) {
      return slot.value
    }
    if (definition.storage.layout === 'perFile') return null
    const saved = persistence.readWork(moduleType, effectiveIdentity.anonymousId, taskId)
    if (saved?.work == null) return null
    return definition.workSlot.fromStored(saved, defaultWorkFor(moduleType))
  }

  /**
   * Called by the student phase machine when the teacher moves a live class to another task,
   * BEFORE the current task changes (refs still point at the leaving task). If this student has
   * not passed the leaving graded task, grades their current work without running it
   * (checks.js evaluateTaskWithoutRun, or the module's checking.evaluateWithoutRun for Scratch)
   * and logs the verdict as an `auto: 'leave'` attempt for the session report. Never runs code,
   * changes the student's feedback, or writes their student node. Activities (quizzes included)
   * and information tasks are left alone, as are check-less tasks, solo, presentation and preview.
   */
  function autoCheckOnLeave() {
    if (teacherPresentation || previewMode || phaseRef.current !== 'lesson') return
    const anonymousId = effectiveIdentity?.anonymousId
    const currentLesson = lessonRef.current
    const taskId = currentTaskIdRef.current
    if (!anonymousId || !currentLesson || taskId == null || isBorrowed(taskId)) return
    // Held for a cross-lesson carry: the student never saw the task's workspace.
    if (crossLessonCarryFor(taskId)?.state === 'hold') return
    const task = findTaskById(currentLesson.tasks, taskId)
    if (!task || task.taskType === 'information' || isHostedActivityTask(task)) return
    if (normalizeChecks(task.check).length === 0 && !(task.tests?.length > 0)) return
    if (checkPassedRef.current) return
    const logged = Object.values(sessionRef.current?.attemptLog?.[anonymousId]?.[taskId] ?? {})
    if (logged.some((entry) => entry?.passed && !isAutoAttempt(entry))) return

    // lessonRef is the leaving task's effective lesson, so a composed lesson's module is right.
    const moduleType = currentLesson.type
    const definition = workSlotDefinition(moduleType)
    if (!definition?.checking) return
    const workValue = leavingTaskWork(moduleType, taskId, definition)
    if (workValue == null) return

    let outcome = null
    try {
      const { checking } = definition
      if (typeof checking.evaluateWithoutRun === 'function') {
        outcome = checking.evaluateWithoutRun(task, workValue)
      } else if (typeof checking.buildContext === 'function') {
        const { work: stored } = definition.workSlot.stored(workValue)
        const context =
          checking.trigger === 'change'
            ? checking.buildContext(workValue, interactionFor(moduleType))
            : checking.buildContext(stored)
        outcome = evaluateTaskWithoutRun(task, context)
      } else {
        // A 'workspace'-checked module with no evaluator: its checks can't be judged here.
        outcome = { result: NO_RUN_RESULTS.NOT_RUN, suggestion: '' }
      }
    } catch (err) {
      console.warn('Auto-check on leave failed:', err)
      outcome = { result: NO_RUN_RESULTS.NOT_RUN, suggestion: '' }
    }
    if (!outcome) return

    const submission = definition.wire.submission(definition.workSlot.stored(workValue).work)
    Promise.resolve(
      logAttempt(anonymousId, taskId, {
        submission,
        passed: false,
        suggestion: outcome.suggestion,
        auto: AUTO_CHECK_LEAVE,
        autoResult: outcome.result,
      })
    ).catch((err) => console.warn('Failed to log the auto-check on leave:', err))
  }

  // The check context for a work-slot module's latest work and interaction (read from refs, so
  // idle feedback evaluates whatever is current when its timer fires).
  function currentWorkCheckContext(moduleType) {
    return getModuleDefinition(moduleType).checking.buildContext(
      workValueFor(moduleType),
      interactionFor(moduleType)
    )
  }

  /**
   * The one change pipeline for work-slot modules. `next` is the new work (undefined for an
   * interaction-only update); `interaction` the workspace's new { currentDir, openFile }.
   * What follows the set depends on the module's `checking.trigger`:
   *
   *   'change' (filesystem, desktop): set work → persistence.saveWork → teacherLive (published
   *   by useTeacherLivePublish's effect, which tracks the work value) → no watched-only mirror
   *   (every change already writes a run) → evaluate now, with fail feedback suppressed for
   *   interaction-only re-checks → idle feedback.
   *
   *   'run' (python, turtle, arcade, electronics; checked when the code runs): set work →
   *   teacherLive now → the run record (the work with the current output / run status and the
   *   module's extras) → writeStudentCode only while this student is watched (no per-keystroke
   *   Firebase write otherwise) → idle feedback against the code.
   *
   *   'run' on the files channel (html): see handleFilesWorkChange.
   *
   *   'workspace' (scratch; the workspace checks and reports through reportRun): set work →
   *   teacherLive now → the work saved alone → writeStudentCode only while watched.
   */
  function handleWorkChange(next, options = {}) {
    const {
      moduleType = lesson?.type,
      interaction,
      suppressFailFeedback = next === undefined,
    } = options
    const definition = workSlotDefinition(moduleType)
    if (!definition) return
    if (definition.checking.trigger !== 'change') {
      if (next === undefined) return
      if (isFilesWork(definition)) {
        handleFilesWorkChange(definition, next, { changed: changedFiles(moduleType, next) })
      } else {
        handleCodeWorkChange(definition, next)
      }
      return
    }
    if (interaction !== undefined) setInteraction(moduleType, interaction)
    if (next !== undefined) {
      setWork(moduleType, next)
      persistence.saveWork(moduleType, effectiveIdentity?.anonymousId, currentTaskId, next)
    }
    evaluateAndReport(
      { moduleType, work: workValueFor(moduleType), context: currentWorkCheckContext(moduleType) },
      { suppressFailFeedback }
    )
    scheduleIdleFeedback(() => currentWorkCheckContext(moduleType))
  }

  // handleWorkChange for code-channel modules checked on Run or by their workspace (see above).
  function handleCodeWorkChange(definition, next) {
    const moduleType = definition.type
    const { trigger } = definition.checking
    // A workspace flushes its last report as it unmounts; in a composed lesson that can be
    // after the lesson has moved to another module. The report is still saved to its own task
    // (this handler's), but it never replaces the new module's work in the slot.
    if (trigger !== 'workspace' || lessonRef.current?.type === moduleType) setWork(moduleType, next)
    const { work: stored, meta } = definition.workSlot.stored(next)
    const wireCode = definition.wire.toCode(stored)
    if (canPublishTeacherLive()) publishTeacherLive({ code: wireCode })
    const actorId = effectiveIdentity?.anonymousId
    if (trigger === 'workspace') {
      // A workspace-checked module saves its work alone (Scratch: `{ state }`), and without an
      // actor reports nothing further.
      if (!actorId) return
      scratchStore.save(moduleType, stored)
    } else if (actorId && !isBorrowed(currentTaskId)) {
      persistence.saveRunRecord(moduleType, actorId, currentTaskId, stored, {
        output,
        runStatus,
        ...meta,
      })
    }
    if (identity && activeStudentViewRef.current === identity.anonymousId) {
      writeStudentCode(identity.anonymousId, wireCode)
    }
    if (trigger !== 'run') return
    // Code modules' idle feedback also sees the last run's status; a state module's (the
    // electronics circuit) sees the work alone.
    scheduleIdleFeedback(() =>
      definition.checking.buildContext(
        stored,
        definition.workSlot.kind === 'code' ? { status: runStatusRef.current } : {}
      )
    )
  }

  // The files names of `next` whose content differs from the current work (or that are new).
  function changedFiles(moduleType, next) {
    const before = new Map(workValueFor(moduleType).files.map((f) => [f.name, f.content]))
    return next.files.filter((f) => before.get(f.name) !== f.content)
  }

  /**
   * handleWorkChange for a files module (html, checked on Run): set work → teacherLive now
   * (the files map and the edited file as the active file) → save the `changed` files only (one
   * `{ content }` record each) → writeStudentFiles only while this student is watched → idle
   * feedback, limited to the checks allowed on submit (no preview has run). The preview iframe
   * is never rebuilt here — only Run (handleRun) builds it.
   */
  function handleFilesWorkChange(definition, next, { changed, editedFile = next.activeFile }) {
    const moduleType = definition.type
    const { wire } = definition
    setWork(moduleType, next)
    if (canPublishTeacherLive()) {
      publishTeacherLive({ files: wire.toFilesMap(next.files), activeFile: editedFile })
    }
    if (effectiveIdentity && !isBorrowed(currentTaskId)) {
      persistence.saveWork(moduleType, effectiveIdentity.anonymousId, currentTaskId, changed)
    }
    if (identity && session?.activeStudentView === identity.anonymousId) {
      writeStudentFiles(identity.anonymousId, wire.toFilesMap(next.files))
    }
    scheduleIdleFeedback(
      () =>
        definition.checking.buildContext(next.files, {
          output: outputRef.current,
          iframeDoc: getPreviewDoc(iframeSrc),
        }),
      { feedbackFilter: checkAllowedForSubmit }
    )
  }

  // Legacy per-module names workspaces (and sharedWorkspacePayload) call, only for the student's
  // own actions (a real edit for Ready to Code). Interaction handlers stay memoised for effects.
  function handleFsChange(newFs) {
    badgeSignals.reportUserEdit('filesystem')
    handleWorkChange(newFs, { moduleType: 'filesystem' })
  }

  function handleDesktopChange(newDesktop) {
    badgeSignals.reportUserEdit('desktop')
    handleWorkChange(newDesktop, { moduleType: 'desktop' })
  }

  const handleFsInteraction = useCallback(
    (interaction) => handleWorkChange(undefined, { moduleType: 'filesystem', interaction }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lesson, currentTaskId, teacherPresentation, phase, effectiveIdentity]
  )

  const handleDesktopInteraction = useCallback(
    (interaction) => handleWorkChange(undefined, { moduleType: 'desktop', interaction }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lesson, currentTaskId, teacherPresentation, phase, effectiveIdentity]
  )

  // ─── Reset/Complete code ───────────────────────────────────────────────────

  function handleResetCode() {
    if (inPersonalSandboxRef.current) {
      if (!window.confirm('Reset sandbox to the starter code? Your sandbox work will be lost.'))
        return
      const slotDefinition = workSlotDefinition(lesson.type)
      // A workspace-owned module's sandbox (Scratch) is its workspace's to reset.
      if (slotDefinition && !slotDefinition.workSlot.workspaceOwned) {
        restoreWork(lesson.type, slotDefinition.workSlot.sandbox(lesson))
        // As before: modules checked on Run drop their run (and html its preview); state
        // modules reset feedback.
        if (slotDefinition.checking.trigger !== 'change') {
          clearRun()
        }
        if (slotDefinition.workSlot.kind === 'state') resetCheckFeedback()
      }
      return
    }
    if (!window.confirm('Reset your code to the starter code? Your current work will be lost.'))
      return
    const task = findTaskById(lesson?.tasks, currentTaskId)
    const slotDefinition = workSlotDefinition(lesson.type)
    if (slotDefinition?.workSlot.taskReset) resetWorkToStarter(slotDefinition, task)
    // Filesystem and desktop (no workSlot.taskReset) only reset inside the personal sandbox.
  }

  // The Reset button for a work-slot module outside the personal sandbox. A workspace-owned module
  // (scratch) is pushed the starter and saves it itself; a 'state' module restores and saves it.
  // 'code' modules restore it (or, in a teacher sandbox, the teacher's code) unsaved, republish and
  // drop the run. Arcade's design resets first: handleArcadeDesignChange saves it with the old code.
  function resetWorkToStarter(definition, task) {
    const moduleType = definition.type
    const { workSlot } = definition
    if (workSlot.workspaceOwned) {
      restoreWork(moduleType, workSlot.starter(task), { stageIndex: null })
      return
    }
    if (workSlot.kind === 'state') {
      persistRestoredWork(moduleType, restoreWork(moduleType, workSlot.starter(task)))
      resetCheckFeedback()
      return
    }
    // In a teacher-started sandbox the session still points at a lesson task, but the
    // student's starting point is what the teacher sent, not that task's starter code.
    const starter =
      workSlot.teacherSandboxReset && phaseRef.current === 'sandbox'
        ? workSlot.fromStored({ work: session?.sandboxCode, meta: {} }, workSlot.sandbox(lesson))
        : workSlot.starter(task)
    const { work: starterWork, meta } = workSlot.stored(starter)
    if (Object.hasOwn(meta, 'arcadeDesign'))
      handleArcadeDesignChange(meta.arcadeDesign, { reset: phaseRef.current === 'sandbox' })
    restoreWork(moduleType, starter)
    publishUnrun(definition, starterWork)
    clearRun()
    resetCheckFeedback()
    // A tutor sandbox's Reset leaves the task's own work, and so its mark.
    if (phaseRef.current !== 'sandbox') forgetMark()
  }

  // Go Live from this screen: work put there afresh, with no run or check yet.
  function publishUnrun(definition, stored, meta = {}) {
    if (!canPublishTeacherLive()) return
    publishTeacherLive({
      ...liveWorkFields(definition, stored),
      ...meta,
      output: '',
      runStatus: null,
      checkPassed: false,
      checkAttempted: false,
    })
  }

  function handleShowCodeStage(stageIndex) {
    if (!effectiveIdentity) return
    const task = findTaskById(lesson?.tasks, currentTaskId)
    if (!task) return
    const stage = task.codeStages?.[stageIndex]
    if (!stage) return

    const slotDefinition = workSlotDefinition(lesson.type)
    const scratch = slotDefinition?.workSlot.workspaceOwned // Scratch only
    const complete = getStageRole(stage) === 'complete'
    let value = slotDefinition?.workSlot.stage(task, stageIndex)
    // Scratch: a stage with no blocks takes the task's; with none, the work is left alone.
    if (scratch) value ??= slotDefinition.workSlot[complete ? 'complete' : 'starter'](task)
    if (slotDefinition && !(scratch && !Object.keys(value ?? {}).length)) {
      // The answer is put in front of the student: a pass after it is not a real pass.
      if (scratch && complete) badgeSignals.reportCompleteShown(currentTaskId, 'show')
      const restored = restoreWork(lesson.type, value, { stageIndex })
      clearRunFor(lesson.type)
      persistRestoredWork(lesson.type, restored)
      forgetMark()
    }
    setOfferedStageIndex(stageIndex)
  }

  function handleRevealSupportStage(
    stageIndex,
    source = 'student',
    attemptNumber = checkFailCount
  ) {
    if (!effectiveIdentity) return
    const task = findTaskById(lesson?.tasks, currentTaskId)
    const stage = task?.codeStages?.[stageIndex]
    if (!stage) return
    // Support stages belong to the modules with unified code stages (all but filesystem and
    // desktop).
    if (!getModuleDefinition(lesson?.type)?.capabilities.unifiedStages) return
    if (!isRevealableStage(stage)) return

    const record = {
      taskId: currentTaskId,
      stageIndex,
      stageLabel: stage.label || `Stage ${stageIndex + 1}`,
      source,
      attemptNumber,
      revealedAt: Date.now(),
    }
    setLocalSupportStageReveals((prev) => ({
      ...prev,
      [currentTaskId]: { ...(prev[currentTaskId] ?? {}), [stageIndex]: record },
    }))
    setOfferedStageIndex((prev) => Math.max(prev, stageIndex))
    setSupportStageVisibility((prev) => ({ ...prev, [currentTaskId]: stageIndex }))
    setSupportStageOffers((prev) => ({ ...prev, [currentTaskId]: null }))
    markStagePromptAccepted()
    if (!teacherPresentation && phase === 'lesson') {
      recordSupportStageReveal?.(effectiveIdentity.anonymousId, currentTaskId, stageIndex, {
        source,
        stageLabel: record.stageLabel,
        attemptNumber: record.attemptNumber,
      })
    }
  }

  // One-off reveal of the teacher's live code on the current task ("Reveal live code to all").
  // Shown at once from local state; the supportRevealLog entry keeps it across a reload and is
  // what the teacher's views and reports read. Only while Presentation broadcasts this task, so a
  // stray command never logs a reveal of a reference the student never saw.
  function handleRevealTeacherLiveReference() {
    if (!effectiveIdentity) return
    const liveReference = sessionRef.current?.teacherLiveReference ?? session?.teacherLiveReference
    if (!liveReference?.active || liveReference.taskId !== currentTaskId) return
    const stageLabel = "Teacher's live code"
    setLocalSupportStageReveals((prev) => ({
      ...prev,
      [currentTaskId]: {
        ...(prev[currentTaskId] ?? {}),
        [TEACHER_LIVE_REVEAL_KEY]: {
          taskId: currentTaskId,
          stageIndex: TEACHER_LIVE_REVEAL_KEY,
          stageLabel,
          source: 'teacher',
          revealedAt: Date.now(),
        },
      },
    }))
    if (!teacherPresentation && phase === 'lesson') {
      recordSupportStageReveal?.(
        effectiveIdentity.anonymousId,
        currentTaskId,
        TEACHER_LIVE_REVEAL_KEY,
        { source: 'teacher', stageLabel }
      )
    }
  }

  // 'first' = the first support stage; 'support' = every support stage (never the
  // solution); 'solution' = the complete stage, falling back to every support
  // stage on a task that has no complete stage.
  function applyAutoReveal(task, mode) {
    const supportStages = getRevealableStages(task).filter(
      ({ index }) => !Object.prototype.hasOwnProperty.call(supportStageReveals, index)
    )
    const completeStage = mode === 'solution' ? getCompleteStage(task) : null
    if (completeStage) {
      recordSupportStageReveal?.(
        effectiveIdentity.anonymousId,
        currentTaskId,
        completeStage.index,
        { source: 'teacher-auto', stageLabel: completeStage.stage.label || 'Complete' }
      )
      setCompletePreviewShown('teacher')
      return
    }
    const toReveal = mode === 'first' ? getRevealableStages(task).slice(0, 1) : supportStages
    toReveal
      .filter(({ index }) => !Object.prototype.hasOwnProperty.call(supportStageReveals, index))
      .forEach(({ index }) => handleRevealSupportStage(index, 'teacher-auto', 0))
  }

  // Large pastes are flagged to the teacher, not blocked, unless copied from their own editor.
  const ownClipboardRef = useRef('')
  function handleEditorCopy(text) {
    if (text) ownClipboardRef.current = text
  }
  function handleEditorPaste(text) {
    if (phase !== 'lesson' || teacherPresentation || previewMode || inPersonalSandboxRef.current)
      return
    if (!effectiveIdentity?.anonymousId || !isFlaggablePaste(text)) return
    if (isSamePasteText(text, ownClipboardRef.current)) return
    recordStudentPaste?.(effectiveIdentity.anonymousId, currentTaskId, measurePaste(text))
  }

  function handleHtmlRuntimeError(src, errorMeta) {
    const supportAttempt = htmlSupportAttemptsRef.current.get(src)
    if (!supportAttempt) return
    supportAttempt.hasError = true
    if (!supportAttempt.errorName) supportAttempt.errorName = runErrorName(errorMeta?.message)
    if (!supportAttempt.errorMessage && errorMeta?.message) {
      supportAttempt.errorMessage = String(errorMeta.message)
    }
    // The run was already written as a success before this error arrived: correct it.
    if (supportAttempt.runWrittenFor && !supportAttempt.errorWritten) {
      supportAttempt.errorWritten = true
      writeStudentRun(supportAttempt.runWrittenFor, {
        status: 'error',
        errorText: supportAttempt.errorMessage,
      })
    }
    if (supportAttempt.outcomeApplied && supportAttempt.passed) {
      supportAttempt.passed = false
      updateSupportStageForAttempt(false)
    }
    // Keep the first error's line for this run — later errors (e.g. a second,
    // unrelated console.error) shouldn't bump the highlight around.
    if (errorMeta && htmlErrorLocation == null) {
      const location = resolveIframeErrorLocation(
        errorMeta.loadId,
        errorMeta.filename,
        errorMeta.lineno
      )
      if (location) setHtmlErrorLocation(location)
    }
  }

  function updateSupportStageForAttempt(passed) {
    const task = findTaskById(lesson?.tasks, currentTaskId)
    if (
      !task ||
      teacherPresentation ||
      inPersonalSandboxRef.current ||
      !['lesson', 'solo'].includes(phaseRef.current)
    )
      return
    // Support-stage offers belong to the progressively revealing modules (python, html).
    if (getModuleDefinition(lesson?.type)?.capabilities.stageReveal !== 'progressive') return

    if (passed) {
      setSupportStageVisibility((prev) => ({ ...prev, [currentTaskId]: null }))
      setSupportStageOffers((prev) => ({ ...prev, [currentTaskId]: null }))
      return
    }

    // Keep the existing offer available until the student either uses it or
    // succeeds. Repeated failures must not skip over an unused reference.
    if (offeredSupportStageIndex != null) return

    const nextStage = getNextRevealableStage(task, Object.keys(supportStageReveals))
    if (nextStage) {
      setSupportStageOffers((prev) => ({ ...prev, [currentTaskId]: nextStage.index }))
      return
    }

    const latestStage = getRevealableStages(task)
      .map(({ index }) => index)
      .filter((index) => Object.prototype.hasOwnProperty.call(supportStageReveals, index))
      .at(-1)
    if (latestStage != null) {
      setSupportStageVisibility((prev) => ({ ...prev, [currentTaskId]: latestStage }))
    }
  }

  function handleRevealOfferedSupportStage() {
    if (offeredSupportStageIndex == null) return
    handleRevealSupportStage(offeredSupportStageIndex)
  }

  function handlePreviewTargetedStage() {
    if (targetedStageOffer?.action !== 'preview') return
    setTargetedPreviewStageIndex(targetedStageOffer.stageIndex)
    setTargetedStageOffer(null)
    markStagePromptAccepted()
  }

  function handleAcceptTargetedStage() {
    if (!targetedStageOffer) return
    const { stageIndex } = targetedStageOffer
    setTargetedStageOffer(null)
    markStagePromptAccepted()
    setTargetedPreviewStageIndex(stageIndex)
  }

  function handleAcceptGenericNextStage(stageIndex) {
    const stage = findTaskById(lesson?.tasks, currentTaskId)?.codeStages?.[stageIndex]
    // Only a support stage is a reveal; Scratch's "Use Starter" puts that stage's work in place.
    const use =
      workSlotDefinition(lesson?.type)?.workSlot.workspaceOwned && !isRevealableStage(stage)
    ;(use ? handleShowCodeStage : handleRevealSupportStage)(stageIndex)
  }

  function handlePreviewCompleteCode() {
    // Non-destructive: reveals the complete solution read-only in the explainer
    // panel without touching the student's own editor or marking the task solved.
    setCompletePreviewShown(true)
    badgeSignals.reportCompleteShown(currentTaskId, 'preview')
  }

  function handleShowCompleteCode() {
    if (!effectiveIdentity) return
    const task = findTaskById(lesson?.tasks, currentTaskId)
    if (!task) return
    const slotDefinition = workSlotDefinition(lesson.type)
    badgeSignals.reportCompleteShown(currentTaskId, 'show')

    if (slotDefinition) {
      // The complete work (Arcade: with the complete design, like Show stage and remote reset;
      // html: the complete entry file; Scratch: no active stage).
      const restored = restoreWork(lesson.type, slotDefinition.workSlot.complete(task), {
        stageIndex: null,
      })
      clearRunFor(lesson.type)
      applyCheckFeedback(true, '', { skipLog: true })
      persistRestoredWork(lesson.type, restored)
      forgetMark()
    }
  }

  // ─── Submit (HTML / Python submit-mode) ──────────────────────────────────────

  async function handleSubmit() {
    noteSandboxRun()
    const actor = effectiveIdentity
    if (!actor) return
    const task = checkedTask()
    // A files module (html) submits its files as a filename → content map, checked against
    // their joined contents; a code module its code.
    const definition = workSlotDefinition(lesson?.type)
    const isFiles = isFilesWork(definition)
    const submittedFiles = isFiles ? storedWork(lesson.type).work : null
    const filesMap = isFiles ? definition.wire.toFilesMap(submittedFiles) : undefined
    const alreadySolved = isAlreadySolved()
    let passed,
      suggestion = ''
    if (!alreadySolved) {
      const checkContext = isFiles
        ? definition.checking.buildContext(submittedFiles)
        : buildCodeCheckContext(lesson?.type, code)
      const codeForCheck = checkContext.code
      const completionPassed = task?.check
        ? evaluateCheckWithCode(task.check, codeForCheck, checkContext)
        : false
      const evaluation = evaluateCheckWithFeedback(task, '', checkContext, { completionPassed })
      passed = task?.check ? evaluation.passed : false
      suggestion = task?.check ? evaluation.suggestion : ''
      if (task?.check) {
        applyCheckFeedback(passed, suggestion)
        updateTargetedStageOffer(task, evaluation, passed)
      }
      updateSupportStageForAttempt(!task?.check || passed)
    } else {
      passed = true
    }
    setRunStatus('submitted')
    if (canPublishTeacherLive()) {
      publishTeacherLive({
        // Only what this module has: the database refuses a write holding undefined.
        ...(isFiles ? { files: filesMap, ranAt: Date.now() } : { code, output: '' }),
        runStatus: 'submitted',
        checkPassed: passed,
        checkAttempted: !alreadySolved && !!task?.check,
        checkSuggestion: suggestion,
      })
    }
    if (isFiles) {
      persistence.saveWork(lesson.type, actor.anonymousId, currentTaskId, submittedFiles)
    } else {
      persistence.savePythonCode(actor.anonymousId, currentTaskId, {
        code,
        output: '',
        runStatus: 'submitted',
      })
    }
    if (!teacherPresentation && (phase === 'lesson' || phase === 'sandbox')) {
      await writeStudentRun(actor.anonymousId, {
        code: isFiles ? undefined : code,
        files: filesMap,
        output: isFiles ? undefined : '',
        status: 'submitted',
        checkPassed: task ? passed : undefined,
      })
    }
    if (!teacherPresentation && phase === 'lesson' && !alreadySolved && task?.check) {
      const submission = isFiles ? definition.wire.submission(submittedFiles) : code
      logAttempt(actor.anonymousId, currentTaskId, { submission, passed, suggestion })
    }
  }

  // A work-slot module's saved work for another task (mode-aware: localStorage normally,
  // in-memory in presentation/preview), e.g. for viewing an earlier task.
  function readSavedTaskWork(moduleType, taskId) {
    if (!effectiveIdentity) return null
    return persistence.readWork(moduleType, effectiveIdentity.anonymousId, taskId)?.work ?? null
  }

  // Workspace sharing captures the student's own current state. Built here rather than in the view
  // because its source, the generic work slot, only exists inside this hook.
  function buildShareSnapshot() {
    const scratchWork = storedWork('scratch').work
    return buildSharedWorkspaceSnapshot({
      lesson: lessonRef.current,
      taskId: currentTaskIdRef.current,
      code: codeRef.current,
      // What the Scratch workspace last reported ('' before any report).
      scratchCode:
        scratchWork == null ? '' : getModuleDefinition('scratch').wire.toCode(scratchWork),
      // The snapshot picks the entry for the task's module (buildSharedWorkspaceSnapshot keeps
      // its per-kind parameters, pinned by the Phase 0 share tests, and encodes them with the
      // module's wire).
      fsState: workValueFor('filesystem'),
      desktopState: workValueFor('desktop'),
      arcadeDesign: storedWork('arcade').meta.arcadeDesign,
      files: filesRef.current,
      activeFile: activeFileRef.current,
      output: outputRef.current,
      runStatus: runStatusRef.current,
    })
  }

  return {
    // State. `code`, `arcadeDesign`, `files` and `activeFile` are aliases derived from the
    // generic work slot.
    code,
    teacherCodeArrangeEdit,
    codeArrangeReset,
    // The board applied the reset: a later remount (another task, or back from an earlier one)
    // must not apply it again over the student's newer tiles.
    acknowledgeCodeArrangeReset: (at) =>
      setCodeArrangeReset((current) => (current?.at === at ? null : current)),
    // The board applied the teacher's "Edit answers" tiles: never apply them again.
    acknowledgeTeacherCodeArrangeEdit: (at) =>
      setTeacherCodeArrangeEdit((current) => (current?.at === at ? null : current)),
    teacherAnswerNoticeAt,
    remoteRunToken,
    acknowledgeRemoteRun: (token) =>
      setRemoteRunToken((current) => (current === token ? null : current)),
    arcadeDesign: storedWork('arcade', renderedWorkFor('arcade')).meta.arcadeDesign,
    files,
    activeFile,
    output,
    runStatus,
    turtleResult,
    stageResult,
    variablesPanel,
    predictRunLock,
    // "Bring back my last code": { back, swap } or null (LastCodeLine).
    lastCode,
    running,
    runningTests,
    testResults,
    pyodideStatus,
    // "Python fell asleep" (R3): Reload saves the code and reloads; pythonReloadRestoresCode says
    // whether that brings this task's code back (the prompt says "Your code is safe" only then);
    // setScreenError(boundary, active) is how a RenderErrorBoundary tells the tutor.
    reloadAfterPythonStuck,
    pythonReloadRestoresCode,
    // Python really stuck (not a plain load error): only then does Run wait for the Reload.
    pythonStuck,
    setScreenError,
    iframeSrc,
    teacherLiveIframeSrc,
    handleEditorCopy,
    handleEditorPaste,
    htmlPreviewCollapsed,
    setHtmlPreviewCollapsed,
    publishOutputCollapsed,
    // HTML Inspector: liveInspector, publishInspector, recordInspectorUse (useHtmlInspectorLive).
    ...htmlInspector,
    // Scratch slow-mo: recordSlowMoUse (useSlowMoLog).
    ...slowMoLog,
    // Editor scrubbing: scrubPreview(code, fileName?, { notify }?), settleScrubPreview and
    // scrubReplayAnswers (useScrubPreview), recordScrub({ kind }) (useScrubLog), and
    // handleScrubCommit({ kind }) for the editor's onScrubCommit (the count and the checks).
    ...scrubPreview,
    ...scrubLog,
    handleScrubCommit,
    // scrub.afterPass (useScrubAfterPass): scrubHeld while the values wait for the first pass;
    // scrubJustOpened for the "Now make it yours" cue.
    scrubHeld: scrubAfterPass.held,
    scrubJustOpened: scrubAfterPass.justOpened,
    inputPrompt,
    teacherHint,
    checkPassed,
    checkAttempted,
    checkSuggestion,
    repeatedSuggestionCount,
    checkFailCount,
    stagePromptAccepted,
    offeredStageIndex,
    completePreviewShown,
    supportStageReveals,
    activeSupportStageIndex,
    offeredSupportStageIndex,
    teacherLiveReferenceActive,
    teacherLiveReferencePinned,
    targetedStageOffer,
    targetedPreviewStageIndex,
    // A workspace-owned module's (Scratch's) pushed work, under its old names.
    scratchSandboxProject: sandboxPushedWork,
    scratchExternalState: pushedWork,
    scratchWork: renderedWorkFor('scratch'),
    scratchActiveStageIndex: pushedStageIndex,
    // Generic work slot, and the per-module names the workspaces read (thin aliases).
    work,
    fsState: renderedWorkFor('filesystem'),
    fsInteraction: interactions.filesystem ?? DEFAULT_INTERACTION,
    desktopState: renderedWorkFor('desktop'),
    desktopInteraction: interactions.desktop ?? DEFAULT_INTERACTION,
    editorSelection,
    editorActivity,
    inPersonalSandbox,
    teacherHighlights,
    dismissHighlight,
    tileHighlights,
    dismissTileHighlights,
    typingHistory,
    errorLine,
    htmlErrorLocation,
    // Refs
    iframeRef,
    // Event handlers
    handleRun,
    handleStop,
    handleRunTests,
    handleSubmit,
    handleCodeChange,
    handleArcadeDesignChange,
    handleWorkspaceRun,
    // Arcade's name for handleWorkspaceRun ("Run game").
    handleArcadeRun: handleWorkspaceRun,
    handleWorkspaceRunError,
    handleArcadeRunError: handleWorkspaceRunError,
    handleFileChange,
    handleFileTabChange,
    handleEditorSelection,
    handleEditorActivity,
    handleScratchActivity,
    handleScratchSpriteState,
    handleScratchCursor,
    handleScratchBlockDrag,
    handleCodeArrangeSlotsChange,
    handleCodeArrangeDragCursor,
    recordCodeArrangeTileMiss,
    handleScratchChange,
    readTeacherSandboxWork: () => scratchStore.readSandbox(),
    memorySandbox,
    consumePushedWork: (sandbox) => {
      if (sandbox) return setSandboxPushedWork(null)
      if (heldCompleteTaskRef.current === currentTaskId)
        badgeSignals.reportCompleteShown(currentTaskId, 'teacherReset')
      heldCompleteTaskRef.current = null
      setPushedWork(null)
    },
    handleScratchCheck,
    reportRun,
    handleWorkChange,
    handleFsChange,
    handleFsInteraction,
    handleDesktopChange,
    handleDesktopInteraction,
    handleInputSubmit,
    handleInputChange,
    handleHtmlRuntimeError,
    handleResetCode,
    handleShowCodeStage,
    handleRevealSupportStage,
    handleRevealOfferedSupportStage,
    handlePreviewTargetedStage,
    handleAcceptTargetedStage,
    handleAcceptGenericNextStage,
    handlePreviewCompleteCode,
    handleShowCompleteCode,
    handleEnterPersonalSandbox,
    handleLeavePersonalSandbox,
    // Mode-aware task-save readers (localStorage normally, in-memory in presentation/preview)
    readSavedTaskCode: (taskId) =>
      effectiveIdentity ? persistence.readSavedCode(effectiveIdentity.anonymousId, taskId) : null,
    readSavedTaskFile: (taskId, filename) =>
      effectiveIdentity
        ? persistence.readSavedFile(effectiveIdentity.anonymousId, taskId, filename)
        : null,
    readSavedTaskWork,
    readSavedTaskFs: (taskId) => readSavedTaskWork('filesystem', taskId),
    readSavedTaskDesktop: (taskId) => readSavedTaskWork('desktop', taskId),
    // Generic per-task auxiliary storage (mode-aware, same key format as
    // readSavedTaskFile/saveHtmlFile). Used by task types that need to persist
    // something alongside their code that isn't itself a code file — for
    // example the code_arrange task type's tile-to-slot arrangement.
    saveTaskAuxFile: (taskId, filename, content) => {
      if (!effectiveIdentity) return
      persistence.saveHtmlFile(effectiveIdentity.anonymousId, taskId, filename, content)
    },
    recordCarryFallback,
    // Cross-lesson carry for the class's current task ({ state, work, taskId, sourceLabel }):
    // LessonTaskContent holds on 'hold'; Scratch's workspace reads it via crossLessonCarryFor.
    crossLessonCarry,
    crossLessonCarryFor,
    // Coordination helpers (called by StudentView)
    newestCodeTaskId,
    saveCurrentWork: saveCurrentWorkSnapshot,
    autoCheckOnLeave,
    resetForTaskChange,
    exitPersonalSandbox,
    currentTeacherLivePayload,
    buildShareSnapshot,
    // Activity and quiz task state and handlers (null definition on other tasks).
    activity,
    canPublishTeacherLive,
    publishTeacherLive,
    updateTeacherLiveFn: updateTeacherLive,
    setTeacherLiveFn: setTeacherLive,
    // Live badge signal reporters (useStudentBadgeSignals), for StudentView's work-area
    // keydown listener, topic opens and the BadgeSignalsContext.
    badgeSignals,
    // Session report typing measures (useStudentTypingStats): `reportTyping` goes on the
    // BadgeSignalsContext for the shared CodeEditor.
    typingStats,
  }
}
