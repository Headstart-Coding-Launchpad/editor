// Which code tasks the child typed on (or took a tutor edit on) in THIS class, so a live reload
// gives their code back (restoreOwn). localStorage headstart_{lessonId}_typed_{anonymousId}:
// { session: the class's createdAt, reset: the tutor's last remoteResetPushedAt seen,
//   tasks: { taskId: the teacherEditAppliedAt seen when typing, or 0 },
//   files: { taskId: the { name, type } of each file of the tutor edit that task took } }.
const keyFor = ({ lessonId, actorId }) => `headstart_${lessonId}_typed_${actorId}`

function readRecord(where) {
  if (where.session == null || where.actorId == null) return null
  try {
    const record = JSON.parse(localStorage.getItem(keyFor(where)))
    return record?.session === where.session ? { ...record, tasks: { ...record.tasks } } : null
  } catch {
    return null
  }
}

const readTasks = (where) => readRecord(where)?.tasks ?? {}

// A task's edit files go when its mark does.
function writeTasks(where, tasks, files = readRecord(where)?.files) {
  const { session, reset } = where
  const kept = Object.entries(files ?? {}).filter(([taskId]) => taskId in tasks)
  const record = { session, reset, tasks, files: Object.fromEntries(kept) }
  localStorage.setItem(keyFor(where), JSON.stringify(record))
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

export const editedFiles = (where, taskId) => readRecord(where)?.files?.[taskId] ?? []

export function noteTyped(where, taskId, editFiles) {
  if (where.session == null || where.actorId == null) return
  try {
    const files = editFiles && { ...readRecord(where)?.files, [taskId]: editFiles }
    writeTasks(where, { ...readTasks(where), [taskId]: where.edit }, files)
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

// A tutor's reset (or "Send stage to all") newer than the marks: the task it replaced loses its
// mark, the others keep theirs. No task id for one that replaced nothing.
export function noteReset(where, replacedTaskId) {
  const record = readRecord(where)
  if (!record || record.reset === where.reset) return
  delete record.tasks[replacedTaskId]
  writeFewer(where, record.tasks)
}
