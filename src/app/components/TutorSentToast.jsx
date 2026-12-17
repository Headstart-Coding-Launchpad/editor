import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// What the tutor just sent one student (sketch OK'd 17 Dec 2026): a toast for about 3 s at the
// bottom centre ("Hint sent to Ben"), and a small marker under that student's row until they
// react or 2 minutes pass. This tutor's screen only: nothing is written anywhere.
export const SENT_TOAST_MS = 3000
export const SENT_MARK_MS = 2 * 60_000
export const SENT_KINDS = {
  hint: { icon: '💡', word: 'Hint' },
  thumbs: { icon: '👍', word: 'Thumbs up' },
  nudge: { icon: '🔔', word: 'Nudge' },
}

// A nudge is answered by coming back to the tab; a hint or a thumbs up by their next run.
export function sentMarkShowing(mark, student, now = Date.now()) {
  if (!mark || now - mark.at >= SENT_MARK_MS) return false
  if (mark.kind === 'nudge') return student?.windowFocused === false
  return (student?.lastRunAt ?? null) === mark.runAt
}

// { marks: { [studentId]: { kind, at, runAt } }, toast, wrap(kind, send) }. `wrap` returns the
// handler that sends and then notes it (after the send resolves; a failed send, or one that
// returns false or { ok: false }, notes nothing).
export function useSentNotes(studentsById) {
  const [marks, setMarks] = useState({})
  const [toast, setToast] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const note = (student, kind) => {
    const at = Date.now()
    setMarks((prev) => ({
      ...prev,
      [student.anonymousId]: { kind, at, runAt: student.lastRunAt ?? null },
    }))
    setToast({ text: `${SENT_KINDS[kind].word} sent to ${student.displayName}`, at })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), SENT_TOAST_MS)
  }
  const wrap = (kind, send) =>
    send &&
    ((id, ...rest) => {
      const student = studentsById[id]
      const result = send(id, ...rest)
      Promise.resolve(result).then(
        (sent) => student && sent !== false && sent?.ok !== false && note(student, kind),
        () => {}
      )
      return result
    })
  return { marks, toast, wrap }
}

export function SentToast({ toast }) {
  if (!toast) return null
  return createPortal(
    <div key={toast.at} role="status" aria-label="Sent" style={s.toast}>
      <span aria-hidden="true">✓ </span>
      {toast.text}
    </div>,
    document.body
  )
}

const s = {
  toast: {
    position: 'fixed',
    left: '50%',
    bottom: 24,
    transform: 'translateX(-50%)',
    zIndex: 1100,
    padding: '10px 18px',
    borderRadius: 999,
    background: 'var(--colour-primary-dark, #3b0f8c)',
    color: '#fff',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.95rem',
    boxShadow: '0 8px 24px rgba(40,22,78,0.3)',
    pointerEvents: 'none',
  },
}
