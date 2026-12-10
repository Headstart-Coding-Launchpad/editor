// Idea tabs (Ryan 3 Dec 2026): `copyIdeas`, 2 to 4 `{ emoji, title, copyCode, copyAfter? }` tabs.
// The open tab is never stored or checked. Python only; see docs/authoring/python-tasks.md.
// (`copyBefore` places an idea too; copyIdeasOf.js decides when tabs show.)
export const COPY_IDEAS_LIMITS = { min: 2, max: 4, title: 24 }
export const COPY_IDEA_FIELDS = ['emoji', 'title', 'copyCode', 'copyAfter', 'copyBefore']

export const hasCopyText = (value) => typeof value === 'string' && !!value.trim()

/** Every idea's code, for the key row and the code a task gives (emojiInCode). */
export const copyIdeasCode = (task) =>
  Array.isArray(task?.copyIdeas) ? task.copyIdeas.map((idea) => idea?.copyCode) : []
