import React, { useEffect, useRef, useState } from 'react'
import { useLatestRef } from '../hooks/useLatestRef'
import { useLiveViewReconnect } from '../hooks/useLiveViewReconnect'
import StudentListRow from './StudentListRow'
import StudentModal from './StudentModal'
import PanelStudentWindow from './roblox/PanelStudentWindow'
import MessageCompose from './student-modal/MessageCompose'
import { deriveTaskContext, findTaskById } from '../../shared/taskUtils'
import { getEffectiveLessonForTask } from '../../shared/composedLesson'
import { TopicLibraryDialog } from '../../shared/TopicLibraryView'
import { MarkdownRenderer } from '../../shared/markdown'
import BadgeAwardDialog from './badges/BadgeAwardDialog'
import { listMyMoments } from '../../badges/celebration'
import DropdownMenu from './student-modal/DropdownMenu'
import JoiningStudentsList from './JoiningStudentsList'
import ShareRequestsBanner from './ShareRequestsBanner'
import { useExtraClassToolsOn } from '../../shared/extraClassToolsSetting'
import ClassActivityStrip from './ClassActivityStrip'
import CommonHintsStrip from './CommonHintsStrip'
import ConfidenceSpreadStrip from './ConfidenceSpreadStrip'
import { getTaskActivity } from '../../activities/registry.pure.js'
import { classCheckStatuses } from './studentCheckStatus'
import { confidenceSpreadEntries, tallyConfidenceSpread } from '../../shared/confidenceScale'
import {
  SHOW_IT_MAX,
  clampShowItIndex,
  getShowIt,
  optedOutOf,
  showItDisabledReason,
} from '../../shared/showIt'
import { ShowItControls } from './ShowItPanel'
import { summariseCommonHints } from '../studentHints.js'
import { classActivities, summariseClassActivities } from '../studentActivity'
import { needsYouState, nextErrorRuns } from '../needsYou.js'
import {
  classifyStudentRow,
  orderStudentRows,
  rowGroup,
  sameOutputSummary,
  summariseRowStates,
} from '../studentList.js'
import { canSeeBadges, isPanelStudent } from '../../shared/roblox/classCode'
import { robloxRow } from '../robloxRows.js'
import RenderErrorBoundary from './RenderErrorBoundary'
import { SentToast, useSentNotes } from './TutorSentToast'
import { studentHealthProblem } from '../../shared/studentHealth'

// What a child in the Roblox Studio panel cannot be sent from their row. A hint goes from their window.
const NOT_IN_PANEL = {
  onThumbsUp: null,
  onNudge: null,
  onSendHint: null,
  onSendMessage: null,
  onRequestFullscreen: null,
}

