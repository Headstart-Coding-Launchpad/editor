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
