import React from 'react'
import { getModuleDefinition } from '../../../modules/definitions'
import { isCodeTask } from '../../../shared/composedLesson'
import { isModuleHostedActivityTask } from '../../../activities/registry.pure.js'
import { codeSinceRun, firstSeen } from '../../mirroredRun'
import { describeHintOffer, readHintOffer, readStudentFeedback } from '../../studentHints.js'
import CheckFeedbackBanner, { AUTO_DISMISS_MS } from '../CheckFeedbackBanner'
import { HelpRequestProvider } from '../peerHelp/helpRequestContext'
import StudentMirror from './StudentMirror'
import { useShowUntil } from './useShowUntil'

/**
 * What this student's check card says, as the card they see (CheckFeedbackBanner) with its buttons
 * greyed: the tutor's sent hint (blue), a failed check (amber, gentle blue once they change the
 * code) or a pass (green), and any "Want a hint?" reference offered but not opened. A failed check
 * stays until they pass or the task changes (src/app/studentHints.js); a pass goes with the
 * student's popup where their module has no docked hint. `tag` ("student is seeing this") marks it
 * in the modal's left column.
 */
export default function StudentHintPanel({
  student,
  session,
  task,
  lesson,
  isSessionSandbox = false,
  tag = null,
}) {
  const taskId = session?.currentTaskId
  const definition = getModuleDefinition(lesson?.type)
  const { calmCodeScreen, calmScratch, studioPanel } = definition?.capabilities ?? {}
  // Beside the task until the next result, or (Code Arrange, other modules) a popup that times out.
  const docked = (calmCodeScreen || calmScratch || studioPanel) && !isModuleHostedActivityTask(task)
  const checked = task?.check != null && isCodeTask(task)
  const feedback = readStudentFeedback(student, taskId, { checked })
  const passed = feedback?.tone === 'pass'
  // Timed from when the pass reached us: its own time is on the child's clock.
  const passFresh = useShowUntil(
    passed && feedback.at ? firstSeen(student, feedback.at).seenAt + AUTO_DISMISS_MS : null
  )
  const shown = passed && !docked && !passFresh ? null : feedback
  const offer = readHintOffer(student, taskId)
  if (isSessionSandbox || (!shown && !offer)) return null
  const noop = () => {}
  return (
    <div
      style={tag ? { ...s.panel, ...s.panelTagged } : s.panel}
      role="status"
      data-testid="student-hint-panel"
      data-tone={shown?.tone}
    >
      {tag ? (
        <span style={s.cornerTag}>{tag}</span>
      ) : (
        <div style={s.heading}>{student?.displayName || 'This student'} sees</div>
      )}
      {shown && (
        <HelpRequestProvider enabled={!studioPanel} onAsk={noop} requested={!!student.needsHelp}>
          <StudentMirror>
            <CheckFeedbackBanner
              docked
              passed={passed}
              fromTutor={shown.tone === 'tutor'}
              settled={docked && codeSinceRun(student, taskId)}
              suggestion={shown.text}
              onDismiss={noop}
              onGoPersonalSandbox={definition?.lifecycle.hasPersonalSandbox(lesson) ? noop : null}
            />
          </StudentMirror>
        </HelpRequestProvider>
      )}
      {offer && <div style={s.meta}>{describeHintOffer(offer)}</div>}
    </div>
  )
}

const s = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    flexShrink: 0,
    maxHeight: '22vh',
    overflowY: 'auto',
    margin: '8px 12px',
    fontFamily: 'var(--font-body)',
  },
  // In the modal's left column: full width, room above for the corner tag.
  panelTagged: { position: 'relative', margin: '8px 0 0', maxHeight: 'none', overflowY: 'visible' },
  cornerTag: {
    position: 'absolute',
    right: 8,
    top: -10,
    zIndex: 1,
    background: 'var(--colour-primary)',
    color: '#fff',
    fontSize: 11,
    fontWeight: 700,
    borderRadius: 999,
    padding: '2px 8px',
  },
  heading: { fontWeight: 700, fontSize: '0.8rem', color: 'var(--colour-primary)' },
  meta: { fontSize: '0.8rem', fontWeight: 600, color: '#92400e' },
}
