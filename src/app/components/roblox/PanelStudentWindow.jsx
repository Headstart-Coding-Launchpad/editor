import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import StepsCard from '../../../modules/roblox/StepsCard'
import { panelProgress, panelScreen } from '../../../shared/roblox/lesson'

// The tutor's window on a child who is in the LaunchPad panel in Roblox Studio (StudentGrid opens
// it in place of StudentModal, whose tools the panel cannot show). It follows the child live: their
// ticks, their quiz answer, whether they are stuck. `row` is their robloxRow, `task` the class's.
export default function PanelStudentWindow({
  student,
  task,
  lesson,
  row,
  onHelpSeen,
  onDismissHelp,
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
  const screen = task ? panelScreen(lesson, task) : 'watch'
  const status = !student.online
    ? 'Offline'
    : student.needsHelp
      ? 'Needs help'
      : (row?.words?.text ?? '')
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
              <button type="button" className="btn-primary" onClick={onDismissHelp}>
                Helped ✓
              </button>
            </div>
          )}
          {screen === 'studio' ? (
            <StepsCard task={task} tutor ticks={panelProgress(student, task).ticks} />
          ) : screen === 'watch' ? (
            <p style={s.text}>
              Their panel says to watch your screen for{' '}
              <strong>{task?.title ?? 'this task'}</strong>.
            </p>
          ) : (
            <p style={s.text}>
              <strong>{task.title}</strong>
              <br />
              Their answer: {row?.stub}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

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
    width: 'min(820px, 100%)',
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
  status: { flex: 1, fontWeight: 700 },
  body: {
    padding: 16,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  help: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 14px',
    borderRadius: 8,
    background: '#fff4d6',
  },
  helpText: { flex: 1 },
  text: { margin: 0, fontSize: '1.05rem', lineHeight: 1.6 },
}
