import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import StepsCard from '../../../modules/roblox/StepsCard'
import { canSeeBadges, isOldPanel } from '../../../shared/roblox/classCode'
import { panelProgress, panelScreen } from '../../../shared/roblox/lesson'
import StudentHintPanel from '../student-modal/StudentHintPanel'
import PanelHintBox from './PanelHintBox'
import PanelScripts from './PanelScripts'

// The tutor's window on a child who is in the LaunchPad panel in Roblox Studio (StudentGrid opens
// it in place of StudentModal, whose tools the panel cannot show). It follows the child live: their
// scripts and ticks, what Check my work told them, their quiz answer, whether they are stuck. `row` is
// their robloxRow, `task` the class's. `onPointAt` points them at a line of a script (panel 1.4 on).
// A written hint goes to their panel, unless it is an old one or its screen says to watch.
// `badges` are the coding moments they hold (listMyMoments).
export default function PanelStudentWindow({
  student,
  task,
  lesson,
  row,
  onHelpSeen,
  onPointAt,
  onDismissHelp,
  onSendHint,
  badges = [],
  onAwardBadge,
  onClose,
  onPrev,
  onNext,
}) {
  const name = student.displayName
  const { anonymousId: id, needsHelp, helpSeenAt } = student
  // Looking at a stuck child is being on it: their panel changes to "Your tutor is on it".
  useEffect(() => {
    if (needsHelp && !helpSeenAt) onHelpSeen?.(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, needsHelp, helpSeenAt])
  const old = isOldPanel(student)
  const noScripts = isOldPanel(student, '1.3')
  const noSlides = isOldPanel(student, '1.2')
  const oldest = isOldPanel(student, '1.1')
  const shown = task ? panelScreen(lesson, task) : 'watch'
  // An old panel says "Eyes on your tutor" for what it does not know.
  const unknown = [
    ...(noSlides ? ['intro', 'moments'] : []),
    ...(oldest ? ['slide', 'answer'] : []),
  ]
  const screen = unknown.includes(shown) ? 'watch' : shown
  const studio = screen === 'studio'
  const cannot = oldest
    ? 'show hints, slides or badges'
    : noSlides
      ? 'show the opening slide or badges'
      : noScripts
        ? 'check their work or send their scripts'
        : 'show the line you point at'
  const status = !student.online
    ? 'Offline'
    : student.needsHelp
      ? 'Needs help'
      : (!row?.mark && row?.words?.text) || 'Online'
  const nav = (label, icon, onPress) => (
    <button
      type="button"
      className="btn-ghost"
      aria-label={label}
      title={label}
      disabled={!onPress}
      onClick={onPress}
    >
      {icon}
    </button>
  )
  return createPortal(
    <div
      className="ui-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={name}
      style={s.overlay}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
    >
      <div style={s.dialog}>
        <div style={s.header}>
          <h2 style={s.name}>{name}</h2>
          <span style={s.pill}>In Roblox Studio</span>
          {old && <span style={s.oldPill}>Old panel</span>}
          <span style={s.status}>{status}</span>
          {nav('Previous student', '‹', onPrev)}
          {nav('Next student', '›', onNext)}
          <button type="button" className="btn-ghost" onClick={onClose} autoFocus>
            Close
          </button>
        </div>
        <div style={s.body}>
          {student.needsHelp && (
            <div style={s.help}>
              <span style={s.helpText}>
                <strong>{row?.note ?? `${name} is stuck`}.</strong>
                {helpSeenAt ? ' Their panel says you are on it.' : ''}
              </span>
              <button type="button" className="btn-ghost-outline" onClick={onDismissHelp}>
                Helped ✓
              </button>
            </div>
          )}
          {old && (
            <p style={s.help}>
              <span>
                <strong>Old panel:</strong> it can’t {cannot}. Ask {name} to get the new one
                {oldest ? ', or say the hint out loud' : ''}.
              </span>
            </p>
          )}
          <div style={studio && !noScripts ? s.columns : s.column}>
            <div style={s.column}>
              {!oldest && screen !== 'watch' && onSendHint && (
                <PanelHintBox
                  key={`${id}:${task.id}`}
                  student={student}
                  taskId={task.id}
                  onSend={onSendHint}
                />
              )}
              {/* The tutor's own hint is in the box above. */}
              {studio && !noScripts && student.studentHint?.source !== 'override' && (
                <StudentHintPanel
                  student={student}
                  session={{ currentTaskId: task.id }}
                  task={task}
                  lesson={STUDIO}
                  tag="student is seeing this"
                />
              )}
              {onAwardBadge && canSeeBadges(student) && (
                <div style={s.badges}>
                  <span style={s.helpText}>
                    {badges.length
                      ? badges.map(({ badge }) => `${badge.emoji} ${badge.title}`).join(', ')
                      : 'No badges yet.'}
                  </span>
                  <button
                    type="button"
                    className="btn-ghost-outline"
                    onClick={() => onAwardBadge(student)}
                  >
                    🏅 Award badge
                  </button>
                </div>
              )}
              {studio ? (
                <StepsCard task={task} tutor ticks={panelProgress(student, task).ticks} />
              ) : screen === 'slide' ? (
                <p style={s.text}>
                  Their panel shows the words of <strong>{task.title}</strong>
                  {task.explainer?.includes('![') ? '. The pictures are only on your screen.' : '.'}
                </p>
              ) : SLIDES[screen] ? (
                <p style={s.text}>Their panel shows {SLIDES[screen]}.</p>
              ) : screen === 'watch' ? (
                <p style={s.text}>
                  Their panel says to watch your screen for{' '}
                  <strong>{task?.title ?? 'this task'}</strong>.
                </p>
              ) : (
                <p style={s.text}>
                  <strong>{task.title}</strong>
                  <br />
                  Their answer: <strong>{row?.stub}</strong>
                  {row?.mark && <span style={markStyle(row.mark)}>{row.mark}</span>}
                </p>
              )}
            </div>
            {studio && !noScripts && (
              <PanelScripts
                key={id}
                student={student}
                taskId={task.id}
                onPointAt={old ? null : onPointAt}
              />
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}

const STUDIO = { type: 'roblox' } // the kind of screen StudentHintPanel copies

const SLIDES = {
  intro: 'the lesson’s name and what it is about',
  moments: 'their own badges, then the whole class’s',
}

const markStyle = (mark) => ({ ...s.mark, ...(mark === 'Right' ? s.markRight : null) })

const s = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 1200,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    background: 'var(--ui-surface)',
    color: 'var(--colour-text)',
    width: 'min(988px, 100%)',
    maxHeight: '100%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px' },
  name: { margin: 0, fontFamily: 'var(--font-title)', fontSize: '1.15rem', color: '#ffffff' },
  pill: {
    padding: '3px 12px',
    borderRadius: 999,
    background: '#ffffff',
    color: 'var(--colour-primary)',
    fontWeight: 700,
    fontSize: '0.8rem',
    whiteSpace: 'nowrap',
  },
  oldPill: {
    padding: '3px 12px',
    borderRadius: 999,
    background: '#fde68a',
    color: '#78350f',
    fontWeight: 700,
    fontSize: '0.8rem',
    whiteSpace: 'nowrap',
  },
  status: { flex: 1, fontWeight: 700 },
  body: {
    padding: 16,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  help: {
    margin: 0,
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 14px',
    borderRadius: 8,
    background: '#fff4d6',
  },
  column: { display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 },
  columns: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)',
    gap: 14,
    alignItems: 'start',
  },
  helpText: { flex: 1 },
  badges: { display: 'flex', alignItems: 'center', gap: 12, fontWeight: 700 },
  text: { margin: 0, fontSize: '1.05rem', lineHeight: 1.6 },
  mark: {
    marginLeft: 8,
    padding: '2px 10px',
    borderRadius: 999,
    background: '#ece9f5',
    fontWeight: 700,
    fontSize: '0.8rem',
    whiteSpace: 'nowrap',
  },
  markRight: { background: 'var(--colour-success-bg)', color: 'var(--colour-success-text)' },
}
