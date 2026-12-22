// When the child last typed on each code task in THIS class, so a live reload gives their own code
// back (selectPythonTaskCode's restoreOwn). localStorage headstart_{lessonId}_typed_{anonymousId}:
// { session: the class's createdAt, tasks: { taskId: time } }.
const keyFor = ({ lessonId, actorId }) => `headstart_${lessonId}_typed_${actorId}`

function readTasks(where) {
  if (where.session == null || where.actorId == null) return {}
  try {
    const record = JSON.parse(localStorage.getItem(keyFor(where)))
    return record?.session === where.session ? { ...record.tasks } : {}
  } catch {
    return {}
  }
}

function writeTasks(where, tasks) {
  localStorage.setItem(keyFor(where), JSON.stringify({ session: where.session, tasks }))
}

export const typedAt = (where, taskId) => readTasks(where)[taskId] ?? null

export function noteTyped(where, taskId, at) {
  if (where.session == null || where.actorId == null) return
  try {
    writeTasks(where, { ...readTasks(where), [taskId]: at })
  } catch {
    // Storage full or blocked: the task then reloads as it would without a mark.
  }
}

export function forgetTyped(where, taskId) {
  const tasks = readTasks(where)
  if (!(taskId in tasks)) return
  delete tasks[taskId]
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
