import { chooseLineHints, getTaskLineHintSets } from '../../../shared/lineHints'
import { getTaskLockSets } from '../../../shared/lockedLines'

// The task's author line hints (src/shared/lineHints.js) on the code the teacher watches in
// StudentModal. Computed from the lesson the same way the student's editor gets them
// (getTaskLineHintSets) — nothing new is mirrored — and only displayed: the CodeEditor
// re-anchors them by line text whenever the mirrored code changes, so a hint the student has
// edited away is gone for the teacher too.

// Mirrors that show the student's code in a text editor ('view' only where the module's
// TeacherLiveView takes `lineHints`, e.g. Turtle).
const CODE_MIRRORS = new Set(['code', 'files', 'view'])

/**
 * The hint sets for the mirrored code (`file` null) or one mirrored file, or null when there
 * are none to show: no hint markers in the task, a mirror that shows no code, or a session
 * sandbox (the student's sandbox editor shows no hints either).
 */
export function getMirrorLineHintSets(task, { mirror, file = null, isSessionSandbox = false }) {
  if (isSessionSandbox || !CODE_MIRRORS.has(mirror)) return null
  const sets = getTaskLineHintSets(task, mirror === 'files' ? file : null)
  return sets.length > 0 ? sets : null
}

/**
 * The task's locked-line sets (src/shared/lockedLines.js) for the mirrored code ([] for none):
 * like the hints, display only — the CodeEditor re-anchors them on the mirrored code. Code
 * mirrors only (locks live on a task's code, never its files); none in a session sandbox.
 */
export function getMirrorLockSets(task, { mirror, isSessionSandbox = false }) {
  if (isSessionSandbox || (mirror !== 'code' && mirror !== 'view')) return []
  return getTaskLockSets(task)
}

// The code the tutor's mirror shows (what highlights and the 💡 hint count are on): the
// student's code on a code mirror, the active file's on any other but a view, and on a view what
// its code editor shows (the module's `mirrorCode`, e.g. Electronics' MicroPython; else a string
// display state; null when it shows no code).
export function getMirroredCode(mirror, { code, fileContent, displayState, definition, task }) {
  if (mirror === 'code') return code
  if (mirror !== 'view') return fileContent
  if (definition?.mirrorCode) return definition.mirrorCode(displayState, task)
  return typeof displayState === 'string' ? displayState : null
}

// How many of the task's hints show on the mirrored `code` (what the editor displays:
// chooseLineHints), or null when there are none to show (getMirrorLineHintSets `options`).
export function countMirrorLineHints(task, code, options) {
  const sets = getMirrorLineHintSets(task, options)
  return sets && typeof code === 'string' ? chooseLineHints(code, sets).length : null
}
