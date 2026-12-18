/**
 * When a tutor's finished edit of a student's work may be applied (the `teacherEditAppliedAt` /
 * `teacherEditApply*` fields). The session keeps the edit until the class moves on and it names no
 * task: the tutor edits what the class is on, so it belongs to the class's screen of that moment.
 */

/** This page shows what the class is on: its task, or the tutor's sandbox. */
export function isClassScreen({ phase, session, currentTaskId }) {
  const inSandbox = session?.state === 'sandbox'
  if (phase === 'sandbox') return inSandbox || session?.state == null
  return (
    phase === 'lesson' &&
    !inSandbox &&
    String(session?.currentTaskId ?? currentTaskId) === String(currentTaskId)
  )
}

/**
 * Whether to apply the edit `editAt` now; true once at most per page. One that comes while the
 * class's screen is already showing (`ready`) is new. One found on arriving there (a reload, a
 * return, a missed task change) is applied unless this device has had it (`store.editApplied`) or it
 * was made before the class came to this screen, so for another one. `gate` is the caller's own
 * object, kept for the life of the page.
 */
export function claimTutorEdit(gate, { editAt, ready, phase, session, store }) {
  const cameWhileHere = gate.ready === true && gate.editAt !== editAt
  gate.ready = ready
  gate.editAt = editAt
  if (!editAt || !ready || gate.claimed === editAt) return false
  // A tutor's push replaces the sandbox, so an edit made before it was for another one too.
  const sandboxSince = session?.sandboxCodePushedAt ?? session?.sandboxEnteredAt
  const here = phase === 'sandbox' ? sandboxSince : session?.currentTaskStartedAt
  if (!cameWhileHere && (editAt < here || store.editApplied(editAt))) return false
  gate.claimed = editAt
  return true
}
