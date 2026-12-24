// A student's last Run read back from the session for the tutor's copy of their screen.
import { latestRun } from '../shared/exportWork/collect.js'
import { findPythonError } from '../shared/pythonErrors.js'

/** True once the student has changed the code they last ran on this task (known runs only). */
export function codeSinceRun(student, taskId) {
  const run = latestRun(student, taskId)
  return !!run && run.code !== (student.currentCode ?? '')
}

/**
 * The line the student's editor marks red after a crash, or null: as on their screen, only until
 * they change the code. A lesson Run only (a sandbox Run's code is not kept).
 */
export function mirroredErrorLine(student, taskId) {
  if (student?.lastRunStatus !== 'error' || !latestRun(student, taskId)) return null
  if (codeSinceRun(student, taskId)) return null
  return findPythonError(student.lastRunError)?.line ?? null
}

// The child's lastRunAt is on the child's clock, so it is never compared with a push time (the
// tutor's or the server's): a new Run is one that changes it from what it was when the push was
// first seen here. Memory only, kept across remounts.
const firstSightings = new Map()

/** What was true when this push (`stamp`) was first seen: { ranAt, away, seenAt (our clock) }. */
export function firstSeen(student, stamp) {
  const key = `${student.anonymousId}|${stamp}`
  if (!firstSightings.has(key)) {
    firstSightings.set(key, {
      ranAt: student.lastRunAt ?? 0,
      away: student.windowFocused === false,
      seenAt: Date.now(),
    })
  }
  return firstSightings.get(key)
}

/** True once the student has run since this push reached the tutor's screen. */
export function ranSince(student, stamp) {
  return !!stamp && (student.lastRunAt ?? 0) !== firstSeen(student, stamp).ranAt
}

// Tests only.
export function resetFirstSeen() {
  firstSightings.clear()
}
