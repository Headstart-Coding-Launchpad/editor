import React, { useRef, useState } from 'react'
import { withTimeout } from '../../shared/exportWork/sessionShareLinks.js'

export const END_WAIT_MS = 20000

// One end at a time, kept by TeacherView so it outlives the dialog. A press while one is in
// flight waits on it (never a second end or set of links); Cancel stops it before the class is
// ended (`action(wanted)` checks wanted(); a saved report stays and a later End rewrites it).
// `goHome()` is the latest press's choice, for the action to read once it has ended.
export function useEndRun() {
  const ref = useRef(null)
  return {
    start(action, goHome) {
      if (!ref.current) {
        const run = (ref.current = { wanted: true })
        const home = () => run.goHome
        run.promise = Promise.resolve(action(() => run.wanted, home)).finally(() => {
          if (ref.current === run) ref.current = null
        })
      }
      Object.assign(ref.current, { wanted: true, goHome })
      return ref.current.promise
    },
    cancel: () => ref.current && (ref.current.wanted = false),
  }
}

// The End buttons wait for the end. A failure is said here; so is no answer in END_WAIT_MS
// (the connection dropped): the end is still running and may yet happen. Both free the buttons.
function TeacherEndSessionModal({ run, onClose, onEnd, onEndAndGoHome, studentCount }) {
  const ownRun = useEndRun()
  const ends = run ?? ownRun
  const [state, setState] = useState(null) // null | 'ending' | 'slow' | 'failed'
  const busy = state === 'ending'
  const btn = (kind) => ({ className: `${kind} teacher-end-modal__btn`, disabled: busy })
  const cancel = () => (ends.cancel(), onClose())
  const end = (action, goHome) => () => {
    setState('ending')
    const done = ends.start(action, goHome).then(
      () => null,
      () => 'failed'
    )
    return withTimeout(done, END_WAIT_MS, 'slow').then((result) => {
      setState(result)
      if (result === 'slow') done.then(setState)
    })
  }
  return (
    <div
      className="teacher-end-modal__overlay ui-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="End session"
    >
      <div className="teacher-end-modal">
        <div className="teacher-end-modal__header">
          <h2 className="teacher-end-modal__title">
            {studentCount > 0
              ? `End the session for all ${studentCount} student${studentCount === 1 ? '' : 's'}?`
              : 'End Session?'}
          </h2>
        </div>
        <div className="teacher-end-modal__content">
          <p className="teacher-end-modal__body">
            This will end the session for all students. They will see a session-ended screen. You
            can rate the lesson and leave notes afterwards.
          </p>
          {state === 'failed' && (
            <p className="teacher-end-modal__error" role="alert">
              Could not finish ending the class. Check the connection and try again.
            </p>
          )}
          {state === 'slow' && (
            <p className="teacher-end-modal__error" role="alert">
              No answer yet. Still trying, so the class may yet end. Check the connection.
            </p>
          )}
          <div className="teacher-end-modal__actions">
            <button className="btn-ghost-outline teacher-end-modal__btn" onClick={cancel}>
              Cancel
            </button>
            <button {...btn('btn-danger')} onClick={end(onEnd, false)}>
              End Session
            </button>
            <button {...btn('btn-primary')} onClick={end(onEndAndGoHome, true)}>
              End &amp; Go to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
export default TeacherEndSessionModal