export default function StudentGrid({
  students = [],
  // [{ tempId, typedName, joinedAt }] from listJoiningStudents(session.joiningStudents)
  joiningStudents = [],
  onAdmitJoining,
  lesson,
  lessonId,
  session,
  topics,
  onRename,
  onRemove,
  onGoLive,
  // This tab's RTDB connection, and the way to take the live view back after a drop.
  connected = null,
  onRestoreLive,
  onGoLiveForAll,
  onStopLive,
  onRemoteReset,
  onOverrideCheck,
  onDismissHelp,
  onHelpSeen, // tells a child in the Roblox panel "your tutor is on it"
  onPointAt, // points a child in the Roblox panel at a line of their script
  peerHelp = null,
  onSendToTopic,
  onSendTopicToAll,
  onTogglePaused,
  onSendToIndividual,
  onSendMessage,
  onSendHint,
  onSendVideoCallLink,
  onRequestTeacherEdit,
  onPushTeacherLiveCode,
  onCommitTeacherEdit,
  onCancelTeacherEdit,
  onRequestTeacherStage,
  onClearTeacherStage,
  onAddHighlight,
  onRemoveHighlight,
  onRevealSupportStage,
  onSetTeacherLiveReference,
  onPushTeacherPaneCommand,
  onSetCopyCodeOverride,
  onPushTeacherControlHighlight,
  onTeacherAnswerEdit,
  onPushTileHighlight,
  onRemoveTileHighlights,
  onClearTileHighlights,
  onRemoteRun,
  onReadPendingShare,
  onApproveShare,
  onDeclineShare,
  onRequestShareSnapshot,
  onRequestFullscreenAll,
  onRequestFullscreenStudent,
  onNudgeStudent,
  onThumbsUpStudent,
  onShowResponse,
  // Show it (src/shared/showIt.js): onShowIt(studentIds) / onStopShowIt(); both absent = off.
  onShowIt,
  onStopShowIt,
  // (view, index) => writes the tutor's Show it view choice (side / single + which build).
  onSetShowItView,
  // The Show it task's default view when the tutor has not chosen: 'side' or 'single'.
  showItDefaultView = 'side',
  onHideResponse,
  onSetShownResponseName,
  onNudgeAway,
  onSetAutoReveal,
  badgeSuggestions = null,
  onOpenBadgeSuggestions,
  onDecideBadge,
  onRevokeBadge,
  catalogueBadges = [],
  collapsed,
  onToggle,
  // { studentId, at } from TeacherView's side-quest panel: open that student's side-quest.
  openSideQuestRequest = null,
  openStudentRequest = null, // { studentId, at } from the Class health chip: open their modal
  // Tutor-only class roster status (summariseRosterStatus in src/shared/roster/rosterModel.js,
  // plus `needsClass` while a stock lesson's class isn't chosen) and the Match students opener.
  rosterStatus = null,
  onOpenRoster,
  // The tutor's Class menu (Focus Class, Highlight Class) from TeacherView, in the header.
  classControls = null,
}) {
  const [showExtraTools] = useExtraClassToolsOn()
  const joiningCount = joiningStudents.length
  const [expandedStudentId, setExpandedStudentId] = useState(null)
  const [showTopicsDialog, setShowTopicsDialog] = useState(false)
  const [editHeld, endRestore] = useLiveViewReconnect({
    cardId: students.some((st) => st.anonymousId === expandedStudentId) ? expandedStudentId : null,
    session,
    connected,
    restore: onRestoreLive,
  })
  const [fullscreenRequested, setFullscreenRequested] = useState(false)
  const [nudgedAway, setNudgedAway] = useState(false)
  const awayCount = students.filter((st) => st.online && st.windowFocused === false).length
  // Multi-award: select mode turns a card click into a selection toggle.
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  // What each student is doing now (src/app/studentActivity.js): the cards' "Now:" lines and
  // the class strip above the grid, whose groups the teacher can click to outline those cards.
  const activities = classActivities({ session, peerHelp, topics, lesson })
  const activitySummary = summariseClassActivities({ session, activities })
  // Hints two or more students are being shown on this task (src/app/studentHints.js). Not
  // during a session sandbox, whose runs aren't scored against the task.
  const commonHints =
    session?.state === 'sandbox' ? [] : summariseCommonHints(students, session?.currentTaskId)
  // The class's spread on the current task's rating (a confidence check: activities with a
  // ratingScale), from each student's mirrored answer. Not during a session sandbox.
  const ratedTask =
    session?.state === 'sandbox' ? null : findTaskById(lesson?.tasks, session?.currentTaskId)
  const ratingScale = ratedTask ? getTaskActivity(ratedTask)?.ratingScale : null
  const confidenceSpread = ratingScale ? tallyConfidenceSpread(students, ratingScale) : null
  const [highlightedGroup, setHighlightedGroup] = useState(null)
  const highlightedIds = new Set(
    [...activitySummary, ...commonHints, ...confidenceSpreadEntries(confidenceSpread)].find(
      (entry) => entry.group === highlightedGroup
    )?.studentIds ?? []
  )
  const studentNames = Object.fromEntries(
    students.map((student) => [student.anonymousId, student.displayName])
  )

  const [showBadgeDialog, setShowBadgeDialog] = useState(false)
  // The compact list (sketch v2, 8 Nov 2026): the row opened in place, help cards the tutor said
  // "I'm on it" to (they stay at the top, "You're helping"; sketch 17 Dec 2026), the Finished
  // filter, and the row menu's Award badge / Send hint / Message.
  const [openRowId, setOpenRowId] = useState(null)
  const [ackedHelp, setAckedHelp] = useState(() => new Set())
  const [finishedOnly, setFinishedOnly] = useState(false)
  const [awardFor, setAwardFor] = useState(null)
  const [compose, setCompose] = useState(null)
  // Tutor-side counters, advanced from each render's data (idempotent for the same data): the
  // needsYou error-run counter, when this screen first saw help / Away, when each student was
  // last seen active (tutor clock), and the list order.
  const errorRunsRef = useRef({})
  const seenAtRef = useRef({})
  const activityRef = useRef({})
  const orderRef = useRef(null)
  const selectedStudents = students.filter((st) => selectedIds.has(st.anonymousId))
  const suggestionCount = badgeSuggestions?.suggestions?.length ?? 0
  const sessionLive = session?.state === 'active' || session?.state === 'sandbox'
  // The header's ⋯ menu: occasional class actions, kept off the always-visible line.
  const showNudgeItem = !!onNudgeAway && (sessionLive || awayCount > 0)
  const showSuggestionsItem = !!onOpenBadgeSuggestions && (sessionLive || suggestionCount > 0)
  const selectable = students.filter(canSeeBadges)
  const showSelectItem = !!onDecideBadge && selectable.length > 0
  const showItMenuItem = !!onShowIt
  const showItNow = getShowIt(session)
  const showItReason = showItDisabledReason(students.length)
  // A panel child's build is in Studio, not here to show.
  const showItPicks = selectedStudents.filter((st) => !isPanelStudent(st))
  const overShowItMax = showItPicks.length > SHOW_IT_MAX
  // A picked child who said "not today" blocks Show it until they're unpicked (#302).
  const showItOptedOut = optedOutOf(showItPicks)
  const showReferenceItem = topics?.length > 0
  const showRosterItem = !!onOpenRoster
  const unmatchedCount = rosterStatus?.unmatchedIds?.length ?? 0
  const unmatchedIds = new Set(rosterStatus?.unmatchedIds ?? [])
  // Held on a cross-lesson carry task until their earlier-lesson work is found.
  const carryWaitingIds = new Set(rosterStatus?.carryWaitingIds ?? [])
  // Fullscreen All lives in the ⋯ menu with the other class actions (compact list, sketch v2).
  const showFullscreenItem = !!onRequestFullscreenAll && students.length > 0
  const hasClassMenu =
    showNudgeItem ||
    showSuggestionsItem ||
    showSelectItem ||
    showItMenuItem ||
    showReferenceItem ||
    showRosterItem ||
    showFullscreenItem
  const classMenuAttention =
    (showNudgeItem && awayCount > 0) || (showSuggestionsItem && suggestionCount > 0)

  function toggleSelected(studentId) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(studentId)) next.delete(studentId)
      else next.add(studentId)
      return next
    })
  }

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setShowBadgeDialog(false)
  }

  function handleNudgeAway() {
    onNudgeAway?.()
    setNudgedAway(true)
    setTimeout(() => setNudgedAway(false), 2000)
  }

  function handleRequestFullscreenAll() {
    onRequestFullscreenAll?.()
    setFullscreenRequested(true)
    setTimeout(() => setFullscreenRequested(false), 2000)
  }

  function handleExpand(student) {
    onGoLive?.(student.anonymousId)
    setExpandedStudentId(student.anonymousId)
    setSideQuestViewRequest(null)
  }

  // Opens a student's modal on their side-quest: their card's 🗺️ chip, or the side-quest panel
  // in TeacherView (`openSideQuestRequest`: { studentId, at }, a fresh object each click).
  const [sideQuestViewRequest, setSideQuestViewRequest] = useState(null)
  function handleOpenSideQuest(studentId) {
    if (!studentId) return
    // The modal lives in the open grid.
    if (collapsed) onToggle?.()
    onGoLive?.(studentId)
    setExpandedStudentId(studentId)
    setSideQuestViewRequest(Date.now())
  }
  const handleOpenSideQuestRef = useLatestRef(handleOpenSideQuest)
  useEffect(() => {
    if (openSideQuestRequest?.studentId) {
      handleOpenSideQuestRef.current(openSideQuestRequest.studentId)
    }
  }, [openSideQuestRequest, handleOpenSideQuestRef])

  // Class health chip's Open (like clicking their card); a request older than this mount is stale.
  const mountedAt = useRef(Date.now()).current
  const openRequested = useLatestRef(
    (id) => (collapsed && onToggle?.(), handleExpand({ anonymousId: id }))
  )
  useEffect(() => {
    const req = openStudentRequest
    if (req?.studentId && req.at >= mountedAt) openRequested.current(req.studentId)
  }, [openStudentRequest, openRequested, mountedAt])
  function handleClose() {
    onStopLive?.()
    setExpandedStudentId(null)
  }

  function handlePrev() {
    if (expandedIndex > 0) {
      const prevStudent = ordered[expandedIndex - 1]
      onGoLive?.(prevStudent.anonymousId)
      setExpandedStudentId(prevStudent.anonymousId)
    }
  }

  function handleNext() {
    if (expandedIndex < ordered.length - 1) {
      const nextStudent = ordered[expandedIndex + 1]
      onGoLive?.(nextStudent.anonymousId)
      setExpandedStudentId(nextStudent.anonymousId)
    }
  }

  const currentTask = findTaskById(lesson?.tasks, session?.currentTaskId)
  const isSessionSandbox = session?.state === 'sandbox'
  // The same rules as each card's chips (studentCheckStatus.js): a tutor override outranks
  // the run, a crash is "errored" not "failed", and an activity with its own marking counts
  // once submitted. The header used to count raw checkPassed only, so it disagreed with the
  // cards whenever a tutor had overridden a result (#242).
  const { statuses: checkStatuses, hasCheck } = classCheckStatuses({
    students,
    currentTask,
    isSessionSandbox,
  })
  const passedCount = checkStatuses.filter((status) => status.passed).length
  const errorCount = checkStatuses.filter((status) => status.errored).length
  const failedCount = checkStatuses.filter((status) => status.failed).length

  // Each row's one status (src/app/studentList.js). Stuck uses the Needs you rules (needsYou.js)
  // during a live lesson only, as the old Needs you strip did.
  const trackStuck = session?.state === 'active'
  const errorRuns = {}
  const rowStates = {}
  const robloxRows = {}
  const liveKeys = new Set()
  students.forEach((student, i) => {
    const id = student.anonymousId
    errorRuns[id] = nextErrorRuns(errorRunsRef.current[id], student)
    const needs = needsYouState(student, {
      taskId: session?.currentTaskId,
      hasCheck: trackStuck && hasCheck,
      errorRuns: trackStuck ? errorRuns[id] : undefined,
    })
    robloxRows[id] = robloxRow(student, {
      lesson,
      task: isSessionSandbox ? null : currentTask,
      state: classifyStudentRow(student, {
        checkStatus: checkStatuses[i],
        needs,
        errorRuns: errorRuns[id],
      }),
    })
    const { state } = robloxRows[id]
    rowStates[id] = state
    for (const key of [
      state.status === 'help' ? `${id}:help` : null,
      state.presence === 'away' ? `${id}:away` : null,
    ]) {
      if (!key) continue
      liveKeys.add(key)
      if (seenAtRef.current[key] == null) seenAtRef.current[key] = Date.now()
    }
    const raw = Math.max(Number(student.lastActivityAt) || 0, Number(student.lastRunAt) || 0)
    const seen = activityRef.current[id]
    if (raw && seen?.raw !== raw) {
      activityRef.current[id] = { raw, at: seen ? Date.now() : Math.min(Date.now(), raw) }
    }
  })
  // A momentary empty list (the session reloading, a reconnect) is not every student leaving:
  // keep the counters, so help times do not restart and "I'm on it" rows stay acked.
  if (students.length > 0) {
    errorRunsRef.current = errorRuns
    for (const key of Object.keys(seenAtRef.current)) {
      if (!liveKeys.has(key)) delete seenAtRef.current[key]
    }
  }
  const helpSince = (id) => seenAtRef.current[`${id}:help`] ?? null
  const isAcked = (id) => ackedHelp.has(`${id}:${helpSince(id)}`) || !!studentsById[id]?.helpSeenAt
  const order = orderStudentRows(students, {
    groupOf: (student) => rowGroup(rowStates[student.anonymousId]),
    prev: orderRef.current,
    pinnedId: openRowId,
  })
  orderRef.current = order
  const studentsById = Object.fromEntries(students.map((st) => [st.anonymousId, st]))
  // A hint, thumbs up or nudge from a row or the student window: a toast and a row marker.
  const sent = useSentNotes(studentsById)
  const sendHint = sent.wrap('hint', onSendHint)
  const thumbsUp = sent.wrap('thumbs', onThumbsUpStudent)
  const nudge = sent.wrap('nudge', onNudgeStudent)
  const ordered = order.ids.map((id) => studentsById[id]).filter(Boolean)
  const counts = summariseRowStates(Object.values(rowStates))
  const saysDone = Object.values(rowStates).filter((state) => state.status === 'says_done').length
  // The Finished filter only applies while someone is finished: when the count drops to 0 its
  // Show all control goes, so the filter goes with it (and is reset for next time).
  const finishedFilterOn = finishedOnly && counts.finished > 0
  // Help rows always show: the Finished filter narrows only the rows under it.
  const helpRows = ordered.filter((st) => order.groups[st.anonymousId] === 0)
  const otherRows = ordered.filter(
    (st) =>
      order.groups[st.anonymousId] !== 0 &&
      (!finishedFilterOn || rowStates[st.anonymousId]?.status === 'finished')
  )
  // Python stuck / screen error (students/{id}/health, R3), beside the offline count: over
  // exactly the rows on screen, with the rows' own chip test (studentHealthProblem, online only),
  // so the header and the chips always agree (third review, 10 Nov).
  const healthProblems = [...helpRows, ...otherRows].map(studentHealthProblem)
  const pythonStuckCount = healthProblems.filter((p) => p === 'python_stuck').length
  const screenErrorCount = healthProblems.filter((p) => p === 'screen_error').length
  useEffect(() => {
    if (finishedOnly && counts.finished === 0) setFinishedOnly(false)
  }, [finishedOnly, counts.finished])
  // Composed lessons need the task's own module (getEffectiveLessonForTask), as StudentCard does.
  const taskContext = currentTask
    ? deriveTaskContext(getEffectiveLessonForTask(lesson, currentTask), currentTask, session)
    : null
  const sameOutput = sameOutputSummary(students, { isInformation: !!taskContext?.isInformation })
  const isCodeTask =
    !!taskContext && !taskContext.isInformation && !taskContext.isActivity && !taskContext.isQuiz
  const expandedIndex = ordered.findIndex((st) => st.anonymousId === expandedStudentId)
  const expandedStudent = expandedIndex >= 0 ? ordered[expandedIndex] : null

  if (collapsed) {
    const runCount = students.filter((s) => s.lastRunStatus != null).length
    const helpCount = students.filter((st) => st.needsHelp).length
    const shareCount = students.filter((st) => st.shareRequestedAt != null).length

    // The whole rail opens the panel (a tablet folds the grid here by default), and the
    // button at the top says so in words, not just an arrow.
    return (
      <div
        style={s.collapsedWrap}
        onClick={onToggle}
        data-testid="student-grid-rail"
        title="Show the students panel"
      >
        <button
          type="button"
          style={s.collapseBtn}
          onClick={(event) => {
            event.stopPropagation()
            onToggle?.()
          }}
          title="Show Students"
          aria-label="Show the students panel"
        >
          <span aria-hidden="true">‹</span>
          <span style={s.collapseBtnText}>Show</span>
        </button>

        <div style={s.collapsedStat}>
          <span style={{ ...s.collapsedBadge, background: 'var(--colour-primary)' }}>
            {students.length}
          </span>
          <span style={s.collapsedStatLabel}>joined</span>
        </div>

        {joiningCount > 0 && (
          <div style={s.collapsedStat}>
            <span style={{ ...s.collapsedBadge, background: '#f59e0b' }}>{joiningCount}</span>
            <span style={s.collapsedStatLabel}>joining</span>
          </div>
        )}

        {students.length > 0 && (
          <div style={s.collapsedStat}>
            <span style={{ ...s.collapsedBadge, background: '#6b7280' }}>{runCount}</span>
            <span style={s.collapsedStatLabel}>run</span>
          </div>
        )}

        {students.length > 0 && hasCheck && passedCount > 0 && (
          <div style={s.collapsedStat}>
            <span style={{ ...s.collapsedBadge, background: 'var(--colour-success)' }}>
              {passedCount}
            </span>
            <span style={s.collapsedStatLabel}>passed</span>
          </div>
        )}

        {students.length > 0 && hasCheck && failedCount > 0 && (
          <div style={s.collapsedStat}>
            <span style={{ ...s.collapsedBadge, background: 'var(--colour-error)' }}>
              {failedCount}
            </span>
            <span style={s.collapsedStatLabel}>failed</span>
          </div>
        )}

        {students.length > 0 && errorCount > 0 && (
          <div style={s.collapsedStat}>
            <span style={{ ...s.collapsedBadge, background: '#ea580c' }}>{errorCount}</span>
            <span style={s.collapsedStatLabel}>errored</span>
          </div>
        )}

        {/* Asks that need the tutor, so a folded panel never hides them. */}
        {helpCount > 0 && (
          <div style={s.collapsedStat} title="Students asking for help">
            <span style={{ ...s.collapsedBadge, background: '#f59e0b' }}>{helpCount}</span>
            <span style={s.collapsedStatLabel}>✋ help</span>
          </div>
        )}
        {shareCount > 0 && (
          <div style={s.collapsedStat} title="Students who want to share their work">
            <span style={{ ...s.collapsedBadge, background: '#0d9488' }}>{shareCount}</span>
            <span style={s.collapsedStatLabel}>📤 share</span>
          </div>
        )}

        {suggestionCount > 0 && (
          <div style={s.collapsedStat} title="Badge suggestions waiting">
            <span style={{ ...s.collapsedBadge, background: 'var(--colour-primary)' }}>
              {suggestionCount}
            </span>
            <span style={s.collapsedStatLabel}>🏅</span>
          </div>
        )}

        <span style={s.collapsedLabel}>Students</span>
      </div>
    )
  }

  // The header's ⋯ menu (occasional class actions).
  const classMenu = (
    <DropdownMenu
      label="⋯"
      caret={false}
      buttonClassName=""
      buttonStyle={s.moreBtn}
      ariaLabel={
        classMenuAttention ? 'More class actions (something needs attention)' : 'More class actions'
      }
      title="More class actions"
      indicator={classMenuAttention}
      panelStyle={s.menuPanel}
    >
      {(close) => (
        <>
          {showNudgeItem && (
            <button
              type="button"
              style={s.menuItem}
              disabled={awayCount === 0}
              onClick={() => {
                close()
                handleNudgeAway()
              }}
              title="Flash the tab and chime for every student whose window isn't focused"
            >
              🔔 Nudge Away ({awayCount})
            </button>
          )}
          {showSuggestionsItem && (
            <button
              type="button"
              style={s.menuItem}
              onClick={() => {
                close()
                onOpenBadgeSuggestions()
              }}
              title="Open the badge suggestions panel"
              aria-label={`Badge suggestions: ${suggestionCount} pending`}
            >
              🏅 Suggestions ({suggestionCount})
            </button>
          )}
          {showSelectItem && (
            <button
              type="button"
              style={s.menuItem}
              aria-pressed={selectMode}
              onClick={() => {
                close()
                if (selectMode) exitSelectMode()
                else setSelectMode(true)
              }}
              title="Select several students to award a badge to all of them at once"
            >
              {selectMode ? '☑ Done selecting' : '☑ Select'}
            </button>
          )}
          {showItMenuItem && (
            <button
              type="button"
              style={s.menuItem}
              disabled={!!showItReason}
              onClick={() => {
                close()
                setSelectMode(true)
              }}
              title={
                showItReason ??
                `Pick up to ${SHOW_IT_MAX} students to show their builds to the class`
              }
            >
              📺 Show it{showItReason ? ` (${showItReason})` : ''}
            </button>
          )}
          {showRosterItem && (
            <button
              type="button"
              style={s.menuItem}
              onClick={() => {
                close()
                onOpenRoster()
              }}
              title="Match each student to their name on the class list"
            >
              👥 Match students
            </button>
          )}
          {showFullscreenItem && (
            <button
              type="button"
              style={s.menuItem}
              onClick={() => {
                close()
                handleRequestFullscreenAll()
              }}
              title="Ask all students to go fullscreen (each student must click a prompt to accept)"
            >
              ⛶ Fullscreen All
            </button>
          )}
          {showReferenceItem && (
            <button
              type="button"
              style={s.menuItem}
              onClick={() => {
                close()
                setShowTopicsDialog(true)
              }}
              title="Open topic library"
            >
              📖 Reference
            </button>
          )}
        </>
      )}
    </DropdownMenu>
  )

  // The header's plain count line (finished, stuck, failed, error, away, offline): it replaces
  // the old check / cross / warning chips and the Needs you strip's Finished line.
  const summaryParts = [
    saysDone > 0 && {
      key: 'says_done',
      text: `${saysDone} ${saysDone === 1 ? 'says' : 'say'} done`,
      title: 'Pressed I’ve done it in Roblox Studio',
    },
    counts.finished > 0 && {
      key: 'finished',
      text: `${counts.finished} finished`,
      title: 'Students who passed the completion check',
    },
    counts.stuck > 0 && {
      key: 'stuck',
      text: `${counts.stuck} stuck`,
      title: 'Failed the check 3 times in a row, or the same error 3 runs in a row',
    },
    counts.failed > 0 && {
      key: 'failed',
      text: `${counts.failed} failed`,
      title: 'Students who failed the completion check',
    },
    counts.error > 0 && {
      key: 'error',
      text: `${counts.error} error`,
      title: 'Students whose latest run crashed with an error',
    },
    counts.away > 0 && {
      key: 'away',
      text: `${counts.away} away`,
      title: 'Online, but their tab is not focused',
    },
    counts.offline > 0 && { key: 'offline', text: `${counts.offline} offline`, title: 'Offline' },
    pythonStuckCount > 0 && {
      key: 'python_stuck',
      text: `${pythonStuckCount} Python stuck`,
      title: 'Python stopped working on their screen: they see a Reload button',
    },
    screenErrorCount > 0 && {
      key: 'screen_error',
      text: `${screenErrorCount} screen error`,
      title: 'Part of their screen hit an error: they see a Try again button',
    },
  ].filter(Boolean)

  // The status row under the title: the count line, roster and joining chips, Fullscreen All.
  const hasStatusRow =
    joiningCount > 0 ||
    (!!onOpenRoster &&
      (unmatchedCount > 0 || !!rosterStatus?.needsClass || carryWaitingIds.size > 0)) ||
    summaryParts.length > 0 ||
    !!sameOutput ||
    nudgedAway ||
    fullscreenRequested

  const openId = openRowId && studentsById[openRowId] ? openRowId : null

  function renderRow(student) {
    const id = student.anonymousId
    const state = rowStates[id]
    // One row's render error stays in that row (R2); the rest of the class list keeps working.
    // resetKey: the student's raw session snapshot (a new object only when their data changes),
    // so a broken row recovers by itself when good data arrives; the status without a session.
    return (
      <RenderErrorBoundary
        key={id}
        variant="tutor"
        compact
        resetKey={session?.students?.[id] ?? state.status}
        label={`${student.displayName ?? 'This student'}'s card`}
      >
        <StudentListRow
          student={student}
          state={state}
          lesson={lesson}
          session={session}
          since={
            state.status === 'help' ? helpSince(id) : (seenAtRef.current[`${id}:away`] ?? null)
          }
          activityAt={activityRef.current[id]?.at ?? null}
          helpAcked={isAcked(id)}
          onAckHelp={(studentId) => {
            setAckedHelp((prev) => new Set(prev).add(`${studentId}:${helpSince(studentId)}`))
            onHelpSeen?.(studentId)
          }}
          roblox={robloxRows[id]}
          open={openId === id}
          onToggleOpen={(studentId) =>
            setOpenRowId((prev) => (prev === studentId ? null : studentId))
          }
          onOpenStudent={handleExpand}
          onThumbsUp={thumbsUp}
          onNudge={nudge}
          sent={sent.marks[id] ?? null}
          onRename={onRename}
          onRemove={onRemove}
          onAwardBadge={onDecideBadge && canSeeBadges(student) ? setAwardFor : null}
          onSendHint={onSendHint ? (st) => setCompose({ kind: 'hint', student: st }) : null}
          onSendMessage={
            onSendMessage ? (st) => setCompose({ kind: 'message', student: st }) : null
          }
          onRequestFullscreen={onRequestFullscreenStudent}
          onOpenSideQuest={handleOpenSideQuest}
          onOpenRoster={onOpenRoster}
          selectMode={selectMode && canSeeBadges(student)}
          selected={selectedIds.has(id)}
          onToggleSelect={toggleSelected}
          highlighted={highlightedIds.has(id)}
          live={session?.activeStudentView === id}
          activities={activities[id] ?? []}
          rosterUnmatched={unmatchedIds.has(id)}
          carryWaiting={carryWaitingIds.has(id)}
          badgePendingCount={badgeSuggestions?.pendingCountByStudent?.[id] ?? 0}
          isCodeTask={isCodeTask}
          isInformation={!!taskContext?.isInformation}
          // The More fold (StudentCard variant="detail") has no Nudge, Thumbs up or one-tap
          // Award: the row's icons and the suggestions panel are their homes (Deep Review U7).
          cardProps={{
            lessonId,
            onShowResponse,
            onHideResponse,
            onSetShownResponseName,
            badgeAwardedCount: badgeSuggestions?.awardedCountByStudent?.[id] ?? 0,
            rosterName: rosterStatus?.namesByStudent?.[id] ?? null,
          }}
          {...(isPanelStudent(student) ? NOT_IN_PANEL : null)}
        />
      </RenderErrorBoundary>
    )
  }

  return (
    <div style={s.wrap} data-testid="student-grid">
      {/* Two rows, so nothing prints over the title at any panel width (HSC Audit, Visual
          Review #3). The title line holds the title and count, a ⋯ menu for the occasional
          class actions (its dot means someone is Away or a badge suggestion is waiting) and
          the collapse arrow. The status row under it holds the joining / roster chips, the
          plain count line and the same-output line, and wraps rather than overlapping. */}
      <div style={s.header} data-testid="student-grid-header">
        <span style={s.titleGroup}>
          <span style={s.label}>
            Students <span style={s.labelCount}>({students.length})</span>
          </span>
          {counts.help > 0 && (
            <span style={s.helpChip} data-testid="help-count" title="Students asking for help">
              ✋ {counts.help} need{counts.help === 1 ? 's' : ''} help
            </span>
          )}
        </span>
        <div style={s.headerRight}>
          {classControls}
          {hasClassMenu && classMenu}
          <button style={s.toggleBtn} onClick={onToggle} title="Collapse Students">
            ›
          </button>
        </div>
      </div>

      {hasStatusRow && (
        <div style={s.statusRow} data-testid="student-grid-status-row">
          {joiningCount > 0 && (
            <span
              style={{ ...s.checkCountBadge, background: '#f59e0b' }}
              title={`${joiningCount} student${joiningCount === 1 ? '' : 's'} entering their name`}
            >
              {joiningCount} joining…
            </span>
          )}
          {onOpenRoster &&
            (unmatchedCount > 0 || rosterStatus?.needsClass || carryWaitingIds.size > 0) && (
              <button
                type="button"
                style={{ ...s.checkCountBadge, ...s.rosterChip }}
                onClick={onOpenRoster}
                title={[
                  rosterStatus?.needsClass
                    ? 'Pick the class you are teaching, to save students’ work to the class list'
                    : 'Students not yet matched to the class list (their work is not being saved)',
                  carryWaitingIds.size > 0
                    ? `${carryWaitingIds.size} waiting for their work from an earlier lesson`
                    : null,
                ]
                  .filter(Boolean)
                  .join('. ')}
              >
                👥 {rosterStatus?.needsClass ? 'Pick class' : `${unmatchedCount} unmatched`}
                {carryWaitingIds.size > 0 ? ` · ⏳ ${carryWaitingIds.size}` : ''}
              </button>
            )}
          {summaryParts.length > 0 && (
            <span style={s.summary} data-testid="student-list-summary">
              {summaryParts.map((part) => (
                <span key={part.key} title={part.title} style={s.summaryPart}>
                  {part.text}
                </span>
              ))}
            </span>
          )}
          {nudgedAway && (
            <span style={s.headerNote} role="status">
              ✓ Nudged
            </span>
          )}
          {fullscreenRequested && (
            <span style={s.headerNote} role="status">
              ✓ Fullscreen requested
            </span>
          )}
          {sameOutput && (
            <span
              style={s.sameOutput}
              data-testid="same-output"
              title={sameOutput.studentIds.map((id) => studentNames[id]).join(', ')}
            >
              {sameOutput.count} show the same output:{' '}
              <code style={s.sameOutputText}>{sameOutput.text}</code>
            </span>
          )}
        </div>
      )}

      <JoiningStudentsList joiningStudents={joiningStudents} onAdmit={onAdmitJoining} />

      {students.length === 0 ? (
        <div style={s.empty}>
          <p>
            {joiningCount > 0
              ? 'No one has joined yet. Wait for them to press Join, or pull them in above.'
              : 'No students yet.'}
          </p>
          {joiningCount === 0 && (
            <p style={{ fontSize: '0.85rem', opacity: 0.7, marginTop: 6 }}>
              Share the lesson link to invite students.
            </p>
          )}
        </div>
      ) : (
        <>
          {showItNow && onStopShowIt && (
            <div style={s.selectBar} role="status" data-testid="show-it-active">
              <span style={s.selectCount}>
                📺 Showing {showItNow.studentIds.length}{' '}
                {showItNow.studentIds.length === 1 ? 'build' : 'builds'} to the class
              </span>
              {onSetShowItView && showItNow.studentIds.length > 1 && (
                <ShowItControls
                  view={showItNow.view ?? showItDefaultView}
                  index={clampShowItIndex(showItNow.index, showItNow.studentIds.length)}
                  count={showItNow.studentIds.length}
                  onSetView={(view, index) =>
                    Promise.resolve(onSetShowItView(view, index)).catch((err) =>
                      console.warn('Could not change the Show it view:', err)
                    )
                  }
                />
              )}
              <button
                type="button"
                className="btn-danger"
                style={s.selectBtn}
                onClick={() =>
                  Promise.resolve(onStopShowIt()).catch((err) =>
                    console.warn('Could not stop Show it:', err)
                  )
                }
              >
                ■ Stop showing
              </button>
            </div>
          )}
          {selectMode && (
            <div style={s.selectBar} role="toolbar" aria-label="Selected students">
              <span style={s.selectCount} aria-live="polite">
                {selectedStudents.length} selected
              </span>
              <button
                type="button"
                className="btn-ghost-outline"
                style={s.selectBtn}
                onClick={() =>
                  setSelectedIds(
                    selectedStudents.length === selectable.length
                      ? new Set()
                      : new Set(selectable.map((st) => st.anonymousId))
                  )
                }
              >
                {selectedStudents.length === selectable.length ? 'Clear' : 'All'}
              </button>
              {onDecideBadge && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={s.selectBtn}
                  disabled={selectedStudents.length === 0}
                  onClick={() => setShowBadgeDialog(true)}
                >
                  🏅 Award badge
                </button>
              )}
              {onShowIt && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={s.selectBtn}
                  disabled={showItPicks.length === 0 || overShowItMax || showItOptedOut.length > 0}
                  title={
                    overShowItMax
                      ? `Pick up to ${SHOW_IT_MAX} students`
                      : showItOptedOut.length > 0
                        ? `${showItOptedOut.map((st) => st.displayName ?? st.name).join(', ')} said not today (🙈): unpick them to show the others`
                        : 'Show these builds side by side on the big screen and on every student screen, names hidden'
                  }
                  onClick={() => {
                    Promise.resolve(onShowIt(showItPicks.map((st) => st.anonymousId)))
                      .catch((err) => console.warn('Could not start Show it:', err))
                      .finally(exitSelectMode)
                  }}
                >
                  {overShowItMax
                    ? `📺 Show it (max ${SHOW_IT_MAX})`
                    : showItOptedOut.length > 0
                      ? '📺 Show it (🙈 not today)'
                      : '📺 Show it'}
                </button>
              )}
              <button
                type="button"
                className="btn-ghost-outline"
                style={s.selectBtn}
                onClick={exitSelectMode}
              >
                Done
              </button>
            </div>
          )}
          <ClassActivityStrip
            entries={activitySummary}
            names={studentNames}
            highlighted={highlightedIds.size > 0 ? highlightedGroup : null}
            onHighlight={setHighlightedGroup}
          />
          <CommonHintsStrip
            entries={commonHints}
            names={studentNames}
            highlighted={highlightedIds.size > 0 ? highlightedGroup : null}
            onHighlight={setHighlightedGroup}
          />
          <ConfidenceSpreadStrip
            spread={confidenceSpread}
            names={studentNames}
            highlighted={highlightedIds.size > 0 ? highlightedGroup : null}
            onHighlight={setHighlightedGroup}
          />
          {/* One compact row per student: help cards first (Help <name>, I'm on it), then the
              share requests, the Finished filter, everyone else, and offline last. */}
          <div style={s.list} data-testid="student-list">
            {helpRows.map(renderRow)}
            {onReadPendingShare && (
              <ShareRequestsBanner
                compact
                students={students}
                onReview={handleExpand}
                onDecline={onDeclineShare}
              />
            )}
            {counts.finished > 0 && (
              <div style={s.finishedLine} data-testid="finished-filter">
                <span>
                  <span aria-hidden="true">✓</span> Finished ({counts.finished})
                </span>
                <button
                  type="button"
                  style={s.finishedBtn}
                  aria-pressed={finishedFilterOn}
                  onClick={() => setFinishedOnly(!finishedFilterOn)}
                  title={
                    finishedFilterOn
                      ? 'Show every student again'
                      : 'Show only the students who finished'
                  }
                >
                  {finishedFilterOn ? 'Show all' : 'Show'}
                </button>
              </div>
            )}
            {otherRows.map(renderRow)}
          </div>
        </>
      )}

      {awardFor && onDecideBadge && (
        <BadgeAwardDialog
          students={[{ anonymousId: awardFor.anonymousId, displayName: awardFor.displayName }]}
          decisions={session?.badges ?? {}}
          catalogueBadges={catalogueBadges}
          suggestions={badgeSuggestions?.suggestions ?? []}
          taskId={session?.currentTaskId ?? null}
          onDecideBadge={onDecideBadge}
          onRevokeBadge={onRevokeBadge}
          onClose={() => setAwardFor(null)}
        />
      )}

      {/* The row menu's Send hint and Message: the student window's own compose box and
          handlers (StudentModal.jsx), without opening the window. */}
      {compose?.kind === 'hint' && onSendHint && (
        <MessageCompose
          variant="hint"
          student={compose.student}
          isOpen
          onSendMessage={(id, text) => sendHint(id, text, session?.currentTaskId ?? null)}
          onClose={() => setCompose(null)}
        />
      )}
      {compose?.kind === 'message' && onSendMessage && (
        <MessageCompose
          student={compose.student}
          isOpen
          onSendMessage={onSendMessage}
          onClose={() => setCompose(null)}
        />
      )}

      {showBadgeDialog && onDecideBadge && selectedStudents.length > 0 && (
        <BadgeAwardDialog
          students={selectedStudents.map((st) => ({
            anonymousId: st.anonymousId,
            displayName: st.displayName,
          }))}
          decisions={session?.badges ?? {}}
          catalogueBadges={catalogueBadges}
          suggestions={badgeSuggestions?.suggestions ?? []}
          taskId={session?.currentTaskId ?? null}
          onDecideBadge={onDecideBadge}
          onClose={() => setShowBadgeDialog(false)}
        />
      )}

      {/* Hidden unless "Show extra class tools" is on, but always shown while paused so the
          tutor can resume. */}
      {onTogglePaused &&
        (showExtraTools || session?.isPaused) &&
        (session?.state === 'active' || session?.state === 'sandbox') && (
          <div style={s.pauseRow}>
            <button
              className={session?.isPaused ? 'btn-paused' : 'btn-ghost-outline'}
              style={s.pauseBtn}
              onClick={onTogglePaused}
            >
              {session?.isPaused ? 'Resume Coding' : 'Pause Coding'}
            </button>
          </div>
        )}

      {showTopicsDialog && topics?.length > 0 && (
        <TopicLibraryDialog
          topics={topics}
          onClose={() => setShowTopicsDialog(false)}
          renderMarkdown={({ content, textScale, topicType }) => (
            <MarkdownRenderer content={content} textScale={textScale} topicType={topicType} />
          )}
          students={students}
          onSendToAll={onSendTopicToAll}
          onSendToIndividual={onSendToIndividual}
        />
      )}

      {isPanelStudent(expandedStudent) && (
        <PanelStudentWindow
          student={expandedStudent}
          task={isSessionSandbox ? null : currentTask}
          lesson={lesson}
          row={robloxRows[expandedStudentId]}
          onSendHint={sendHint}
          badges={listMyMoments(session?.badges, expandedStudentId, catalogueBadges)}
          onAwardBadge={onDecideBadge ? setAwardFor : null}
          onHelpSeen={onHelpSeen}
          onPointAt={onPointAt}
          onDismissHelp={() => onDismissHelp?.(expandedStudentId)}
          onClose={handleClose}
          onPrev={expandedIndex > 0 ? handlePrev : null}
          onNext={expandedIndex < ordered.length - 1 ? handleNext : null}
        />
      )}
      {expandedStudent && !isPanelStudent(expandedStudent) && (
        <StudentModal
          student={expandedStudent}
          lesson={lesson}
          session={session}
          topics={topics}
          isLive={session?.activeStudentView === expandedStudent.anonymousId}
          editHeld={editHeld}
          isLiveForAll={session?.teacherLive?.sourceStudentId === expandedStudent.anonymousId}
          onGoLiveForAll={(mode) => onGoLiveForAll?.(expandedStudent, mode)}
          isLiveForAllPanel={session?.teacherLive?.mode === 'panel'}
          onStopLive={() => (endRestore(), onStopLive?.())}
          onClose={handleClose}
          hasPrev={expandedIndex > 0}
          hasNext={expandedIndex < ordered.length - 1}
          onPrev={handlePrev}
          onNext={handleNext}
          onRemoteReset={onRemoteReset}
          onOverrideCheck={onOverrideCheck}
          onDismissHelp={onDismissHelp}
          peerHelp={peerHelp}
          onSendToTopic={onSendToTopic}
          onSendTopicToAll={onSendTopicToAll}
          onSendMessage={onSendMessage}
          onSendHint={sendHint}
          onSendVideoCallLink={onSendVideoCallLink}
          onRequestTeacherEdit={onRequestTeacherEdit}
          onPushTeacherLiveCode={onPushTeacherLiveCode}
          onCommitTeacherEdit={onCommitTeacherEdit}
          onCancelTeacherEdit={onCancelTeacherEdit}
          onRequestTeacherStage={onRequestTeacherStage}
          onClearTeacherStage={onClearTeacherStage}
          onAddHighlight={onAddHighlight}
          onRemoveHighlight={onRemoveHighlight}
          onRevealSupportStage={onRevealSupportStage}
          onSetTeacherLiveReference={onSetTeacherLiveReference}
          onPushTeacherPaneCommand={onPushTeacherPaneCommand}
          onSetCopyCodeOverride={onSetCopyCodeOverride}
          onPushTeacherControlHighlight={onPushTeacherControlHighlight}
          onTeacherAnswerEdit={onTeacherAnswerEdit}
          onPushTileHighlight={onPushTileHighlight}
          onRemoveTileHighlights={onRemoveTileHighlights}
          onClearTileHighlights={onClearTileHighlights}
          onRemoteRun={onRemoteRun}
          onReadPendingShare={onReadPendingShare}
          onApproveShare={onApproveShare}
          onDeclineShare={onDeclineShare}
          onRequestShareSnapshot={onRequestShareSnapshot}
          onRequestFullscreen={onRequestFullscreenStudent}
          onNudge={nudge}
          onThumbsUp={thumbsUp}
          onSetAutoReveal={onSetAutoReveal}
          onDecideBadge={onDecideBadge}
          onRevokeBadge={onRevokeBadge}
          catalogueBadges={catalogueBadges}
          badgeSuggestions={badgeSuggestions?.suggestions ?? []}
          sideQuestViewRequest={sideQuestViewRequest}
          rosterName={rosterStatus?.namesByStudent?.[expandedStudent.anonymousId] ?? null}
          typingEntries={
            rosterStatus?.typingEntriesByStudent?.[expandedStudent.anonymousId] ?? null
          }
          carryWaiting={carryWaitingIds.has(expandedStudent.anonymousId)}
          onUseCarryStarter={
            rosterStatus?.onUseCarryStarter
              ? () => rosterStatus.onUseCarryStarter([expandedStudent.anonymousId])
              : null
          }
          position={expandedIndex + 1}
          total={ordered.length}
          commonHints={commonHints}
        />
      )}
      <SentToast toast={sent.toast} />
    </div>
  )
}

