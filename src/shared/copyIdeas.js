// Idea tabs (Ryan 3 Dec 2026): a make it your own task's `copyIdeas`, 2 to 4 ideas
// `{ emoji, title, copyCode, copyAfter?, copyBefore? }`, each a tab in the What to change box
// showing its own change as copyCode would. Which tab is open stays on the child's screen: it is
// never stored, checked or counted. Python only. See docs/authoring/python-tasks.md.
export const COPY_IDEAS_LIMITS = { min: 2, max: 4, title: 24 }
export const COPY_IDEA_FIELDS = ['emoji', 'title', 'copyCode', 'copyAfter', 'copyBefore']

export const hasCopyText = (value) => typeof value === 'string' && !!value.trim()

/** The ideas the box shows (those with copyCode, at most 4), or null: none, or the task shows its
 * own copyCode (or a tutor's Type this out text), which wins. */
export function copyIdeasOf(task) {
  if (hasCopyText(task?.copyCode) || !Array.isArray(task?.copyIdeas)) return null
  const ideas = task.copyIdeas.filter((idea) => hasCopyText(idea?.copyCode))
  return ideas.length ? ideas.slice(0, COPY_IDEAS_LIMITS.max) : null
}

/** Every idea's code, for the key row and the code a task gives (emojiInCode). */
export const copyIdeasCode = (task) =>
  Array.isArray(task?.copyIdeas) ? task.copyIdeas.map((idea) => idea?.copyCode) : []
