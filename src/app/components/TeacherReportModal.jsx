import React, { useMemo, useState } from 'react'
import { anonymizeSessionReport, reportToYamlText } from '../../shared/lessonReport'
import { StarRatingDisplay } from './StarRatingFeedbackFields'
import AfterClassFeedbackForm from './AfterClassFeedbackForm'
import {
  CodingMomentsSection,
  QuizGroupsSection,
  StudentBadgeDetails,
  TeacherSandboxSection,
} from './ReportBadgeSections'
import ReportPollsSection from './polls/ReportPollsSection'
import ReportShareLinksSection from './ReportShareLinksSection'
import { reportConfidenceScale } from '../../shared/confidenceScale'
import {
  formatErrorStudents,
  formatFirstRealPass,
  formatReportDuration as formatDuration,
  formatTimeToFirstEdit,
  formatTopicOpens,
  studentTaskSignalLabels,
} from '../reportBadgeFormat'
import NamedBadgeExportButton from './NamedBadgeExportButton'
import { FilmedLine, FilmedMark } from '../recording/FilmedLine'
import { filmedTasks } from '../recording/filmedTasks'

function renderSubmission(submission) {
  if (submission == null) return '(none)'
  if (typeof submission === 'string') return submission
  try {
    return JSON.stringify(submission, null, 2)
  } catch {
    return String(submission)
  }
}

function formatFinalResult(task) {
  if (task.finalResult === 'not_attempted' || task.finalResult === 'not attempted')
    return 'Not attempted'
  if (task.finalResult === 'not_applicable') return task.completed ? 'Answered' : 'No response'
  if (task.finalResult === 'overridden_failed') return 'Overridden'
  if (task.finalResult === 'overridden_unattempted') return 'Skipped'
  // Graded without a run when the teacher moved the class on (src/shared/autoCheck.js).
  if (task.finalResult === 'auto_passed') return 'Correct (auto-checked)'
  if (task.finalResult === 'auto_failed') return 'Incorrect (auto-checked)'
  if (task.finalResult === 'auto_not_run') return 'Not run'
  if (task.completed && task.teacherAssisted) return 'Passed (teacher assisted)'
  return task.completed ? 'Passed' : 'Failed'
}

function resultBadgeStyle(task) {
  if (task.finalResult === 'not_applicable') return task.completed ? s.badgeInfo : s.badgeNone
  if (task.finalResult === 'not_attempted' || task.finalResult === 'not attempted')
    return s.badgeNone
  if (task.finalResult === 'auto_not_run') return s.badgeNone
  if (
    task.finalResult === 'overridden_failed' ||
    task.finalResult === 'overridden_unattempted' ||
    task.finalResult === 'auto_passed' ||
    task.finalResult === 'auto_failed'
  )
    return s.badgeInfo
  return task.completed ? s.badgePass : s.badgeFail
}

// The auto-check record shown with a student's attempts: the work they had when the class moved on.
const AUTO_CHECK_LABELS = {
  passed: 'Auto-checked on move-on: correct',
  failed: 'Auto-checked on move-on: incorrect',
  not_run: 'Moved on: not run',
}

function formatAttemptStatus(attempt) {
  if (attempt.passed == null) return 'Response'
  return attempt.passed ? 'Passed' : 'Failed'
}

function attemptBadgeStyle(attempt) {
  if (attempt.passed == null) return s.badgeInfo
  return attempt.passed ? s.badgePass : s.badgeFail
}

