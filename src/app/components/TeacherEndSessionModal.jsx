import React, { useRef, useState } from 'react'
import { withTimeout } from '../../shared/exportWork/sessionShareLinks.js'

export const END_WAIT_MS = 20000

// One end at a time, kept by TeacherView so it outlives the dialog. A press while one is in
// flight waits on it (never a second end or set of links); Cancel stops it before the class is
// ended (`action(wanted)` checks wanted(); a saved report stays and a later End rewrites it).
export function useEndRun() {
  const ref = useRef(null)
  return {
    start(action) {
      if (!ref.current) {
        const run = (ref.current = { wanted: true })
        run.promise = Promise.resolve(action(() => run.wanted)).finally(() => {
          if (ref.current === run) ref.current = null
        })
      }
      ref.current.wanted = true
      return ref.current.promise
    },
    cancel: () => ref.current && (ref.current.wanted = false),
  }
}

// The End buttons wait for the end; a failure, or no answer in END_WAIT_MS (the connection
// dropped), is said here and frees the buttons. Cancel always works.
function TeacherEndSessionModal({ run, onClose, onEnd, onEndAndGoHome, studentCount }) {
  const ownRun = useEndRun()
  const ends = run ?? ownRun
  const [state, setState] = useState(null) // null | 'ending' | 'failed'
  const busy = state === 'ending'
  const btn = (kind) => ({ className: `${kind} teacher-end-modal__btn`, disabled: busy })
  const cancel = () => (ends.cancel(), onClose())
  const end = (action) => () => {
    setState('ending')
    const done = ends.start(action).then(() => null)
    return withTimeout(done, END_WAIT_MS, 'failed').then(setState, () => setState('failed'))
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
              Could not end the class, so it is still on. Check the connection and try again.
            </p>
          )}
          <div className="teacher-end-modal__actions">
            <button className="btn-ghost-outline teacher-end-modal__btn" onClick={cancel}>
              Cancel
            </button>
            <button {...btn('btn-danger')} onClick={end(onEnd)}>
              End Session
            </button>
            <button {...btn('btn-primary')} onClick={end(onEndAndGoHome)}>
              End &amp; Go to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
export default TeacherEndSessionModal
