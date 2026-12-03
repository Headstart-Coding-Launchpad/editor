// Idea tabs (Ryan 3 Dec 2026): a make it your own task's `copyIdeas`, 2 to 4 ideas
// `{ emoji, title, copyCode, copyAfter?, copyBefore? }`, each a tab in the What to change box
// showing its own change as copyCode would. Which tab is open stays on the child's screen: it is
// never stored, checked or counted. Python only (copyIdeasOf.js shows them). See
// docs/authoring/python-tasks.md.
export const COPY_IDEAS_LIMITS = { min: 2, max: 4, title: 24 }
export const COPY_IDEA_FIELDS = ['emoji', 'title', 'copyCode', 'copyAfter', 'copyBefore']

export const hasCopyText = (value) => typeof value === 'string' && !!value.trim()

/** Every idea's code, for the key row and the code a task gives (emojiInCode). */
export const copyIdeasCode = (task) =>
  Array.isArray(task?.copyIdeas) ? task.copyIdeas.map((idea) => idea?.copyCode) : []
