import React, { useEffect, useState, useRef, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { flushPendingWork } from '../../shared/flushPendingWork'
import { useLatestRef } from '../hooks/useLatestRef'
import { doc, getDoc } from 'firebase/firestore'
import { firestore } from '../../shared/firebase'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import { useSession } from '../hooks/useSession'
import { restoreLiveView } from '../hooks/useLiveViewReconnect'
import { defaultShowItView } from '../../shared/showIt'
import {
  findTaskById,
  flattenTasks,
  filterTasksByMode,
  getTaskPriority,
} from '../../shared/taskUtils'
import {
  applyLessonOverride,
  publishLessonTasks,
  saveSessionReport,
} from '../../shared/lessonService'
import { prepareClassroomLesson } from '../studentTaskContent'
import { listJoiningStudents } from '../joiningStudents'
import { buildSessionReport } from '../../shared/lessonReport'
import { saveAfterClassFeedback } from '../afterClassFeedback'
import TeacherFeedbackModal from '../components/TeacherFeedbackModal'
import LessonNotFound from '../components/LessonNotFound'
import AfterClassFeedbackModal from '../components/AfterClassFeedbackModal'
import { decodeLessonFromFirestore } from '../../shared/lessonBlocksCodec'
import EditLessonModal from '../components/EditLessonModal'
import TopBar from '../components/TopBar'
import TaskNavigator from '../components/TaskNavigator'
import ExplainerPanel from '../components/ExplainerPanel'
import TaskSlideTransition from '../components/TaskSlideTransition'
import { usePreloadNeighbourImages } from '../../shared/preloadImages'
import StudentGrid from '../components/StudentGrid'
import TeacherTimers from '../components/TeacherTimers'
import ClassCountdownEndedStrip from '../components/ClassCountdownEndedStrip'
import { MINUTE_MS } from '../../shared/classCountdown'
import { nextClassTaskId } from '../../shared/classNavigation'
import { getActivePoll } from '../../shared/classPolls'
import TeacherSessionControls from '../components/TeacherSessionControls'
import { APP_VERSION } from '../../shared/healthBeacon'
import TeacherPreviewBanner from '../components/TeacherPreviewBanner'
import TeacherSandboxBanner from '../components/TeacherSandboxBanner'
import TeacherEndSessionModal from '../components/TeacherEndSessionModal'
import TeacherReportModal from '../components/TeacherReportModal'
import { buildNamedBadgeRows } from '../../badges/namedBadgeExport'
import TeacherReportsPanel from '../components/TeacherReportsPanel'
import CheckConditionsPanel from './teacher/CheckConditionsPanel'
import SideQuestsPanel from './teacher/SideQuestsPanel'
import TaskRatingPanel from './teacher/TaskRatingPanel'
import BadgeSuggestionsPanel from './teacher/BadgeSuggestionsPanel'
import TeacherEditorPanel from './teacher/TeacherEditorPanel'
import TeacherAnswerCard from './teacher/TeacherAnswerCard'
import { answerTabFor, teacherAnswerKind } from './teacher/teacherAnswer'
import { cloneFiles } from '../../shared/workspaceData'
import {
  cloneSandboxWork,
  hasSandboxWork,
  initialSandboxWorkByKind,
  onSandboxFilesChannel,
  readSessionSandboxWork,
  restoreSandboxWork,
  sandboxCodeFor,
  sandboxStarterWork,
  sandboxWireFields,
  sandboxWorkKind,
  taskStarterWork,
} from '../teacherSandboxWork'
import {
  hasSandbox,
  getEffectiveLessonForModule,
  getEffectiveLessonForTask,
  getLessonModules,
  getSandboxModules,
  getTaskModuleId,
  isCodeTask,
  isComposedLesson,
} from '../../shared/composedLesson'
import {
  allowsStudentBroadcast,
  getTaskActivity,
  isHostedActivityTask,
} from '../../activities/registry.pure.js'
import { useTopicLibrary } from '../../shared/topicLibrary'
import { buildStudentLivePayload } from '../teacherLivePayload'
import { buildDashboardLivePayload } from '../dashboardLivePayload'
import TeacherGoLiveControl from './teacher/TeacherGoLiveControl'
import { getModuleDefinition } from '../../modules/definitions'
import { sandboxModuleLabel } from './teacher/sandboxModuleLabel'
import PaneFocusDropdown from '../components/student-modal/PaneFocusDropdown'
import DropdownMenu from '../components/student-modal/DropdownMenu'
import ControlHighlightDropdown from '../components/student-modal/ControlHighlightMenu'
import { highlightScopeForTask } from '../../shared/controlHighlight'
import OpenedShare from './teacher/OpenedShare'
import DeckLink from '../deck/DeckLink'
import { describeShareError } from '../sharedWorkspacePayload'
import { useSandboxArchiveSnapshots } from '../hooks/useSandboxArchiveSnapshots'
import { useBadgeAutoAward, useBadgeSuggestions } from '../hooks/useBadgeSuggestions'
import { useBadgesAfterEnd } from '../hooks/useBadgesAfterEnd'
import { useBadgeCatalogue } from '../hooks/useBadgeCatalogue'
import { firstViewKey } from '../../shared/motion'
import { usePeerHelp } from '../hooks/usePeerHelp'
import TeacherPeerHelpMenu from '../components/peerHelp/TeacherPeerHelpMenu'
import TeacherPeerHelpAlertBanner from '../components/peerHelp/TeacherPeerHelpAlertBanner'
import MatchStudentsDialog from '../components/roster/MatchStudentsDialog'
import MustSeeSkipDialog from '../components/MustSeeSkipDialog'
import { findSkippedMustSeeTask } from '../../shared/mustSee'
import { useClassList, useClassRoster } from '../hooks/useClassRoster'
import { useRosterWorkSaver } from '../hooks/useRosterWorkSaver'
import { useTypingHistory } from '../hooks/useTypingHistory'
import { useCarryInboxWriter } from '../hooks/useCarryInboxWriter'
import { carryStarterUpdates, carryWaitingStudentIds } from '../../shared/roster/crossLessonCarry'
import { applyCarryStarter } from '../../shared/roster/crossLessonCarryService'
import {
  activeRosterMatches,
  resolveSessionClass,
  summariseRosterStatus,
} from '../../shared/roster/rosterModel'
import {
  addRosterEntry,
  matchStudent,
  setSessionClass,
  unmatchStudent,
} from '../../shared/roster/rosterService'
import { hasExporter, loadExporters } from '../../shared/exportWork/exporters.js'
import { exportableTasks } from '../../shared/exportWork/collect.js'
import { shareUrl } from '../../shared/exportWork/shareLink.js'
import { useTeacherPresence } from '../hooks/useTeacherPresence'
import { useTutorRoom } from '../hooks/useTutorRoom'
import { usePanelSession, useRobloxClass } from '../hooks/useRobloxClass'
import { robloxTaskLine } from '../robloxRows'
import { ClassCodeCard, ClassCodeChip } from '../components/roblox/ClassCode'
import { createShareLink } from '../../shared/exportWork/shareService.js'
import {
  SESSION_SHARE_TIMEOUT_MS,
  makeSessionShareLinks,
  withTimeout,
} from '../../shared/exportWork/sessionShareLinks.js'

// On a Roblox task the work is in Roblox Studio, so the students panel leaves off the tools that
// act on work or a tab on the website (the rest are hidden one by one below). Hints stay for the
// children on the website; StudentGrid leaves them off the panel children.
const NOT_ON_ROBLOX_TASK = {
  onNudgeStudent: undefined,
  onNudgeAway: undefined,
  onShowIt: undefined,
  onRequestFullscreenAll: undefined,
  onRequestFullscreenStudent: undefined,
  classControls: null,
}

function canRecordAdvanceOverride(task) {
  if (!task || task.taskType === 'information') return false
  // An activity that is never marked (a confidence rating, an unmarked short answer, the
  // unknown-activity fallback) has nothing to advance past.
  const activity = getTaskActivity(task)
  if (activity && (activity.completion === 'none' || !activity.isGraded(task))) return false
  return true
}

// Where ← / → / Escape belong to something else, not the task preview: fields and editors,
// controls that use the arrow keys (tabs, sliders, menus, lists, radio groups), the Blockly /
// Scratch workspace, and dialogs.
const PREVIEW_KEY_OWNERS = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '.cm-editor',
  '[role="dialog"]',
  '[role="tab"]',
  '[role="tablist"]',
  '[role="slider"]',
  '[role="spinbutton"]',
  '[role="menu"]',
  '[role="menubar"]',
  '[role="menuitem"]',
  '[role="menuitemradio"]',
  '[role="menuitemcheckbox"]',
  '[role="listbox"]',
  '[role="option"]',
  '[role="radiogroup"]',
  '[role="radio"]',
  '[role="tree"]',
  '[role="grid"]',
  '.scratch-workspace',
  '.injectionDiv',
  '.blocklySvg',
  '.blocklyWidgetDiv',
  '.blocklyDropDownDiv',
].join(', ')

// Anything open that Escape should close first (and that the arrows should not reach past).
const OPEN_LAYERS =
  '[aria-modal="true"], [role="dialog"], [role="menu"], [role="listbox"], .ui-popover'

