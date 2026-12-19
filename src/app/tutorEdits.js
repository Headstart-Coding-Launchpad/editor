/**
 * When a tutor's finished edit of a student's work may be applied (the `teacherEditAppliedAt` /
 * `teacherEditApply*` fields). The session keeps the edit until the class moves on and it names no
 * task: the tutor edits what the class is on, so it belongs to the class's screen of that moment.
 */

/**
 * This page shows what the class is on: its task, or the tutor's sandbox. In solo, the child's own
 * page, which the tutor may edit too, once its session has loaded with the edits already made.
 */
export function isClassScreen({ phase, session, currentTaskId }) {
  if (phase === 'solo') return !!session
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
 * was made before the class came to this screen, so for another one; never in solo, where the task
 * it was made for is not known. `gate` is the caller's own object, kept for the life of the page.
 */
export function claimTutorEdit(gate, { editAt, ready, phase, session, store }) {
  const cameWhileHere = gate.ready === true && gate.editAt !== editAt
  gate.ready = ready
  gate.editAt = editAt
  if (!editAt || !ready || gate.claimed === editAt) return false
  // A tutor's push replaces the sandbox, so an edit made before it was for another one too.
  const { sandboxEnteredAt, sandboxCodePushedAt, sandboxFilesUpdatedAt } = session ?? {}
  const sandboxSince = Math.max(
    ...[sandboxEnteredAt, sandboxCodePushedAt, sandboxFilesUpdatedAt].map((at) => at ?? 0)
  )
  // Closing the sandbox restarts currentTaskStartedAt on the same task, not its taskStartTimes
  // entry, and clears the edits made inside (sandboxEditClears).
  const taskSince =
    session?.taskStartTimes?.[session.currentTaskId] ?? session?.currentTaskStartedAt
  const here = phase === 'sandbox' ? sandboxSince : taskSince
  const isOld = phase === 'solo' || editAt < here || store.editApplied(editAt)
  if (!cameWhileHere && isOld) return false
  gate.claimed = editAt
  return true
}

/**
 * The session updates that drop the edits made in the tutor's sandbox as it closes: they were for
 * the sandbox, so a student away until then must not get one on the lesson task.
 */
export function sandboxEditClears(session) {
  const updates = {}
  for (const [anonymousId, student] of Object.entries(session?.students ?? {})) {
    if (!(student?.teacherEditAppliedAt >= session.sandboxEnteredAt)) continue
    for (const field of ['ApplyCode', 'ApplyFiles', 'ApplyArcadeDesign', 'AppliedAt'])
      updates[`students/${anonymousId}/teacherEdit${field}`] = null
  }
  return updates
}
