import React, { useState } from 'react'

// The End buttons wait for onEnd's promise; a failure is said here (the class is still on).
export default function TeacherEndSessionModal({ onClose, onEnd, onEndAndGoHome, studentCount }) {
  const [state, setState] = useState(null) // null | 'ending' | 'failed'
  const busy = state === 'ending'
  const btn = (kind) => ({ className: `${kind} teacher-end-modal__btn`, disabled: busy })
  const end = (action) => () => {
    setState('ending')
    return Promise.resolve(action()).catch(() => setState('failed'))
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
            <button {...btn('btn-ghost-outline')} onClick={onClose}>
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