// A pane the arrow keys scroll sideways.
function scrollsSideways(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth) {
      const overflowX = window.getComputedStyle(node).overflowX
      if (overflowX === 'auto' || overflowX === 'scroll') return true
    }
  }
  return false
}

function previewKeyOwnedElsewhere(event) {
  const target = event.target
  if (target instanceof Element) {
    if (target.closest(PREVIEW_KEY_OWNERS)) return true
    if (event.key !== 'Escape' && scrollsSideways(target)) return true
  }
  return !!document.querySelector(OPEN_LAYERS)
}

const studentsOf = (session) =>
  Object.entries(session?.students ?? {}).map(([id, s]) => ({ ...s, anonymousId: id }))

export default function TeacherView({ lessonId, sessionKey: sessionKeyProp }) {
  // The Realtime Database key of this tutor's live class (src/shared/sessionKey.js); the lesson
  // id when the tutor has no handle. Lesson content, reports and feedback stay on `lessonId`.
  const sessionKey = sessionKeyProp ?? lessonId
  const navigate = useNavigate()
  const { user, role, handle } = useAuth()
  const {
    session: liveSession,
    loading,
    connected,
    createSessionIfAbsent,
    restartSession,
    startSession,
    endSession,
    setTaskId,
    enterSandbox,
    exitSandbox,
    pushSandboxCode,
    pushSandboxFiles,
    pushSandboxExplainer,
    pushLessonOverride,
    clearLessonOverride,
    setPaused,
    requestFullscreenForAll,
    requestFullscreenForStudent,
    nudgeStudent,
    sendThumbsUp,
    showResponse,
    hideResponse,
    setShownResponseName,
    nudgeAwayStudents,
    admitJoiningStudent,
    setAutoRevealStage,
    setSkipOptionalTasks,
    setActiveStudentView,
    setTeacherLive,
    updateTeacherLive,
    renameStudent,
    removeStudent,
    pushResetToStudent,
    pushTeacherAnswerEdit,
    pushTeacherTileHighlight,
    removeTeacherTileHighlights,
    clearTeacherTileHighlights,
    pushRemoteRun,
    overrideStudentCheck,
    recordClassAdvanceOverrides,
    dismissHelp,
    readPendingShare,
    approveWorkspaceShare,
    declineWorkspaceShare,
    requestShareSnapshot,
    removeSharedWorkspace,
    removeAllSharedWorkspaces,
    readSharedWorkspace,
    sendToTopic,
    sendMessageToStudent,
    sendHintToStudent,
    updateVideoCallLink,
    sendVideoCallLink,
    broadcastVideoCallLink,
    serverTimeOffset,
    startClassCountdown,
    addClassCountdownTime,
    clearClassCountdown,
    launchPoll,
    closePoll,
    setPollShowResults,
    dismissPoll,
    startShowIt,
    stopShowIt,
    setShowItView,
    requestTeacherEdit,
    pushTeacherLiveCode,
    commitTeacherEdit,
    cancelTeacherEdit,
    requestTeacherStage,
    clearTeacherStage,
    pushTeacherHighlight,
    removeTeacherHighlight,
    recordSupportStageReveal,
    setTaskRating,
    setTeacherLiveReferenceForStudent,
    setTeacherLiveReferenceForClass,
    pushTeacherPaneCommand,
    setCopyCodeOverride,
    pushClassPaneCommand,
    pushClassControlHighlight,
    clearClassControlHighlight,
    pushTeacherControlHighlight,
    archiveSandboxStudentSnapshot,
    readSessionArchive,
    decideBadge,
    revokeBadge,
    setBadgeSettings,
  } = useSession(sessionKey)
  const { session, webSession } = usePanelSession(liveSession, serverTimeOffset)
  // This tab is on the open session, so a tab that crashes leaves it marked stale, not open.
  useTeacherPresence(sessionKey, {
    open: !!session && session.state !== 'ended',
    connected,
    sessionKey: session?.createdAt ?? null,
  })
  // The tutor's permanent class link (/room/<handle>) points at this lesson while it is live.
  useTutorRoom({ handle, lessonId, sessionKey, state: session?.state })
  // Peer help: every request in the lesson, the review queue and the teacher's switches.
  const peerHelp = usePeerHelp({ lessonId: sessionKey, session, role: 'teacher' })

  // While the class is in the teacher sandbox, each student's latest sandbox run is copied into
  // the session archive for the report (the sandbox is no longer thrown away).
  useSandboxArchiveSnapshots({ session, archiveSandboxStudentSnapshot })

  const [baseLesson, setBaseLesson] = useState(null)
  // The authored lesson (with any session override) is what the Edit Lesson modal edits and
  // saves; everything else uses the classroom copy with line-hint markers stripped.
  const authoredLesson = useMemo(
    () => applyLessonOverride(baseLesson, session?.lessonOverrideTasks),
    [baseLesson, session?.lessonOverrideTasks]
  )
  const lesson = useMemo(() => prepareClassroomLesson(authoredLesson), [authoredLesson])
  const roblox = useRobloxClass({
    lesson,
    lessonId,
    sessionKey,
    session,
    uid: user?.uid,
    serverTimeOffset,
  })
  const [lessonLoading, setLessonLoading] = useState(true)
  const { topics } = useTopicLibrary(isComposedLesson(lesson) ? null : lesson?.type, !!lesson)
  // Live badge suggestions, recomputed from the session (never stored), and the tutor's
  // auto-award toggle. The suggestions panel and card counts read `badgeSuggestions`.
  // Those still waiting at End Session stay in the panel (useBadgesAfterEnd).
  const badgeClass = useBadgesAfterEnd({
    lessonId,
    session: webSession,
    lesson,
    peerHelp: peerHelp.allPeerHelp,
  })
  const badgeSuggestions = useBadgeSuggestions({
    session: badgeClass.session,
    lesson: badgeClass.lesson,
    topics,
    peerHelp: badgeClass.peerHelp,
  })
  useBadgeAutoAward({
    suggestions: badgeSuggestions.suggestions,
    settings: session?.badgeSettings,
    sessionKey: session?.createdAt,
    decideBadge,
  })
  // The Admin badge catalogue (manual-only badges), read once: the picker, cards, Badge Summary
  // wall and report resolve catalogue badge ids through it.
  const catalogueBadges = useBadgeCatalogue(!!user)
  // Class roster (Ryan, 2026-10-14): the session's class (a fork's own class, else the tutor's
  // pick for this session), its roster, the tutor's hand-made matches, and the tutor-side saver
  // that keeps each matched student's last Run / submission on their roster entry.
  const sessionClass = useMemo(
    () => resolveSessionClass(lesson, session),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lesson?.fork?.classId, session?.classId, session?.classChosenAt]
  )
  const { roster, loading: rosterLoading } = useClassRoster(sessionClass.classId)
  const classList = useClassList(!!lesson && sessionClass.source !== 'fork')
  const rosterMatches = useMemo(
    () => activeRosterMatches(session?.rosterMatches, roster),
    [session?.rosterMatches, roster]
  )
  // Tutor-only badge export with names (src/badges/namedBadgeExport.js): roster name per matched
  // student. Built in this browser and only downloaded; the saved report stays anonymous.
  const rosterNames = useMemo(() => {
    const byId = new Map((roster ?? []).map((entry) => [entry.id, entry.displayName]))
    return Object.fromEntries(
      Object.entries(rosterMatches).map(([anonymousId, rosterId]) => [
        anonymousId,
        byId.get(rosterId),
      ])
    )
  }, [roster, rosterMatches])
  const namedBadgeRows = () =>
    buildNamedBadgeRows({ session, lesson, rosterNames, catalogueBadges })
  useRosterWorkSaver({
    session,
    lesson,
    lessonId,
    classId: sessionClass.classId,
    matches: rosterMatches,
  })
  // Typing history (src/shared/typingHistory.js): saves matched students' keyboard scores to
  // their roster entry and pushes their last / best scores back to them.
  const typingEntriesByStudent = useTypingHistory({
    session,
    lesson,
    lessonId,
    sessionKey,
    classId: sessionClass.classId,
    matches: rosterMatches,
  })
  // Cross-lesson carry (carryCodeFromLesson / carryBlocksFromLesson): fills each matched
  // student's carry inbox from their saved work, so their held task can open.
  useCarryInboxWriter({
    session,
    lesson,
    lessonId: sessionKey,
    classId: sessionClass.classId,
    matches: rosterMatches,
    by: user?.uid ?? null,
  })
  const [showMatchDialog, setShowMatchDialog] = useState(false)
  // The Badge Summary task's class wall, on the teacher's screen.
  const teacherBadgeWall = useMemo(
    () => ({
      decisions: session?.badges ?? {},
      students: session?.students ?? {},
      variant: 'teacher',
      catalogueBadges,
      pendingCount: badgeSuggestions.suggestions.length,
    }),
    [session?.badges, session?.students, catalogueBadges, badgeSuggestions.suggestions.length]
  )
  // The suggestions panel's open state lives here so the grid's 🏅 Suggestions button can open
  // and focus it (bumping badgePanelFocus).
  const [badgePanelOpen, setBadgePanelOpen] = useState(false)
  const [badgePanelFocus, setBadgePanelFocus] = useState(0)
  const [badgeAnnounceOff, setBadgeAnnounceOff] = useState(() => new Set())
  const [lessonError, setLessonError] = useState(false)
  const [currentTaskId, setCurrentTaskId] = useState(1)
  // previewTaskId: non-null while the teacher is previewing a task locally without moving students
  const [previewTaskId, setPreviewTaskId] = useState(null)
  const [showEndModal, setShowEndModal] = useState(false)
  const [mustSeePrompt, setMustSeePrompt] = useState(null)
  const [showProblemModal, setShowProblemModal] = useState(false)
  const [goHomeReport, setGoHomeReport] = useState(null)
  const [showEditLessonModal, setShowEditLessonModal] = useState(false)
  const [lastReport, setLastReport] = useState(null)
  const [lastNamedBadgeRows, setLastNamedBadgeRows] = useState([])
  const [showReportsPanel, setShowReportsPanel] = useState(false)
  // The teacher-sandbox archive for the in-progress report, read once each time the Reports
  // panel opens during a session (null until it loads; the preview leaves the sandbox out).
  const [liveReportArchive, setLiveReportArchive] = useState(null)
  const liveReportOpen =
    showReportsPanel && (session?.state === 'active' || session?.state === 'sandbox')
  useEffect(() => {
    if (!liveReportOpen) return undefined
    let cancelled = false
    setLiveReportArchive(null)
    readSessionArchive()
      .then((archive) => {
        if (!cancelled) setLiveReportArchive(archive)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // Read once per opening; readSessionArchive changes identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveReportOpen])
  // The teacher's own read-only look at an approved share — same gallery students get,
  // opened from TeacherSessionControls' "Shared work" dropdown.
  const [openTeacherShare, setOpenTeacherShare] = useState(null)
  const [teacherShareError, setTeacherShareError] = useState(null)
  const [leftCollapsed, setLeftCollapsed] = useState(() => window.innerWidth < 860)
  const [rightCollapsed, setRightCollapsed] = useState(() => window.innerWidth < 1100)
  // { studentId, at }: the side-quest panel asking the student grid to open that student's
  // side-quest in their StudentModal.
  const [openSideQuestRequest, setOpenSideQuestRequest] = useState(null)
  const [openStudentRequest, setOpenStudentRequest] = useState(null) // Class health chip's Open
  // The work the teacher's editor shows, one value per sandbox kind
  // (`capabilities.sandboxState`: 'code', 'blocks', 'fs', 'desktop', 'files'), each in the
  // module's stored-work form — see ../teacherSandboxWork.js.
  const [workByKind, setWorkByKind] = useState(initialSandboxWorkByKind)
  const workByKindRef = useLatestRef(workByKind)
  const [sandboxStaging, setSandboxStaging] = useState(false)
  const [teacherCodeTab, setTeacherCodeTab] = useState('starter')
  // A quiz's or activity's Answer / Question only toggle (code tasks use teacherCodeTab).
  const [answerShown, setAnswerShown] = useState(true)
  const [sandboxModuleId, setSandboxModuleId] = useState(null)
  // The teacher's sandbox work per kind, kept across staging, going live and leaving (absent =
  // none yet).
  const sandboxDraftRef = useRef({})
  const presentationWindowRef = useRef(null)

  // Load lesson from Firestore
  useEffect(() => {
    let cancelled = false
    getDoc(doc(firestore, 'lessons', lessonId))
      .then((snap) => {
        if (cancelled) return
        if (snap.exists()) setBaseLesson(decodeLessonFromFirestore(snap.data()))
        setLessonLoading(false)
      })
      .catch(() => {
        if (!cancelled) {
          setLessonError(true)
          setLessonLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [lessonId])

  // Create a session only if none has a state — don't auto-restart an ended session
  useEffect(() => {
    if (loading || !lesson) return
    if (!session?.state) createSessionIfAbsent()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, lesson])

  useEffect(() => {
    if (!session?.currentTaskId || sandboxStaging) return
    if (session.currentTaskId !== currentTaskId) {
      setCurrentTaskId(session.currentTaskId)
    }
  }, [session?.currentTaskId, currentTaskId, sandboxStaging])

  useEffect(() => {
    function onResize() {
      if (window.innerWidth < 860) setLeftCollapsed(true)
      if (window.innerWidth < 1100) setRightCollapsed(true)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function loadCurrentTaskContent(taskId) {
    if (!lesson) return
    const task = flattenTasks(lesson?.tasks ?? []).find((t) => t.id === taskId)
    if (!task) return
    const taskLesson = getEffectiveLessonForTask(lesson, task)
    // The displayed task's Starter-tab work, in its module's sandbox kind: workSlot.teacherStarter
    // (electronics shows `starterCircuit`, not a starter stage's circuit).
    if (task.taskType === 'information' || isHostedActivityTask(task)) {
      setKindWork({ code: '', files: [], blocks: null })
    } else {
      const definition = getModuleDefinition(taskLesson.type)
      setKindWork({ [sandboxWorkKind(definition)]: taskStarterWork(definition, task) })
    }
  }

  function setKindWork(updates) {
    setWorkByKind((prev) => ({ ...prev, ...updates }))
  }

  // The sandbox module's effective lesson, definition and work kind. A composed lesson resolves
  // the module (getEffectiveLessonForModule), never the raw lesson type.
  function sandboxDefinitionFor(moduleId) {
    const activeSandboxLesson = getEffectiveLessonForModule(lesson, moduleId) ?? lesson
    const definition = getModuleDefinition(activeSandboxLesson.type)
    return { activeSandboxLesson, definition, kind: sandboxWorkKind(definition) }
  }

  // Load task content when displayed task changes (preview or session task)
  useEffect(() => {
    if (sandboxStaging || session?.state === 'sandbox') return
    loadCurrentTaskContent(previewTaskId ?? currentTaskId)
  }, [currentTaskId, previewTaskId, lesson, sandboxStaging, session?.state])

  // Restore sandbox state when teacher opens/reloads while sandbox is live.
  // Also used when entering sandbox — see applySandboxStarterState() below.
  function applySandboxStarterState(moduleId = sandboxModuleId) {
    const task = flattenTasks(lesson?.tasks ?? []).find((t) => t.id === currentTaskId)
    const resolvedModuleId =
      moduleId ?? getTaskModuleId(lesson, task) ?? getLessonModules(lesson)[0]?.id ?? null
    const { activeSandboxLesson, definition, kind } = sandboxDefinitionFor(resolvedModuleId)
    // The teacher's draft, else the live session's work, else the configured starter.
    const work =
      [sandboxDraftRef.current[kind], readSessionSandboxWork(definition, session)].find(
        (candidate) => hasSandboxWork(definition, candidate)
      ) ?? sandboxStarterWork(definition, activeSandboxLesson, task)
    setKindWork({ [kind]: restoreSandboxWork(definition, work) })
  }

  useEffect(() => {
    if (!lesson || sandboxStaging || session?.state !== 'sandbox') return
    applySandboxStarterState()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lesson,
    sandboxStaging,
    session?.state,
    session?.sandboxCodePushedAt,
    session?.sandboxFilesUpdatedAt,
  ])

  // The Answer panel shows the answer first: a code task opens on its model answer (the
  // Complete tab or complete stage), a quiz or activity on its answer, whenever the displayed
  // task changes. The sandbox has no answer: entering it goes back to the starter tab (the
  // tutor's own sandbox work).
  const displayAnswerTab = (() => {
    const shown = flattenTasks(lesson?.tasks ?? []).find(
      (t) => t.id === (previewTaskId ?? currentTaskId)
    )
    if (!shown) return null
    return answerTabFor(getModuleDefinition(getEffectiveLessonForTask(lesson, shown)?.type), shown)
  })()
  const inSandboxForTab = session?.state === 'sandbox' || sandboxStaging
  useEffect(() => {
    setTeacherCodeTab(inSandboxForTab ? 'starter' : (displayAnswerTab ?? 'starter'))
    setAnswerShown(true)
  }, [currentTaskId, previewTaskId, displayAnswerTab, inSandboxForTab])

  // Fall back off the Live tab if Presentation View's broadcast for the displayed task ends
  // (window closed, task changed there, etc.) — the tab itself disappears once this happens,
  // so staying on 'live' would otherwise leave the editor showing a stale/empty snapshot.
  useEffect(() => {
    if (teacherCodeTab !== 'live') return
    const displayedTaskId = previewTaskId ?? currentTaskId
    const stillLive =
      session?.teacherLiveReference?.active &&
      session.teacherLiveReference.taskId === displayedTaskId
    if (!stillLive) setTeacherCodeTab('starter')
  }, [
    teacherCodeTab,
    previewTaskId,
    currentTaskId,
    session?.teacherLiveReference?.active,
    session?.teacherLiveReference?.taskId,
  ])

  // Moves the class to `taskId`. Returns true when it moved, false when it stopped to ask about
  // a must-see task; `onMoved` runs once the class has moved (straight away, or after the
  // tutor answers the must-see prompt with Go to it / Skip anyway).
  async function handleTaskChange(taskId, { skipMustSeeCheck = false, onMoved = null } = {}) {
    const leavingTaskId = session?.currentTaskId ?? currentTaskId
    if (!skipMustSeeCheck) {
      // Moving the class past a must-see task it hasn't been on: ask first (src/shared/mustSee.js).
      const skipped = findSkippedMustSeeTask(
        flatTasks,
        leavingTaskId,
        taskId,
        session?.taskStartTimes
      )
      if (skipped) {
        setMustSeePrompt({ targetTaskId: taskId, task: skipped, onMoved })
        return false
      }
    }
    const leavingTask = flatTasks.find((t) => t.id === leavingTaskId)
    if (
      session?.state === 'active' &&
      taskId !== leavingTaskId &&
      canRecordAdvanceOverride(leavingTask)
    ) {
      await recordClassAdvanceOverrides(leavingTaskId)
    }
    setPreviewTaskId(null)
    setCurrentTaskId(taskId)
    // A Go Live from this dashboard follows the class to the new task; any other live ends.
    if (session?.teacherLive?.active && session.teacherLive.publisher === 'dashboard') {
      await updateTeacherLive(dashboardLivePayloadFor(taskId, session.teacherLive.layout))
    } else {
      await setTeacherLive(null)
    }
    await setTaskId(taskId)
    if (onMoved) await onMoved()
    return true
  }

  // Preview a task locally without moving students
  function handlePreviewTask(taskId) {
    if (taskId === currentTaskId) {
      setPreviewTaskId(null)
    } else {
      setPreviewTaskId(taskId)
    }
  }

  // The task list has no Prev / Next (calm teacher view): ← and → step the preview through the
  // tasks without moving the class, Escape goes back to the class's task. Ignored while typing,
  // in the sandbox, on anything that uses the arrow keys itself (tabs, sliders, menus, the
  // block workspace, a scrolling pane), and while a dialog, menu or popover is open (Escape
  // closes that first). A key is consumed (preventDefault) only when it changes the preview.
  const previewKeysRef = useRef(null)
  useEffect(() => {
    function onKeyDown(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) return
      if (previewKeyOwnedElsewhere(event)) return
      const keys = previewKeysRef.current
      if (!keys || keys.blocked) return
      const { flat, classTaskId, previewTaskId: preview } = keys
      let nextPreview = preview
      if (event.key === 'Escape') {
        nextPreview = null
      } else {
        const index = flat.findIndex((t) => t.id === (preview ?? classTaskId))
        const next = index < 0 ? null : flat[index + (event.key === 'ArrowRight' ? 1 : -1)]
        if (next) nextPreview = next.id === classTaskId ? null : next.id
      }
      if (nextPreview === preview) return
      event.preventDefault()
      keys.previewTaskId = nextPreview
      setPreviewTaskId(nextPreview)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function handleEnterSandbox() {
    setPreviewTaskId(null)
    const currentTask = flattenTasks(lesson?.tasks ?? []).find((task) => task.id === currentTaskId)
    const modules = getSandboxModules(lesson)
    const taskModuleId = getTaskModuleId(lesson, currentTask)
    const initialModuleId = isComposedLesson(lesson)
      ? ((modules.find((module) => module.id === taskModuleId) ?? modules[0])?.id ?? null)
      : null
    setSandboxModuleId(initialModuleId)
    applySandboxStarterState(initialModuleId)
    setSandboxStaging(true)
  }

  function handleCancelSandbox() {
    setSandboxStaging(false)
    loadCurrentTaskContent(currentTaskId)
  }

  // The editor's work, with any edit it was still holding back.
  function latestWork(kind) {
    flushSync(flushPendingWork)
    return workByKindRef.current[kind]
  }

  async function handleGoLiveSandbox() {
    const previousTaskId = currentTaskId
    const { definition, kind } = sandboxDefinitionFor(sandboxModuleId)
    const work = latestWork(kind)
    const sandboxTask = isComposedLesson(lesson)
      ? flattenTasks(lesson?.tasks ?? []).find(
          (task) => getTaskModuleId(lesson, task) === sandboxModuleId && isCodeTask(task)
        )
      : null
    if (sandboxTask && sandboxTask.id !== currentTaskId) {
      setCurrentTaskId(sandboxTask.id)
      await setTaskId(sandboxTask.id, { recordTimeline: false })
    }
    sandboxDraftRef.current[kind] = cloneSandboxWork(definition, work)
    await enterSandbox({ ...sandboxWireFields(definition, work), previousTaskId })
    setSandboxStaging(false)
  }

  // Writes the work to the session on the module's wire channel (sandboxCode / sandboxFiles).
  async function pushSandboxWork(definition, work) {
    if (onSandboxFilesChannel(definition)) await pushSandboxFiles(work)
    else await pushSandboxCode(sandboxCodeFor(definition, work))
  }

  async function handlePushSandbox() {
    const { definition, kind } = sandboxDefinitionFor(sandboxModuleId)
    const work = latestWork(kind)
    sandboxDraftRef.current[kind] = cloneSandboxWork(definition, work)
    await pushSandboxWork(definition, work)
  }

  async function handleResetSandboxStarter() {
    const { activeSandboxLesson, definition, kind } = sandboxDefinitionFor(sandboxModuleId)
    const task = flattenTasks(lesson?.tasks ?? []).find((t) => t.id === currentTaskId)
    const configured = sandboxStarterWork(definition, activeSandboxLesson, task)
    flushSync(flushPendingWork) // before the starter, never after it
    sandboxDraftRef.current[kind] = cloneSandboxWork(definition, configured)
    setKindWork({ [kind]: restoreSandboxWork(definition, configured) })
    if (isSandbox) await pushSandboxWork(definition, configured)
  }

  async function handleDeactivateSandbox() {
    const { definition, kind } = sandboxDefinitionFor(sandboxModuleId)
    sandboxDraftRef.current[kind] = cloneSandboxWork(definition, latestWork(kind))
    setSandboxStaging(false)
    const restoredTaskId = session?.sandboxPreviousTaskId ?? currentTaskId
    await exitSandbox()
    setCurrentTaskId(restoredTaskId)
    loadCurrentTaskContent(restoredTaskId)
  }

  // The report's live-badge inputs besides the session: the suggestions still pending (counted
  // in badgeSummary) and the Topic Library's titles.
  function sessionReportInputs(sessionArchive = null, peerHelpLog = null) {
    return {
      session,
      lesson,
      sessionArchive,
      peerHelp: peerHelpLog,
      pendingSuggestions: badgeSuggestions.suggestions,
      topics,
      catalogueBadges,
      appVersion: APP_VERSION,
    }
  }

  // The ended class's report and named rows, with any badge awarded since (useBadgesAfterEnd).
  const lateFor = (report) =>
    badgeClass.late?.report.sessionId === report.sessionId ? badgeClass.late : null
  function withLateBadges(report) {
    const late = lateFor(report)
    if (!late) return report
    const { students, taskSummary, badgeSummary } = late.report
    return { ...report, students, taskSummary, badgeSummary }
  }
  function endedBadgeRows(report) {
    const late = lateFor(report)
    if (!late) return lastNamedBadgeRows
    return buildNamedBadgeRows({
      session: late.session,
      lesson: late.lesson,
      rosterNames,
      catalogueBadges,
    })
  }

  async function endSessionShareLinks() {
    const candidates = exportableTasks(lesson, session, hasExporter)
    if (!candidates.length || !user?.uid) return []
    const exporters = await loadExporters(candidates.map((c) => c.moduleType))
    return makeSessionShareLinks({
      lesson,
      session,
      uid: user.uid,
      hasExporter,
      getExporter: (type) => exporters[type],
      create: createShareLink,
      urlFor: (id) => shareUrl(id, { base: import.meta.env.BASE_URL }),
    })
  }

  async function handleEndSession(goHome) {
    // The teacher-sandbox archive is read before the report is built, and the report is saved
    // before endSession wipes the live data. A failed archive read leaves the sandbox out rather
    // than losing the report.
    let report = null
    // Read before endSession wipes the names; kept only in this tab's state.
    const badgeRows = session?.startedAt ? namedBadgeRows() : []
    if (session?.startedAt) {
      const sessionArchive = await readSessionArchive({ endedAt: Date.now() }).catch(() => null)
      const peerHelpLog = await peerHelp.readPeerHelpForReport().catch(() => null)
      const reportInputs = sessionReportInputs(sessionArchive, peerHelpLog)
      report = buildSessionReport(reportInputs)
      badgeClass.hold({ ...reportInputs, livePeerHelp: peerHelp.allPeerHelp })
      // A share link per student for parents (request #77), made from the live work before
      // endSession wipes it. A failure or a slow write never stops the session ending.
      const shareLinks = await withTimeout(
        endSessionShareLinks().catch(() => []),
        SESSION_SHARE_TIMEOUT_MS,
        []
      )
      if (shareLinks.length) report = { ...report, shareLinks }
    }
    if (report) await saveSessionReport(lessonId, report.sessionId, report)
    await endSession()
    presentationWindowRef.current?.close()
    presentationWindowRef.current = null
    setShowEndModal(false)
    // Every way of ending reaches the after-class feedback step: the report modal for
    // "End Session", a short step with Skip before leaving for "End & Go to Home".
    setLastNamedBadgeRows(badgeRows)
    if (report && !goHome) setLastReport(report)
    else if (report && goHome) setGoHomeReport(report)
    else if (goHome) navigate('/')
  }

  async function handleSaveSessionFeedback(feedback, taskNotes, report = lastReport) {
    const updatedReport = await saveAfterClassFeedback({
      lessonId,
      report,
      feedback,
      taskNotes,
      teacherEmail: user?.email ?? '',
    })
    if (report === lastReport) setLastReport(updatedReport)
    return updatedReport
  }

  async function handleApplySessionLessonEdit(tasks) {
    await pushLessonOverride(tasks)
  }

  async function handleSavePermanentLessonEdit(tasks) {
    const [firestoreResult, rtdbResult] = await Promise.allSettled([
      publishLessonTasks(lessonId, tasks),
      pushLessonOverride(tasks),
    ])
    if (firestoreResult.status === 'rejected') throw firestoreResult.reason
    setBaseLesson((prev) => ({ ...prev, tasks }))
    if (rtdbResult.status === 'rejected') {
      throw new Error(
        'Lesson saved — but failed to update the live session: ' + rtdbResult.reason?.message
      )
    }
  }

  async function handleResetLessonOverride() {
    await clearLessonOverride()
  }

  // The teacherLive payload for a dashboard Go Live on `taskId`: the editor's work when it is
  // showing that task, else the task's starter (the editor loads it as soon as it is shown).
  function dashboardLivePayloadFor(taskId, layout) {
    const liveTask = findTaskById(lesson?.tasks, taskId)
    const liveLesson = getEffectiveLessonForTask(lesson, taskId)
    const definition = getModuleDefinition(liveLesson?.type)
    let work = null
    if (definition) {
      const kind = sandboxWorkKind(definition)
      if (!liveTask || liveTask.taskType === 'information' || isHostedActivityTask(liveTask)) {
        const { workSlot } = definition
        work = workSlot.stored(workSlot.empty()).work
      } else if (taskId === displayTaskId && !isInSandbox) {
        work = workByKind[kind]
      } else {
        work = taskStarterWork(definition, liveTask)
      }
    }
    return buildDashboardLivePayload({ lesson, taskId, work, layout })
  }

  // The countdown's "Next task": the whole class moves on (past optional tasks while Skip
  // optional tasks is on; classNextTaskId below) and the countdown goes, only once the class
  // has actually moved (a must-see prompt answered with Cancel keeps it). Nothing moves when
  // the countdown ends.
  async function handleCountdownNextTask() {
    if (classNextTaskId == null) return
    await handleTaskChange(classNextTaskId, { onMoved: () => clearClassCountdown() })
  }

  async function handleStartDashboardLive() {
    await setActiveStudentView(null)
    await setTeacherLive(dashboardLivePayloadFor(session?.currentTaskId ?? currentTaskId, 'both'))
  }

  // Both sent at once (the database applies them in this order): watching doesn't wait.
  async function handleGoLiveForMe(studentId) {
    await Promise.all([setTeacherLive(null), setActiveStudentView(studentId)])
  }

  // mode 'panel' shows the work to the class without locking anyone's editor.
  async function handleGoLiveForAll(student, mode) {
    // Quiz and activity tasks only allow the teacher's own broadcast (Presentation View).
    const liveTask = findTaskById(lesson?.tasks, session?.currentTaskId ?? currentTaskId)
    if (!allowsStudentBroadcast(liveTask)) return
    await setActiveStudentView(student.anonymousId)
    await setTeacherLive(
      buildStudentLivePayload({
        student,
        lesson,
        taskId: session?.currentTaskId ?? currentTaskId,
        entryFileTaskId: session?.currentTaskId,
        mode,
      })
    )
  }

  async function handleStopStudentLive() {
    await setTeacherLive(null)
    await setActiveStudentView(null)
  }

  function handleOpenPresentationWindow() {
    // Already open: bring it to the front rather than reloading it.
    const open = presentationWindowRef.current
    if (open && !open.closed) {
      open.focus?.()
      return
    }
    const base = `${window.location.origin}${window.location.pathname}#/lesson/${lessonId}`
    presentationWindowRef.current = window.open(
      `${base}?teacher=true&present=true`,
      `headstart-present-${sessionKey}`,
      'popup=yes,width=1280,height=800'
    )
  }

  async function handleOpenTeacherShare(entry) {
    setTeacherShareError(null)
    try {
      const snapshot = await readSharedWorkspace(entry.shareId)
      if (!snapshot) {
        setTeacherShareError('That shared workspace is no longer available.')
        return
      }
      setOpenTeacherShare({ entry, snapshot })
    } catch (err) {
      setTeacherShareError(describeShareError(err))
    }
  }

  const isSandbox = session?.state === 'sandbox'
  const isInSandbox = isSandbox || sandboxStaging
  const visibleTasks = filterTasksByMode(lesson?.tasks ?? [], 'live')
  const flatTasks = flattenTasks(visibleTasks)
  // displayTaskId: what the teacher's centre panel is currently showing
  const displayTaskId = previewTaskId ?? currentTaskId
  const task = flatTasks.find((t) => t.id === displayTaskId)
  const displayedLesson = getEffectiveLessonForTask(lesson, displayTaskId)
  const sandboxModules = getSandboxModules(lesson)
  const taskModuleId = getTaskModuleId(lesson, task)
  const activeSandboxModuleId =
    sandboxModuleId ??
    (sandboxModules.some((module) => module.id === taskModuleId) ? taskModuleId : null) ??
    sandboxModules[0]?.id ??
    null
  const sandboxLesson = getEffectiveLessonForModule(lesson, activeSandboxModuleId)
  const editorLesson = isInSandbox ? sandboxLesson : displayedLesson
  const currentTask = flatTasks.find((t) => t.id === (session?.currentTaskId ?? currentTaskId))
  const classNextTaskId = nextClassTaskId(flatTasks, session?.currentTaskId ?? currentTaskId, {
    skipOptional: !!session?.skipOptionalTasks,
  })
  // The class highlight menu lists the controls of the task the students are on (in the
  // sandbox, the sandbox's task), by its effective module type.
  const classHighlightTask = isInSandbox ? task : currentTask
  // A hosted activity with its own targets (the Keyboard's keys, request 133) uses its
  // `activity:<id>` scope.
  const classHighlightActivity =
    !isInSandbox && !!currentTask && !isCodeTask(currentTask)
      ? highlightScopeForTask(currentTask, null)
      : null
  const classHighlightType = isInSandbox
    ? editorLesson?.type
    : (classHighlightActivity ?? getEffectiveLessonForTask(lesson, currentTask?.id)?.type)
  const displayIndex = flatTasks.findIndex((t) => t.id === displayTaskId)
  // Next / Back in the teacher's navigator find the neighbouring tasks' images already loaded.
  usePreloadNeighbourImages(lesson, flatTasks, displayIndex)
  const teacherStageMatch = teacherCodeTab.match(/^stage_(\d+)$/)
  const teacherActiveStageIndex = teacherStageMatch ? parseInt(teacherStageMatch[1], 10) : null
  const taskCodeStages = task?.codeStages ?? []
  const activeTeacherStage =
    teacherActiveStageIndex !== null && !isInSandbox
      ? (taskCodeStages[teacherActiveStageIndex] ?? null)
      : null
  const isInformationTask = task?.taskType === 'information'
  const students = studentsOf(session)
  const joiningStudents = useMemo(
    () => listJoiningStudents(session?.joiningStudents),
    [session?.joiningStudents]
  )
  // Tutor-only: each matched student's roster name, and who still needs matching.
  const rosterStatus = {
    ...summariseRosterStatus({
      students,
      matches: session?.rosterMatches,
      roster,
      classId: sessionClass.classId,
    }),
    needsClass: sessionClass.source === 'unset',
    typingEntriesByStudent,
    // Students held on the current task until their earlier-lesson work is found, and the
    // tutor's "Use the starter" override for them (src/shared/roster/crossLessonCarry.js).
    carryWaitingIds: carryWaitingStudentIds({
      session,
      lesson,
      classSource: sessionClass.source,
    }),
    onUseCarryStarter: (anonymousIds) =>
      applyCarryStarter(
        sessionKey,
        carryStarterUpdates({ session, lesson, anonymousIds, by: user?.uid ?? null })
      ),
  }
  const sessionClassName =
    sessionClass.source === 'fork'
      ? (lesson?.fork?.className ?? sessionClass.classId)
      : (classList.find((cls) => cls.id === sessionClass.classId)?.name ?? sessionClass.classId)
  const isPreviewing = previewTaskId !== null && !isInSandbox
  previewKeysRef.current = {
    flat: flatTasks,
    classTaskId: currentTaskId,
    previewTaskId,
    blocked: isInSandbox,
  }

  async function handleSendStageToAll(action) {
    const studentIds = Object.keys(session?.students ?? {})
    await Promise.all(studentIds.map((id) => pushResetToStudent(id, action)))
  }

  async function handleSendTopicToAll(topicId) {
    const studentIds = Object.keys(session?.students ?? {})
    await Promise.all(studentIds.map((id) => sendToTopic(id, topicId)))
  }

  async function handleSendToIndividual(topicId, studentId) {
    await sendToTopic(studentId, topicId)
  }

  // What the teacher's editor shows and edits: the editor module's work (a files module's with
  // the displayed task's entry file). In the sandbox every edit is also the draft.
  const editorDefinition = getModuleDefinition(editorLesson?.type)
  const editorKind = sandboxWorkKind(editorDefinition)
  const editorOnFilesChannel = onSandboxFilesChannel(editorDefinition)
  const liveState = editorOnFilesChannel
    ? { files: workByKind[editorKind], entryFile: task?.entryFile ?? 'index.html' }
    : workByKind[editorKind]

  // Dashboard Go Live is a demo: the editor is editable and edits go to workByKind only (never
  // the sandbox draft or the lesson); the debounced effect below publishes them.
  const dashboardLiveActive =
    !!session?.teacherLive?.active &&
    session.teacherLive.source === 'teacher' &&
    session.teacherLive.publisher === 'dashboard'
  const liveDemo = dashboardLiveActive && !isInSandbox

  const onChange = liveDemo
    ? editorOnFilesChannel
      ? (name, content) =>
          setWorkByKind((prev) => ({
            ...prev,
            [editorKind]: prev[editorKind].map((f) => (f.name === name ? { ...f, content } : f)),
          }))
      : (value) => setKindWork({ [editorKind]: value })
    : !isInSandbox
      ? undefined
      : editorOnFilesChannel
        ? (name, content) =>
            setWorkByKind((prev) => {
              const next = prev[editorKind].map((f) => (f.name === name ? { ...f, content } : f))
              sandboxDraftRef.current[editorKind] = cloneFiles(next)
              return { ...prev, [editorKind]: next }
            })
        : (value) => {
            setKindWork({ [editorKind]: value })
            sandboxDraftRef.current[editorKind] = cloneSandboxWork(editorDefinition, value)
          }

  // While this dashboard is the Go Live publisher, keep the students' copy of the tutor's work
  // current (debounced; the editor is read-only outside the sandbox, so this is not per-key).
  const dashboardLiveLayout = session?.teacherLive?.layout
  const dashboardLiveTaskId = session?.currentTaskId ?? currentTaskId
  const dashboardLiveWork = JSON.stringify(workByKind[editorKind] ?? null)
  // Stopping a live demo drops the demo edits: back to the displayed task's read-only starter.
  const wasDashboardLiveRef = useRef(false)
  useEffect(() => {
    if (wasDashboardLiveRef.current && !dashboardLiveActive && !isInSandbox) {
      loadCurrentTaskContent(previewTaskId ?? currentTaskId)
    }
    wasDashboardLiveRef.current = dashboardLiveActive
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardLiveActive])
  const dashboardLivePayloadRef = useRef(null)
  dashboardLivePayloadRef.current = dashboardLiveActive
    ? () => dashboardLivePayloadFor(dashboardLiveTaskId, dashboardLiveLayout)
    : null
  useEffect(() => {
    if (!dashboardLiveActive || !lesson) return undefined
    if (isInSandbox) {
      // The sandbox has its own broadcast path; the dashboard Go Live ends when it starts.
      setTeacherLive(null)
      return undefined
    }
    const timer = setTimeout(() => {
      const build = dashboardLivePayloadRef.current
      if (build) updateTeacherLive(build())
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardLiveActive, dashboardLiveTaskId, dashboardLiveWork, displayTaskId, isInSandbox])

  if (lessonLoading) {
    return (
      <div style={s.centre}>
        <p>Loading…</p>
      </div>
    )
  }
  if (lessonError || !lesson)
    return <LessonNotFound loadFailed={lessonError} staffLessonId={lessonId} />

  // Fill-height module workspaces (capabilities.teacherFillHeight) are sized to the centre
  // column, which clips instead of scrolling. Everything else scrolls the column,
  // and the editor must then keep its own minimum height rather than collapsing
  // under the panels around it (BadgeSuggestionsPanel, CheckConditionsPanel) — see
  // TeacherEditorPanel's `fillHeight` prop.
  const centreFillsHeight =
    (isInformationTask ||
      !!getModuleDefinition(displayedLesson.type)?.capabilities.teacherFillHeight) &&
    !(currentTask?.check != null && !isInSandbox)

  // The centre card: the answer first, with an Answer / Starter (code) or Answer / Question
  // only (quiz, activity) toggle. Not on information tasks, in the sandbox or in a live demo.
  const answerKind = teacherAnswerKind(task)
  const answerCard =
    !task || isInSandbox || isInformationTask
      ? null
      : answerKind === 'code'
        ? {
            toggle: !liveDemo && displayAnswerTab != null,
            shown: displayAnswerTab != null && teacherCodeTab === displayAnswerTab,
            onShow: (show) => setTeacherCodeTab(show ? displayAnswerTab : 'starter'),
            otherLabel: 'Starter',
          }
        : {
            toggle:
              answerKind === 'choice' ||
              answerKind === 'short' ||
              (answerKind === 'activity' && !!getTaskActivity(task)?.solutionState),
            shown: answerShown,
            onShow: setAnswerShown,
            otherLabel: 'Question only',
          }
  // Focus Class and Highlight Class, in a Class menu in the student list's header, and in the
  // top row's More while that panel is folded (the default below 1100px, e.g. a tablet).
  const showFocusClass =
    !!session && !isInformationTask && (isInSandbox || !isHostedActivityTask(task))
  const showHighlightClass =
    !!session &&
    !!classHighlightTask &&
    (isCodeTask(classHighlightTask) || !!classHighlightActivity)
  const classControlItems =
    showFocusClass || showHighlightClass ? (
      <>
        {/* Information and activity/quiz tasks have no explainer or workspace panes to focus
            (a sandbox parked on an activity still shows the workspace). */}
        {showFocusClass && (
          <PaneFocusDropdown
            label="Focus Class"
            lessonType={editorLesson?.type}
            onHighlight={(panes) => pushClassPaneCommand({ mode: 'highlight', panes })}
            onForce={(panes) => pushClassPaneCommand({ mode: 'force', panes })}
          />
        )}
        {/* Pulse one control (Run, the green flag, a block category…) on every student's
            screen, for the task the class is on (its effective module type). */}
        {showHighlightClass && (
          <ControlHighlightDropdown
            label="Highlight Class"
            lessonType={classHighlightType}
            task={classHighlightActivity ? currentTask : null}
            onHighlight={(target) =>
              pushClassControlHighlight(target, isInSandbox ? null : (currentTask?.id ?? null))
            }
            onClear={clearClassControlHighlight}
          />
        )}
      </>
    ) : null
  const classControls = classControlItems ? (
    <DropdownMenu
      label="Class"
      buttonClassName="student-grid-class-menu"
      title="Focus Class and Highlight Class: point every student at a pane or a control"
    >
      {classControlItems}
    </DropdownMenu>
  ) : null

  const editorPanel = (
    <TeacherEditorPanel
      lesson={editorLesson}
      task={task}
      displayTaskId={displayTaskId}
      isInSandbox={isInSandbox}
      isInformationTask={isInformationTask}
      activeTeacherStage={activeTeacherStage}
      taskCodeStages={taskCodeStages}
      teacherCodeTab={teacherCodeTab}
      setTeacherCodeTab={setTeacherCodeTab}
      hasStudents={students.length > 0}
      onSendStageToAll={handleSendStageToAll}
      liveState={liveState}
      onChange={onChange}
      teacherLiveReference={session?.teacherLiveReference}
      teacherLiveReferenceVisibleToAll={session?.teacherLiveReferenceVisibleToAll}
      onToggleLiveReference={setTeacherLiveReferenceForClass}
      fillHeight={centreFillsHeight}
      liveDemo={liveDemo}
      badgeWall={teacherBadgeWall}
      entranceKey={firstViewKey(lessonId, task?.id)}
      answerShown={answerShown}
      answerTab={displayAnswerTab}
      students={students}
      classTaskId={session?.currentTaskId ?? null}
    />
  )

  return (
    <div style={s.page}>
      <TopBar
        lessonTitle={lesson.title}
        lessonLevel={lesson.level}
        lessonNumber={lesson.lessonNumber}
        isSandbox={isSandbox}
        singleRow
        right={
          <>
            <TeacherSessionControls
              session={session}
              classCode={
                roblox.on && session?.state !== 'waiting' ? (
                  <ClassCodeChip code={roblox.code} failed={roblox.failed} onRetry={roblox.retry} />
                ) : null
              }
              onOpenPresentationWindow={handleOpenPresentationWindow}
              onOpenReports={() => setShowReportsPanel(true)}
              onReportProblem={() => setShowProblemModal(true)}
              onOpenEditLesson={() => setShowEditLessonModal(true)}
              onStartSession={startSession}
              onEndSession={() => setShowEndModal(true)}
              onRestartSession={restartSession}
              // Only admins can open the Admin Portal, so only they get the button (HSC Audit,
              // Visual Review 28).
              onReturnToAdmin={role === 'admin' ? () => navigate('/admin') : null}
              onUpdateVideoCallLink={updateVideoCallLink}
              onBroadcastVideoCallLink={broadcastVideoCallLink}
              onRemoveSharedWorkspace={removeSharedWorkspace}
              onRemoveAllSharedWorkspaces={removeAllSharedWorkspaces}
              onOpenSharedWorkspace={handleOpenTeacherShare}
              serverTimeOffset={serverTimeOffset}
              onStartClassCountdown={
                roblox.onTask && !session.classCountdown ? undefined : startClassCountdown
              }
              onAddClassCountdownTime={addClassCountdownTime}
              onClearClassCountdown={clearClassCountdown}
              onLaunchPoll={roblox.onTask && !getActivePoll(session) ? undefined : launchPoll}
              onClosePoll={closePoll}
              onSetPollShowResults={setPollShowResults}
              onDismissPoll={dismissPoll}
              onUnpinLiveReference={setTeacherLiveReferenceForClass}
              peerHelpMenu={
                <TeacherPeerHelpMenu session={session} lesson={lesson} peerHelp={peerHelp} />
              }
              // The students panel's Class menu is out of reach while that panel is folded.
              classMenuItems={rightCollapsed && !roblox.onTask ? classControlItems : null}
              // Rate, in Class tools: a popover, not a panel in <main>, so it never resizes the
              // task workspace (see TaskRatingPanel).
              rateControl={
                task && !isInformationTask && !isInSandbox ? (
                  <TaskRatingPanel
                    taskId={task.id}
                    taskTitle={task.title}
                    existingRating={session?.taskRatingLog?.[task.id] ?? null}
                    onSave={setTaskRating}
                  />
                ) : null
              }
              // Go Live is in More (the tutor goes live from the presentation window); while
              // the tutor is live, Stop live (and a dashboard live's layout) shows in the row.
              onGoLive={
                session && !isInSandbox && !roblox.onTask ? handleStartDashboardLive : undefined
              }
              goLiveDisabledReason={
                session?.state !== 'active'
                  ? 'Start the session first'
                  : session?.teacherLive?.active && session.teacherLive.source === 'student'
                    ? "A student's work is live. Stop that first."
                    : null
              }
              onOpenStudent={(studentId) => setOpenStudentRequest({ studentId, at: Date.now() })}
              goLiveControl={
                session &&
                !isInSandbox &&
                session.teacherLive?.active &&
                session.teacherLive.source === 'teacher' ? (
                  <TeacherGoLiveControl
                    teacherLive={session.teacherLive}
                    onStart={handleStartDashboardLive}
                    onStop={() => setTeacherLive(null)}
                    onLayoutChange={(layout) => updateTeacherLive({ layout })}
                    disabled={session.state !== 'active'}
                  />
                ) : null
              }
            />
          </>
        }
      />
      <TeacherPeerHelpAlertBanner session={session} peerHelp={peerHelp} />
      {!isInSandbox && (
        <ClassCountdownEndedStrip
          countdown={session?.classCountdown}
          serverTimeOffset={serverTimeOffset}
          onAddMinute={() => addClassCountdownTime(MINUTE_MS)}
          onClear={clearClassCountdown}
          onNextTask={classNextTaskId != null ? handleCountdownNextTask : null}
          note="Class countdown finished · nothing moves by itself"
        />
      )}
      <TeacherTimers
        session={session}
        task={currentTask}
        tasks={visibleTasks}
        serverTimeOffset={serverTimeOffset}
      />

      <div
        style={{
          ...s.body,
          gridTemplateColumns: `${leftCollapsed ? '40px' : '220px'} 1fr ${rightCollapsed ? '40px' : '280px'}`,
        }}
      >
        {/* Left — Task Navigator */}
        <aside style={s.left}>
          <TaskNavigator
            tasks={visibleTasks}
            currentTaskId={currentTaskId}
            previewTaskId={previewTaskId}
            session={session}
            students={students}
            onTaskSelect={handlePreviewTask}
            onSandbox={
              isSandbox
                ? handleDeactivateSandbox
                : sandboxStaging
                  ? handleCancelSandbox
                  : roblox.onTask || !hasSandbox(lesson)
                    ? undefined
                    : handleEnterSandbox
            }
            taskLine={
              roblox.on
                ? (item, isCurrent) => robloxTaskLine(lesson, item, students, isCurrent)
                : undefined
            }
            isSandbox={isSandbox}
            sandboxStaging={sandboxStaging}
            collapsed={leftCollapsed}
            onToggle={() => setLeftCollapsed((v) => !v)}
            skipOptional={!!session?.skipOptionalTasks}
            onSkipOptionalChange={session ? setSkipOptionalTasks : undefined}
          />
        </aside>

        {/* Centre — Teacher Editor */}
        <main style={{ ...s.centre, ...(centreFillsHeight ? { overflow: 'hidden' } : {}) }}>
          {isPreviewing && (
            <TeacherPreviewBanner
              taskNumber={displayIndex + 1}
              taskTitle={task?.title}
              classTaskNumber={flatTasks.findIndex((t) => t.id === currentTaskId) + 1}
              skippedByNext={!!session?.skipOptionalTasks && getTaskPriority(task) === 'optional'}
              onCancel={() => setPreviewTaskId(null)}
              onConfirm={() => handleTaskChange(previewTaskId)}
            />
          )}

          {isInSandbox && (
            <div style={{ position: 'sticky', top: 0, zIndex: 10 }}>
              {sandboxModules.length > 0 && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 12px',
                    background: '#eef2ff',
                    fontSize: '0.88rem',
                  }}
                >
                  Sandbox module
                  <select
                    value={activeSandboxModuleId ?? ''}
                    onChange={(event) => {
                      const moduleId = event.target.value || null
                      setSandboxModuleId(moduleId)
                      applySandboxStarterState(moduleId)
                    }}
                  >
                    {sandboxModules.map((module) => (
                      <option key={module.id} value={module.id}>
                        {sandboxModuleLabel(module)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <TeacherSandboxBanner
                staging={sandboxStaging}
                onCancel={handleCancelSandbox}
                onReset={handleResetSandboxStarter}
                onGoLive={handleGoLiveSandbox}
                onPush={handlePushSandbox}
                onDeactivate={handleDeactivateSandbox}
                sandboxExplainer={session?.sandboxExplainer ?? ''}
                onPushExplainer={pushSandboxExplainer}
                lessonType={editorLesson.type}
              />
            </div>
          )}

          {roblox.on && session?.state === 'waiting' && (
            <ClassCodeCard
              code={roblox.code}
              failed={roblox.failed}
              onRetry={roblox.retry}
              names={[...students]
                .sort((a, b) => a.joinedAt - b.joinedAt)
                .map((student) => student.displayName)}
            />
          )}

          {session &&
            (session.state === 'active' ||
              session.state === 'sandbox' ||
              badgeSuggestions.suggestions.length > 0) && (
              <BadgeSuggestionsPanel
                suggestions={badgeSuggestions.suggestions}
                students={studentsOf(badgeClass.session)}
                settings={session.badgeSettings ?? null}
                onDecideBadge={decideBadge}
                onSetBadgeSettings={setBadgeSettings}
                open={badgePanelOpen}
                onOpenChange={setBadgePanelOpen}
                announceOff={badgeAnnounceOff}
                onAnnounceOffChange={setBadgeAnnounceOff}
                focusRequest={badgePanelFocus}
              />
            )}

          {answerCard ? (
            <TeacherAnswerCard
              taskNumber={displayIndex + 1}
              title={task?.title}
              answerShown={answerCard.shown}
              onShowAnswer={answerCard.onShow}
              otherLabel={answerCard.otherLabel}
              toggle={answerCard.toggle}
              fill={centreFillsHeight}
            >
              {editorPanel}
            </TeacherAnswerCard>
          ) : (
            editorPanel
          )}
          {task?.check != null && !isInSandbox && (
            <CheckConditionsPanel check={task.check} taskTitle={task.title} />
          )}
          {/* The task's instructions, under the answer (the class reads them on the presentation
              window). Only the explainer slides; the editor and panels below swap in place. */}
          {task?.explainer && !isInSandbox && !isHostedActivityTask(task) && !isInformationTask && (
            <TaskSlideTransition
              transitionKey={`teacher-explainer-${displayTaskId}`}
              order={displayIndex}
              style={s.explainerSlide}
            >
              <ExplainerPanel
                title={task.title}
                content={task.explainer}
                topicType={displayedLesson.type}
                entranceKey={firstViewKey(lessonId, task.id)}
              />
            </TaskSlideTransition>
          )}

          {!isInSandbox && (
            <SideQuestsPanel
              lesson={lesson}
              session={session}
              onOpenStudent={(studentId) => setOpenSideQuestRequest({ studentId, at: Date.now() })}
            />
          )}
        </main>

        {/* Right — Student Grid */}
        <aside style={s.right}>
          <StudentGrid
            students={students}
            joiningStudents={joiningStudents}
            onAdmitJoining={admitJoiningStudent}
            lesson={lesson}
            lessonId={lessonId}
            session={session}
            topics={topics}
            onRename={renameStudent}
            onRemove={removeStudent}
            onGoLive={handleGoLiveForMe}
            connected={connected}
            onRestoreLive={(id) => restoreLiveView(sessionKey, id)}
            onGoLiveForAll={handleGoLiveForAll}
            onStopLive={handleStopStudentLive}
            onRemoteReset={pushResetToStudent}
            onOverrideCheck={overrideStudentCheck}
            onDismissHelp={(studentId) => {
              dismissHelp(studentId)
              // "Helped ✓" also ends any peer help they asked for.
              peerHelp.endRequestForStudent(studentId).catch(() => {})
            }}
            peerHelp={peerHelp}
            onSendToTopic={sendToTopic}
            onSendVideoCallLink={session?.videoCallLink ? sendVideoCallLink : undefined}
            onSendTopicToAll={handleSendTopicToAll}
            onSendToIndividual={handleSendToIndividual}
            onSendMessage={sendMessageToStudent}
            onSendHint={sendHintToStudent}
            onRequestTeacherEdit={requestTeacherEdit}
            onPushTeacherLiveCode={pushTeacherLiveCode}
            onCommitTeacherEdit={commitTeacherEdit}
            onCancelTeacherEdit={cancelTeacherEdit}
            onRequestTeacherStage={requestTeacherStage}
            onClearTeacherStage={clearTeacherStage}
            onAddHighlight={pushTeacherHighlight}
            onRemoveHighlight={removeTeacherHighlight}
            onPushTeacherPaneCommand={pushTeacherPaneCommand}
            onSetCopyCodeOverride={setCopyCodeOverride}
            onPushTeacherControlHighlight={pushTeacherControlHighlight}
            onTeacherAnswerEdit={pushTeacherAnswerEdit}
            onPushTileHighlight={pushTeacherTileHighlight}
            onRemoveTileHighlights={removeTeacherTileHighlights}
            onClearTileHighlights={clearTeacherTileHighlights}
            onRemoteRun={pushRemoteRun}
            onReadPendingShare={readPendingShare}
            onApproveShare={approveWorkspaceShare}
            onDeclineShare={declineWorkspaceShare}
            onRequestShareSnapshot={requestShareSnapshot}
            onRevealSupportStage={recordSupportStageReveal}
            onSetTeacherLiveReference={setTeacherLiveReferenceForStudent}
            onTogglePaused={() => setPaused(!session?.isPaused)}
            onRequestFullscreenAll={requestFullscreenForAll}
            onRequestFullscreenStudent={requestFullscreenForStudent}
            onNudgeStudent={nudgeStudent}
            onThumbsUpStudent={sendThumbsUp}
            onShowResponse={showResponse}
            onShowIt={(ids) => startShowIt(ids, defaultShowItView(currentTask))}
            onStopShowIt={stopShowIt}
            onSetShowItView={setShowItView}
            showItDefaultView={defaultShowItView(
              flatTasks.find((t) => String(t.id) === String(session?.showIt?.taskId))
            )}
            onHideResponse={hideResponse}
            onSetShownResponseName={setShownResponseName}
            onNudgeAway={nudgeAwayStudents}
            onSetAutoReveal={setAutoRevealStage}
            badgeSuggestions={badgeSuggestions}
            onOpenBadgeSuggestions={() => setBadgePanelFocus((n) => n + 1)}
            onDecideBadge={decideBadge}
            onRevokeBadge={revokeBadge}
            catalogueBadges={catalogueBadges}
            collapsed={rightCollapsed}
            onToggle={() => setRightCollapsed((v) => !v)}
            openSideQuestRequest={openSideQuestRequest}
            openStudentRequest={openStudentRequest}
            rosterStatus={rosterStatus}
            onOpenRoster={() => setShowMatchDialog(true)}
            classControls={classControls}
            onHelpSeen={roblox.helpSeen}
            {...(roblox.onTask ? NOT_ON_ROBLOX_TASK : null)}
          />
        </aside>
      </div>

      {showMatchDialog && (
        <MatchStudentsDialog
          onClose={() => setShowMatchDialog(false)}
          classInfo={sessionClass}
          classes={classList}
          className={sessionClassName}
          roster={roster}
          rosterLoading={rosterLoading}
          students={students}
          matches={rosterMatches}
          onPickClass={(classId) => setSessionClass(sessionKey, classId)}
          onMatch={(anonymousId, rosterId) =>
            matchStudent(sessionKey, anonymousId, rosterId, user?.uid ?? null)
          }
          onUnmatch={(anonymousId) => unmatchStudent(sessionKey, anonymousId)}
          onAddStudent={(name) => addRosterEntry(sessionClass.classId, name, user?.uid ?? null)}
          carryWaitingIds={rosterStatus.carryWaitingIds}
          onUseCarryStarter={rosterStatus.onUseCarryStarter}
        />
      )}

      {mustSeePrompt && (
        <MustSeeSkipDialog
          taskTitle={mustSeePrompt.task.title}
          onClose={() => setMustSeePrompt(null)}
          onGoToIt={() => {
            const { task: mustSeeTask, onMoved } = mustSeePrompt
            setMustSeePrompt(null)
            handleTaskChange(mustSeeTask.id, { onMoved })
          }}
          onSkip={() => {
            const { targetTaskId, onMoved } = mustSeePrompt
            setMustSeePrompt(null)
            handleTaskChange(targetTaskId, { skipMustSeeCheck: true, onMoved })
          }}
        />
      )}

      {showEndModal && (
        <TeacherEndSessionModal
          studentCount={students.length}
          onClose={() => setShowEndModal(false)}
          onEnd={() => handleEndSession(false)}
          onEndAndGoHome={() => handleEndSession(true)}
        />
      )}

      {showProblemModal && (
        <TeacherFeedbackModal
          platformOnly
          lessonId={lessonId}
          lessonTitle={lesson?.title ?? ''}
          currentTaskId={displayTaskId}
          currentTaskTitle={task?.title ?? null}
          teacherEmail={user?.email ?? ''}
          onClose={() => setShowProblemModal(false)}
        />
      )}

      {goHomeReport && (
        <AfterClassFeedbackModal
          report={withLateBadges(goHomeReport)}
          namedBadgeRows={endedBadgeRows(goHomeReport)}
          lesson={lesson}
          tasks={(goHomeReport.taskSummary ?? []).map((x) => ({
            taskId: x.taskId,
            title: x.title,
          }))}
          onSave={(feedback, taskNotes) =>
            handleSaveSessionFeedback(feedback, taskNotes, goHomeReport)
          }
          onDone={() => navigate('/')}
        />
      )}

      {lastReport && (
        <TeacherReportModal
          report={withLateBadges(lastReport)}
          namedBadgeRows={endedBadgeRows(lastReport)}
          lesson={lesson}
          onClose={() => {
            setLastReport(null)
            setLastNamedBadgeRows([])
          }}
          onSaveFeedback={handleSaveSessionFeedback}
        />
      )}

      {showReportsPanel && (
        <TeacherReportsPanel
          lessonId={lessonId}
          liveReport={
            session?.state === 'active' || session?.state === 'sandbox'
              ? buildSessionReport(sessionReportInputs(liveReportArchive, peerHelp.allPeerHelp))
              : null
          }
          liveNamedBadgeRows={
            session?.state === 'active' || session?.state === 'sandbox' ? namedBadgeRows() : null
          }
          lesson={lesson}
          onClose={() => setShowReportsPanel(false)}
        />
      )}

      {showEditLessonModal && (
        <EditLessonModal
          lesson={authoredLesson}
          role={role}
          currentTaskId={session?.currentTaskId ?? currentTaskId}
          onApplySession={handleApplySessionLessonEdit}
          onSavePermanent={handleSavePermanentLessonEdit}
          onResetToOriginal={handleResetLessonOverride}
          onClose={() => setShowEditLessonModal(false)}
        />
      )}

      <OpenedShare
        lesson={lesson}
        share={openTeacherShare}
        error={teacherShareError}
        onClose={() => setOpenTeacherShare(null)}
        onDismissError={() => setTeacherShareError(null)}
      />

      <DeckLink
        page="class"
        sessionKey={sessionKey}
        session={session}
        lesson={lesson}
        tasks={flatTasks}
        nextTaskId={classNextTaskId}
        inSandbox={isInSandbox}
        students={students}
        suggestions={badgeSuggestions.suggestions}
        announceOff={badgeAnnounceOff}
        actions={{
          moveTo: handleTaskChange,
          decideBadge,
          nudgeAwayStudents,
          startClassCountdown,
          addClassCountdownTime,
          clearClassCountdown,
          setTeacherLive,
        }}
      />
    </div>
  )
}

const s = {
  page: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
  },
  body: {
    flex: 1,
    display: 'grid',
    gridTemplateColumns: '220px 1fr 280px',
    overflow: 'hidden',
    gap: 0,
  },
  left: {
    background: '#fff',
    borderRight: '1px solid #e5e7eb',
    overflow: 'auto',
    display: 'flex',
    flexDirection: 'column',
  },
  centre: {
    display: 'flex',
    flexDirection: 'column',
    padding: 16,
    gap: 10,
    overflow: 'auto',
    background: '#f5f5f5',
  },
  explainerSlide: {
    flexShrink: 0,
  },
  right: {
    background: '#fff',
    borderLeft: '1px solid #e5e7eb',
    overflow: 'auto',
  },
}