function formatSummaryCompletion(task) {
  const overrideLabel =
    task.overrideCount > 0
      ? `, ${task.overrideCount} override${task.overrideCount === 1 ? '' : 's'}`
      : ''
  const assistedLabel =
    task.teacherAssistedCount > 0 ? `, ${task.teacherAssistedCount} teacher assisted` : ''
  // Students graded without a run when the class moved on (only the correct ones count above).
  const autoParts = [
    task.autoPassedCount > 0 ? `${task.autoPassedCount} correct` : null,
    task.autoFailedCount > 0 ? `${task.autoFailedCount} incorrect` : null,
    task.autoNotRunCount > 0 ? `${task.autoNotRunCount} not run` : null,
  ].filter(Boolean)
  const autoLabel = autoParts.length > 0 ? `, auto-checked: ${autoParts.join(', ')}` : ''
  // Activities (Binary, Keyboard, Mouse...) also report the average share of items right.
  const itemsLabel =
    typeof task.avgItemProgress === 'number'
      ? `, ${Math.round(task.avgItemProgress * 100)}% of items right`
      : ''
  if (typeof task.completionRate === 'number') {
    return `${task.completedCount}/${task.totalStudents} (${Math.round(task.completionRate * 100)}%)${overrideLabel}${assistedLabel}${autoLabel}${itemsLabel}`
  }
  if (typeof task.respondedCount === 'number') {
    // A poll task (quizType poll) also lists how many chose each option.
    const optionsLabel = Array.isArray(task.optionDistribution)
      ? task.optionDistribution.map((option) => ` · ${option.text}: ${option.count}`).join('')
      : ''
    return `${task.respondedCount}/${task.totalStudents} responded${overrideLabel}${optionsLabel}`
  }
  return '-'
}

function formatOverrideDetail(task) {
  if (!task.override) return null
  if (task.override.source === 'teacher') return 'Passed by the teacher'
  const attempts = task.override.attemptNumber ?? 0
  return task.override.previousCheckState === 'failed'
    ? `Teacher moved on after ${attempts} attempt${attempts === 1 ? '' : 's'}`
    : 'Teacher moved on before an attempt'
}

function formatSummaryFailures(task) {
  const parts = []
  const commonFailures = task.commonFailures ?? []
  if (commonFailures.length > 0) {
    parts.push(commonFailures.map((f) => `${f.suggestion} (${f.count})`).join('; '))
  }
  if (task.blankFailures?.length > 0) {
    parts.push(
      `Blank misses: ${task.blankFailures.map((f) => `${f.blankId} (${f.count})`).join(', ')}`
    )
  }
  if (task.pairFailures?.length > 0) {
    parts.push(
      `Pair misses: ${task.pairFailures.map((f) => `${f.pairId} (${f.count})`).join(', ')}`
    )
  }
  if (task.ratingDistribution) {
    // Reports before 2026-10-09 have no ratingScale: those ratings are out of 5.
    const scale = reportConfidenceScale(task)
    parts.push(
      `Ratings (out of ${scale}): ${Object.entries(task.ratingDistribution)
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([rating, count]) => `${rating}:${count}`)
        .join(', ')}`
    )
  }
  return parts.length > 0 ? parts.join('; ') : '-'
}

const REVEAL_SOURCE_LABELS = {
  teacher: 'teacher',
  student: 'student',
  'teacher-auto': 'every-task',
}

// How often students needed a reference (support stage) for this task, and
// who opened it — "3 opened by 2 students (2 teacher, 1 student)".
function formatSummaryReferences(task) {
  const count = task.supportRevealCount ?? 0
  if (count === 0) return '-'
  const studentCount = task.supportRevealStudentCount ?? 0
  const sources = Object.entries(task.supportRevealSources ?? {})
    .filter(([, n]) => n > 0)
    .map(([source, n]) => `${n} ${REVEAL_SOURCE_LABELS[source] ?? source}`)
  return `${count} opened by ${studentCount} student${studentCount === 1 ? '' : 's'}${
    sources.length > 0 ? ` (${sources.join(', ')})` : ''
  }`
}

function formatSummaryPastes(task) {
  if (!task.pastedStudentCount) return '-'
  const n = task.pastedStudentCount
  return `${n} student${n === 1 ? '' : 's'} (${task.pasteCount} paste${task.pasteCount === 1 ? '' : 's'})`
}

function formatTaskReferences(task) {
  const reveals = task.supportReveals ?? []
  if (reveals.length === 0) return null
  const labels = reveals.map((r) => r.stageLabel || `Stage ${(r.stageIndex ?? 0) + 1}`)
  return `📖 ${reveals.length} reference${reveals.length === 1 ? '' : 's'}: ${labels.join(', ')}`
}

