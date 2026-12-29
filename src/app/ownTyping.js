// Which code tasks the child has typed on in THIS class, so a live reload gives their own code
// back (selectPythonTaskCode's restoreOwn). localStorage headstart_{lessonId}_typed_{anonymousId}:
// { session: the class's createdAt, reset: the tutor's last remoteResetPushedAt seen,
//   tasks: { taskId: the teacherEditAppliedAt seen when typing, or 0 } }.
// Solo work (session SOLO) adds to and takes from the last class's marks, whichever class it was,
// so the next one knows which saves the child typed (lastClassCode.js).
import { setItemMakingRoom } from './studentStorage.js'

export const SOLO = 'solo'
const keyFor = ({ lessonId, actorId }) => `headstart_${lessonId}_typed_${actorId}`

function readRecord(where) {
  if (where.session == null || where.actorId == null) return null
  try {
    const record = JSON.parse(localStorage.getItem(keyFor(where)))
    return record && [record.session, SOLO].includes(where.session)
      ? { ...record, tasks: { ...record.tasks } }
      : null
  } catch {
    return null
  }
}

const readTasks = (where) => readRecord(where)?.tasks ?? {}

function writeTasks(where, tasks) {
  const { session, reset } = (where.session === SOLO && readRecord(where)) || where
  setItemMakingRoom(keyFor(where), JSON.stringify({ session, reset, tasks }))
}

// For a write that takes marks away.
function writeFewer(where, tasks) {
  try {
    writeTasks(where, tasks)
  } catch {
    // A mark left behind would bring back replaced code: drop them all.
    try {
      localStorage.removeItem(keyFor(where))
    } catch {
      // Storage blocked: nothing can be read back either.
    }
  }
}

export const typedEdit = (where, taskId) => readTasks(where)[taskId] ?? null

export function noteTyped(where, taskId) {
  if (where.session == null || where.actorId == null) return
  try {
    writeTasks(where, { ...readTasks(where), [taskId]: where.edit })
  } catch {
    // Storage full or blocked: the task then reloads as it would without a mark.
  }
}

export function forgetTyped(where, taskId) {
  const tasks = readTasks(where)
  if (!(taskId in tasks)) return
  delete tasks[taskId]
  writeFewer(where, tasks)
}

/** The tasks typed on before this class or solo visit. A class takes them: its own start fresh. */
export function takeTypedBefore(where) {
  if (readRecord(where) && where.session !== SOLO) return []
  const typed = Object.keys(readTasks({ ...where, session: SOLO }))
  if (where.session !== SOLO) localStorage.removeItem(keyFor(where))
  return typed
}

// A tutor's reset (or "Send stage to all") newer than the marks: the task it replaced loses its
// mark, the others keep theirs. No task id for one that replaced nothing.
export function noteReset(where, replacedTaskId) {
  const record = readRecord(where)
  if (!record || record.reset === where.reset) return
  delete record.tasks[replacedTaskId]
  writeFewer(where, record.tasks)
}