const s = {
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
  },
  header: {
    background: 'var(--colour-primary)',
    color: '#fff',
    padding: '0 8px 0 12px',
    height: 44,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'nowrap',
    minWidth: 0,
    flexShrink: 0,
  },
  headerRight: {
    display: 'flex',
    gap: 4,
    alignItems: 'center',
    flexWrap: 'nowrap',
    justifyContent: 'flex-end',
    flexShrink: 0,
  },
  // Under the title: the count chips (left) and Fullscreen All (right). Wraps onto a second
  // line in a narrow panel instead of overlapping.
  statusRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    padding: '6px 10px',
    background: 'var(--colour-primary-dark)',
    color: '#fff',
    flexShrink: 0,
  },
  label: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.85rem',
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  labelCount: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    opacity: 0.85,
  },
  headerNote: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    opacity: 0.9,
  },
  moreBtn: {
    background: 'rgba(255,255,255,0.18)',
    border: 'none',
    color: '#fff',
    fontSize: '1rem',
    fontWeight: 700,
    cursor: 'pointer',
    padding: '2px 8px',
    lineHeight: 1,
    borderRadius: 4,
  },
  menuPanel: { minWidth: 210, padding: 8, gap: 4 },
  menuItem: {
    width: '100%',
    padding: '7px 12px',
    background: 'rgba(98,34,204,0.06)',
    color: 'var(--colour-primary-dark)',
    border: '1px solid rgba(98,34,204,0.18)',
    borderRadius: 6,
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: 13,
    cursor: 'pointer',
    textAlign: 'left',
    whiteSpace: 'nowrap',
  },
  rosterChip: {
    background: '#0f766e',
    border: 'none',
    cursor: 'pointer',
  },
  checkCountBadge: {
    color: '#fff',
    borderRadius: 999,
    padding: '2px 8px',
    fontSize: '0.78rem',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    lineHeight: 1.25,
    whiteSpace: 'nowrap',
  },
  // One column of compact rows (StudentListRow), 2px apart.
  list: {
    flex: 1,
    overflowY: 'auto',
    padding: '4px 6px 6px',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  titleGroup: { display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 },
  helpChip: {
    background: '#f59e0b',
    color: '#fff',
    borderRadius: 999,
    padding: '2px 6px',
    fontFamily: 'var(--font-body)',
    fontSize: '0.68rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    minWidth: 0,
  },
  summary: {
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 0,
    fontFamily: 'var(--font-body)',
    fontSize: '0.74rem',
    fontWeight: 600,
    minWidth: 0,
  },
  summaryPart: { whiteSpace: 'nowrap' },
  sameOutput: {
    flexBasis: '100%',
    fontFamily: 'var(--font-body)',
    fontSize: '0.74rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  sameOutputText: {
    fontFamily: "'JetBrains Mono', monospace",
    background: 'rgba(255,255,255,0.18)',
    borderRadius: 3,
    padding: '0 4px',
  },
  finishedLine: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    height: 24,
    padding: '0 8px',
    borderRadius: 6,
    background: 'var(--colour-success-bg, #ecfdf5)',
    color: 'var(--colour-success-text)',
    fontFamily: 'var(--font-body)',
    fontSize: '0.76rem',
    fontWeight: 700,
  },
  finishedBtn: {
    background: 'none',
    border: 'none',
    padding: 0,
    color: 'var(--colour-success-text)',
    fontFamily: 'var(--font-body)',
    fontSize: '0.76rem',
    fontWeight: 700,
    textDecoration: 'underline',
    cursor: 'pointer',
  },
  empty: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    color: '#6b7280',
    fontFamily: 'var(--font-body)',
    fontSize: '0.92rem',
    textAlign: 'center',
  },
  toggleBtn: {
    background: 'transparent',
    border: 'none',
    color: 'rgba(255,255,255,0.8)',
    fontSize: '1.1rem',
    cursor: 'pointer',
    padding: '0 4px',
    lineHeight: 1,
    borderRadius: 3,
  },
  selectBar: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    padding: '6px 10px',
    background: 'var(--ui-surface-tint)',
    borderBottom: '1px solid var(--ui-border)',
  },
  selectCount: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.8rem',
    fontWeight: 600,
    color: 'var(--colour-primary)',
    marginRight: 'auto',
  },
  selectBtn: { fontSize: 12, padding: '4px 10px' },
  pauseRow: {
    flexShrink: 0,
    borderTop: '1px solid #e5e7eb',
    padding: '8px 10px',
    background: '#fafafa',
  },
  pauseBtn: {
    width: '100%',
    fontSize: '0.82rem',
    padding: '7px 12px',
  },
  collapsedWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    height: '100%',
    background: '#fff',
    borderLeft: '1px solid #e5e7eb',
    paddingTop: 8,
    gap: 8,
    cursor: 'pointer',
  },
  // At least 40px each way, so it is easy to tap on a tablet.
  collapseBtn: {
    background: 'var(--colour-primary)',
    border: 'none',
    color: '#fff',
    fontSize: '1.1rem',
    cursor: 'pointer',
    width: 40,
    minHeight: 44,
    borderRadius: 6,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    padding: '4px 0',
    lineHeight: 1,
  },
  collapseBtnText: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.62rem',
    fontWeight: 700,
  },
  collapsedLabel: {
    writingMode: 'vertical-rl',
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.75rem',
    letterSpacing: '0.05em',
    color: 'var(--colour-primary)',
    opacity: 0.6,
    userSelect: 'none',
    marginTop: 4,
  },
  collapsedStat: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    marginTop: 6,
  },
  collapsedBadge: {
    color: '#fff',
    borderRadius: 10,
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.8rem',
    minWidth: 22,
    height: 22,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0 5px',
  },
  collapsedStatLabel: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.68rem',
    fontWeight: 600,
    color: 'var(--colour-muted)',
    textAlign: 'center',
  },
}
