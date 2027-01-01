// The line a tutor points a child in the Roblox Studio panel at: `teacherPointer` (the tutor writes
// it) and `studentPointer` (the panel's answer). Shapes: docs/architecture/roblox-panel.md, section 9.
// Pure and Node-safe. findPointedLine is core.findLine in public/roblox/LaunchPad.lua; both are held
// to src/shared/__tests__/robloxPointer.cases.json.

const split = (code) => String(code ?? '').split('\n')

/** What to write for line `line` (from 1) of `code`. A blank line is known by the one above it. */
export function makePointer({ file, code, line, taskId, at = Date.now() }) {
  const lines = split(code)
  const text = (lines[line - 1] ?? '').replace(/\r$/, '')
  const pointer = { id: at.toString(36), file, line, text, taskId: String(taskId), at }
  if (text.trim()) return pointer
  const above = lines.slice(0, line - 1).findLastIndex((words) => words.trim())
  return above < 0 ? pointer : { ...pointer, above: lines[above].trim(), gap: line - 1 - above }
}

/** Where the line is now: the one with the same words nearest to `near`, or null once changed. */
export function findPointedLine(pointer, code, near = pointer.line) {
  const lines = split(code).map((words) => words.trim())
  const nearest = (words, at) =>
    lines.reduce((best, line, index) => {
      const here = index + 1
      if (line !== words) return best
      return best == null || Math.abs(here - at) < Math.abs(best - at) ? here : best
    }, null)
  const text = pointer.text?.trim() ?? ''
  if (text) return nearest(text, near)
  const above = pointer.above ? nearest(pointer.above, near - pointer.gap) : null
  if (above && lines[above + pointer.gap - 1] === '') return above + pointer.gap
  return lines[near - 1] === '' ? near : null
}

/**
 * The tutor's pointer on this task and how it stands: { pointer, state, line, at }, or null. `state`
 * is "sent" until the panel answers, then "shown", "seen" (Show me), "done" (Got it) or "changed".
 */
export function readPointer(student, taskId) {
  const { teacherPointer: pointer, studentPointer: said } = student ?? {}
  if (!pointer?.id || String(pointer.taskId) !== String(taskId)) return null
  if (said?.to !== pointer.id) return { pointer, state: 'sent', line: pointer.line, at: pointer.at }
  return { pointer, state: said.state, line: said.line ?? pointer.line, at: said.at }
}
