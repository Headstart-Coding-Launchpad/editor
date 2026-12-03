// A tutor's own "Type this out" text for a task (the Copy code panel), for the whole class or
// one student. Stored under the session: `copyCodeOverrides/{taskId}` (class) and
// `students/{id}/copyCodeOverrides/{taskId}` (that student, which wins). The lesson's own
// `task.copyCode` is never changed; a session ending drops both.

const overrideOf = (task, classOverrides, studentOverrides) =>
  task?.id == null
    ? undefined
    : [studentOverrides?.[task.id], classOverrides?.[task.id]].find((t) => typeof t === 'string')

/** The text a student sees for a task: their own override, else the class one, else the lesson's. */
export function effectiveCopyCode(task, classOverrides, studentOverrides) {
  return overrideOf(task, classOverrides, studentOverrides) ?? task?.copyCode
}

/** The task as the student sees it: an override's text (even an empty one) in place of the
 * lesson's, dropping its copyAfter / copyBefore (they name a line for its own text) and idea tabs. */
export function withCopyCodeOverride(task, classOverrides, studentOverrides) {
  const text = overrideOf(task, classOverrides, studentOverrides)
  if (text === undefined || (text === task.copyCode && !task.copyIdeas)) return task
  const { copyAfter: _after, copyBefore: _before, copyIdeas: _ideas, ...rest } = task
  return { ...rest, copyCode: text }
}

/** The lesson with each task's `copyCode` replaced where a tutor override applies. */
export function applyCopyCodeOverrides(lesson, classOverrides, studentOverrides) {
  if (!lesson || (!classOverrides && !studentOverrides)) return lesson
  const patch = (task) =>
    task?.type === 'group' && Array.isArray(task.subtasks)
      ? { ...task, subtasks: task.subtasks.map(patch) }
      : withCopyCodeOverride(task, classOverrides, studentOverrides)
  return { ...lesson, tasks: (lesson.tasks ?? []).map(patch) }
}