function StudentTaskRow({ task }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div style={s.taskRow}>
      <button style={s.taskRowHeader} onClick={() => setExpanded((v) => !v)}>
        <span style={{ ...s.badge, ...resultBadgeStyle(task) }}>{formatFinalResult(task)}</span>
        <span style={s.taskTitle}>{task.title}</span>
        {(task.attempts > 0 || task.timeOnTaskMs != null) && (
          <span style={s.attemptsCount}>
            {task.attempts > 0 ? `${task.attempts} attempt${task.attempts === 1 ? '' : 's'}` : ''}
            {task.attempts > 0 && task.timeOnTaskMs != null ? ' · ' : ''}
            {task.timeOnTaskMs != null ? formatDuration(task.timeOnTaskMs) : ''}
          </span>
        )}
        {task.itemProgress && (
          <span style={s.attemptsCount}>
            {task.itemProgress.correct}/{task.itemProgress.total} items right
          </span>
        )}
        {formatTaskReferences(task) && (
          <span style={s.attemptsCount}>{formatTaskReferences(task)}</span>
        )}
        {task.pastes && (
          <span style={s.attemptsCount}>
            📋 Pasted ×{task.pastes.count} ({task.pastes.chars} chars)
          </span>
        )}
        {task.sideQuests?.length > 0 && (
          <span style={s.attemptsCount}>
            🗺️ {task.sideQuests.length} side-quest{task.sideQuests.length === 1 ? '' : 's'} opened ·{' '}
            {task.sideQuests.filter((quest) => quest.done).length} done
          </span>
        )}
        {studentTaskSignalLabels(task).length > 0 && (
          <span style={s.attemptsCount}>{studentTaskSignalLabels(task).join(' · ')}</span>
        )}
        {task.override && <span style={s.overrideNote}>{formatOverrideDetail(task)}</span>}
        {task.lastDraft && <span style={s.attemptsCount}>✏️ Typed but never submitted</span>}
        {(task.distinctAttempts.length > 0 || task.autoCheck || task.lastDraft) && (
          <span style={s.expandArrow}>{expanded ? '▾' : '▸'}</span>
        )}
      </button>
      {expanded && (task.distinctAttempts.length > 0 || task.autoCheck || task.lastDraft) && (
        <div style={s.attemptsList}>
          {task.lastDraft && (
            <div style={s.attemptItem}>
              <div style={s.attemptHeader}>
                <span style={{ ...s.badge, ...s.badgeInfo }}>Last draft (not submitted)</span>
              </div>
              <pre style={s.submission}>{task.lastDraft}</pre>
            </div>
          )}
          {task.autoCheck && (
            <div style={s.attemptItem}>
              <div style={s.attemptHeader}>
                <span style={{ ...s.badge, ...s.badgeInfo }}>
                  {AUTO_CHECK_LABELS[task.autoCheck.result] ?? 'Auto-checked'}
                </span>
                {task.autoCheck.suggestion && (
                  <span style={s.suggestion}>{task.autoCheck.suggestion}</span>
                )}
              </div>
              <pre style={s.submission}>{renderSubmission(task.autoCheck.submission)}</pre>
            </div>
          )}
          {task.distinctAttempts.map((a, i) => (
            <div key={i} style={s.attemptItem}>
              <div style={s.attemptHeader}>
                <span style={{ ...s.badge, ...attemptBadgeStyle(a) }}>
                  {a.source === 'scrub' && a.passed === false
                    ? 'Scrub check (not an attempt)'
                    : `${formatAttemptStatus(a)} ${a.attemptNumber}${
                        a.retries > 0 ? ` (retried ${a.retries}x)` : ''
                      }${a.source === 'live' ? ' (while typing, no Run)' : ''}`}
                </span>
                {a.suggestion && <span style={s.suggestion}>{a.suggestion}</span>}
              </div>
              <pre style={s.submission}>{renderSubmission(a.submission)}</pre>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function StudentSection({ student }) {
  const [expanded, setExpanded] = useState(false)
  const completedCount = student.tasks.filter((t) => t.completed).length
  const referenceCount = student.tasks.reduce((n, t) => n + (t.supportReveals?.length ?? 0), 0)
  return (
    <div style={s.studentSection}>
      <button style={s.studentHeader} onClick={() => setExpanded((v) => !v)}>
        <span style={s.expandArrow}>{expanded ? '▾' : '▸'}</span>
        <span style={s.studentName}>{student.studentLabel}</span>
        {student.badges?.length > 0 && (
          <span
            style={s.studentMoments}
            title={student.badges.map((b) => b.title).join(', ')}
            aria-label={`Coding moments: ${student.badges.map((b) => b.title).join(', ')}`}
          >
            {student.badges.map((b) => b.emoji).join(' ')}
          </span>
        )}
        <span style={s.studentSummary}>
          {completedCount}/{student.tasks.length} tasks completed
          {referenceCount > 0 &&
            ` · ${referenceCount} reference${referenceCount === 1 ? '' : 's'} opened`}
        </span>
      </button>
      {expanded && (
        <div style={s.studentBody}>
          <StudentBadgeDetails student={student} />
          {student.tasks.map((task) => (
            <StudentTaskRow key={task.taskId} task={task} />
          ))}
        </div>
      )}
    </div>
  )
}

export default function TeacherReportModal({
  report,
  onClose,
  onSaveFeedback,
  namedBadgeRows = null,
  lesson = null,
}) {
  const [savedFeedback, setSavedFeedback] = useState(null)
  const [editingFeedback, setEditingFeedback] = useState(false)
  const displayReport = useMemo(() => {
    const anonymised = anonymizeSessionReport(report)
    return savedFeedback && anonymised
      ? { ...anonymised, teacherFeedback: savedFeedback }
      : anonymised
  }, [report, savedFeedback])
  const feedbackTasks = useMemo(
    () => (report?.taskSummary ?? []).map((task) => ({ taskId: task.taskId, title: task.title })),
    [report]
  )
  const filmed = useMemo(() => filmedTasks(report, lesson), [report, lesson])

  // The one after-class feedback step (also reachable later from past reports): saving
  // writes teacherFeedback on this report and any per-task notes to the lesson feedback store.
  async function handleSaveFeedback(feedback, taskNotes) {
    const updated = await onSaveFeedback(feedback, taskNotes)
    if (updated?.teacherFeedback) setSavedFeedback(updated.teacherFeedback)
    setEditingFeedback(false)
  }

  function handleExportYaml() {
    const yamlText = reportToYamlText(displayReport)
    const blob = new Blob([yamlText], { type: 'text/yaml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${displayReport.lessonId || 'lesson'}-report-${displayReport.sessionId || Date.now()}.yaml`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!displayReport) return null

  return (
    <div
      className="ui-modal-backdrop"
      style={s.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="Session report"
    >
      <div style={s.modal}>
        <div style={s.header}>
          <div>
            <span style={s.title}>Session Report</span>
            <div style={s.subtitle}>{displayReport.lessonTitle}</div>
          </div>
          <div style={s.headerActions}>
            <NamedBadgeExportButton
              rows={namedBadgeRows}
              lesson={lesson ?? { title: displayReport.lessonTitle, id: displayReport.lessonId }}
              style={s.exportBtn}
            />
            <button className="btn-primary" style={s.exportBtn} onClick={handleExportYaml}>
              Export YAML
            </button>
            <button className="btn-ghost" style={s.closeBtn} onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        </div>

        <div style={s.body}>
          <FilmedLine filmed={filmed} />

          {displayReport.teacherFeedback && !editingFeedback ? (
            <section>
              <h3 style={s.sectionTitle}>Teacher Feedback</h3>
              <div style={s.feedbackBox}>
                <StarRatingDisplay value={displayReport.teacherFeedback.rating} />
                {displayReport.teacherFeedback.whatWorkedWell && (
                  <div style={s.feedbackField}>
                    <span style={s.feedbackLabel}>What worked well</span>
                    <p style={s.feedbackText}>{displayReport.teacherFeedback.whatWorkedWell}</p>
                  </div>
                )}
                {displayReport.teacherFeedback.whatDidntWork && (
                  <div style={s.feedbackField}>
                    <span style={s.feedbackLabel}>What didn't work, or was broken</span>
                    <p style={s.feedbackText}>{displayReport.teacherFeedback.whatDidntWork}</p>
                  </div>
                )}
                {onSaveFeedback && (
                  <button
                    className="btn-ghost-outline"
                    style={s.feedbackSaveBtn}
                    onClick={() => setEditingFeedback(true)}
                  >
                    Edit feedback
                  </button>
                )}
              </div>
            </section>
          ) : onSaveFeedback ? (
            <section>
              <h3 style={s.sectionTitle}>
                {displayReport.teacherFeedback ? 'Edit Feedback' : 'Add Feedback'}
              </h3>
              <AfterClassFeedbackForm
                initial={displayReport.teacherFeedback}
                tasks={feedbackTasks}
                onSave={handleSaveFeedback}
                onSkip={displayReport.teacherFeedback ? () => setEditingFeedback(false) : undefined}
              />
            </section>
          ) : null}

          <ReportShareLinksSection report={displayReport} />

          <CodingMomentsSection report={displayReport} />

          <TeacherSandboxSection report={displayReport} />

          <section>
            <h3 style={s.sectionTitle}>Task Summary</h3>
            <div style={s.tableScroll}>
              <table style={s.table}>
                <thead>
                  <tr>
                    {[
                      'Task',
                      'Completed',
                      'Avg Attempts',
                      'Avg Time',
                      'Common Failures',
                      'References',
                      'Pasted',
                      'First Edit',
                      'Console Errors',
                      'Topic Library',
                      'First Real Pass',
                      'Teacher Rating',
                    ].map((h) => (
                      <th key={h} style={s.th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayReport.taskSummary.map((task) => (
                    <tr key={task.taskId}>
                      <td style={s.td}>
                        <div style={s.summaryTaskTitle}>
                          <span>{task.title}</span>
                          {task.priority === 'optional' && (
                            <span style={s.priorityBadge}>optional</span>
                          )}
                        </div>
                        <FilmedMark filmed={filmed?.byTask[task.taskId]} />
                      </td>
                      <td style={s.td}>{formatSummaryCompletion(task)}</td>
                      <td style={s.td}>{task.avgAttempts ?? '-'}</td>
                      <td style={s.td}>{formatDuration(task.avgTimeOnTaskMs)}</td>
                      <td style={s.td}>{formatSummaryFailures(task)}</td>
                      <td style={s.td}>{formatSummaryReferences(task)}</td>
                      <td style={s.td}>{formatSummaryPastes(task)}</td>
                      <td style={s.td}>{formatTimeToFirstEdit(task)}</td>
                      <td style={s.td}>{formatErrorStudents(task)}</td>
                      <td style={s.td}>{formatTopicOpens(task)}</td>
                      <td style={s.td}>{formatFirstRealPass(task)}</td>
                      <td style={s.td}>
                        {task.teacherRating ? (
                          <div style={s.teacherRatingCell}>
                            <StarRatingDisplay value={task.teacherRating.rating} size="small" />
                            {task.teacherRating.whatWorkedWell && (
                              <div style={s.teacherRatingNote}>
                                👍 {task.teacherRating.whatWorkedWell}
                              </div>
                            )}
                            {task.teacherRating.whatDidntWork && (
                              <div style={s.teacherRatingNote}>
                                👎 {task.teacherRating.whatDidntWork}
                              </div>
                            )}
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <QuizGroupsSection report={displayReport} />

          <ReportPollsSection report={displayReport} />

          <section>
            <h3 style={s.sectionTitle}>Students</h3>
            {displayReport.students.length === 0 ? (
              <p style={s.muted}>No students joined this session.</p>
            ) : (
              displayReport.students.map((student, index) => (
                <StudentSection key={`${student.studentLabel}-${index}`} student={student} />
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

const s = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1100,
    padding: 24,
  },
  modal: {
    background: '#fff',
    borderRadius: 12,
    width: 'min(900px, 94vw)',
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  header: {
    background: 'var(--colour-primary)',
    color: '#fff',
    padding: '12px 16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexShrink: 0,
  },
  title: { fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: '1.05rem' },
  subtitle: { fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: 'rgba(255,255,255,0.8)' },
  headerActions: { display: 'flex', alignItems: 'center', gap: 8 },
  exportBtn: { fontSize: 13, padding: '6px 14px' },
  closeBtn: { fontSize: 13, padding: '5px 10px', color: 'rgba(255,255,255,0.8)' },
  body: { padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 },
  sectionTitle: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.95rem',
    margin: '0 0 10px',
  },
  tableScroll: { overflowX: 'auto' },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontFamily: 'var(--font-body)',
    fontSize: '0.85rem',
  },
  th: {
    textAlign: 'left',
    padding: '8px 10px',
    borderBottom: '2px solid #e5e7eb',
    fontWeight: 600,
    fontSize: '0.75rem',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  td: { padding: '8px 10px', borderBottom: '1px solid #f3f4f6', verticalAlign: 'top' },
  summaryTaskTitle: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  priorityBadge: {
    display: 'inline-block',
    fontSize: '0.62rem',
    fontWeight: 700,
    color: '#0369a1',
    background: '#e0f2fe',
    border: '1px solid #7dd3fc',
    borderRadius: 4,
    padding: '1px 5px',
    lineHeight: 1.25,
  },
  muted: { fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: '#9ca3af' },
  teacherRatingCell: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 140 },
  teacherRatingNote: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.76rem',
    color: '#6b7280',
    whiteSpace: 'normal',
  },
  feedbackBox: {
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    background: '#f9fafb',
  },
  feedbackFormIntro: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.82rem',
    color: '#6b7280',
    margin: 0,
  },
  feedbackSaveBtn: { alignSelf: 'flex-start', fontSize: 13, padding: '6px 14px' },
  feedbackField: { display: 'flex', flexDirection: 'column', gap: 4 },
  feedbackLabel: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.75rem',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  feedbackText: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.88rem',
    color: 'var(--colour-text)',
    margin: 0,
    whiteSpace: 'pre-wrap',
  },
  studentSection: {
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    marginBottom: 8,
    overflow: 'hidden',
  },
  studentHeader: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 12px',
    background: '#f9fafb',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left',
  },
  studentName: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.9rem',
    color: 'var(--colour-text)',
  },
  studentMoments: { fontSize: '0.95rem', letterSpacing: 2 },
  studentSummary: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.8rem',
    color: '#6b7280',
    marginLeft: 'auto',
  },
  studentBody: { padding: '8px 12px' },
  expandArrow: { fontSize: 11, color: '#9ca3af', width: 12, flexShrink: 0 },
  taskRow: { borderBottom: '1px solid #f3f4f6' },
  taskRowHeader: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 4px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left',
  },
  taskTitle: { fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: 'var(--colour-text)' },
  attemptsCount: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    color: '#6b7280',
    marginLeft: 'auto',
  },
  overrideNote: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.76rem',
    color: '#1d4ed8',
    marginLeft: 'auto',
  },
  badge: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 12,
    fontSize: '0.72rem',
    fontWeight: 600,
    flexShrink: 0,
  },
  badgePass: { background: '#dcfce7', color: '#15803d' },
  badgeFail: { background: '#fee2e2', color: '#b91c1c' },
  badgeNone: { background: '#f3f4f6', color: '#6b7280' },
  badgeInfo: { background: '#dbeafe', color: '#1d4ed8' },
  attemptsList: { padding: '4px 4px 8px 20px', display: 'flex', flexDirection: 'column', gap: 8 },
  attemptItem: { display: 'flex', flexDirection: 'column', gap: 4 },
  attemptHeader: { display: 'flex', alignItems: 'center', gap: 8 },
  suggestion: { fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: '#6b7280' },
  submission: {
    fontFamily: 'var(--font-code)',
    fontSize: '0.78rem',
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: 6,
    padding: 8,
    margin: 0,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxHeight: 160,
    overflowY: 'auto',
  },
}
