// The change view of a Complete code stage (platform request 134; docs/authoring/python-tasks.md
// "Change view"): instead of the whole program, show only what to add (green, Add), remove (red)
// and re-indent, each change anchored by the TEXT of an unchanged line beside it ("after this
// line" / "before this line"). Never line numbers: students add lines, so numbers shift.
//
// Worked out against the lesson's step before (stageChangeBases), never the student's code, and
// never stored. Pure and Node-safe apart from taskStages.js and copyYours.js.
//
// The steps: clean both sides (drop #@lock / #@slot / #> marker lines, trim trailing whitespace),
// ignore blank lines, line-diff the trimmed text (LCS), then call a line whose text matches but
// whose leading space differs an indent change. Changes next to each other form one hunk. A hunk
// with new lines needs an anchor that names one place in the code; one that only removes or
// re-indents lines is found by those lines themselves. Too much change falls back to the whole
// program with every changed line marked (`fullRows`), so no line a child must type is hidden.

import { getCompleteStage, getStageRole, getStarterStage } from './taskStages.js'
import { isYoursLine } from './copyYours.js'

export const CHANGE_LIMITS = {
  // More than this share of the Complete's lines new or re-indented: show the whole program.
  maxChangedShare: 0.5,
  // More than this many separate changes.
  maxHunks: 3,
  // A single block of more than this many new lines.
  maxAddedBlock: 8,
  // Line diff size cap (base lines x Complete lines, after the common start and end are trimmed).
  maxDiffCells: 250000,
  // Inline change (request 135): more than this share of the old or the new line's characters
  // changed keeps the red row and the green row.
  inlineMaxChangedShare: 0.5,
  // A changed line with this many separate changes or more keeps the red and green rows.
  inlineMaxChanges: 3,
  // A run of removed and added lines with more than this many on a side is not paired.
  inlineMaxRunLines: 12,
}

const TAB_WIDTH = 4

function isMarkerLine(line) {
  const trimmed = line.trim()
  return trimmed.startsWith('#>') || /^#@(lock|slot)/.test(trimmed)
}

/** A code string as the lines the change view compares: markers dropped, trailing space trimmed. */
export function cleanCodeLines(code) {
  if (typeof code !== 'string' || code === '') return []
  return code
    .split(/\r?\n/)
    .filter((line) => !isMarkerLine(line))
    .map((line) => line.replace(/\s+$/, ''))
}

/** The line indexes (0-based, in `code`) of the lines cleanCodeLines keeps, in order. */
export function cleanCodeLineIndexes(code) {
  if (typeof code !== 'string' || code === '') return []
  const indexes = []
  code.split(/\r?\n/).forEach((line, index) => {
    if (!isMarkerLine(line)) indexes.push(index)
  })
  return indexes
}

function indentWidth(line) {
  let width = 0
  for (const ch of line) {
    if (ch === ' ') width += 1
    else if (ch === '\t') width += TAB_WIDTH - (width % TAB_WIDTH)
    else break
  }
  return width
}

// A stage's `changeNote`: one plain sentence above its change view, at most this many characters.
export const CHANGE_NOTE_MAX = 120
const codeKeys = (code) => cleanCodeLines(code).flatMap((l) => (l.trim() ? [l.trim()] : []))

// The code the stage at `at` compares with, nearest first (never the student's code): earlier
// Complete stages and whole-program Support stages (as long as the code the task starts from and
// holding half its lines), then the carried task's Complete (`lessonTasks`), else the starter.
export function stageChangeBases(task, at, lessonTasks = []) {
  const carried = (lessonTasks ?? [])
    .flatMap((t) => (t?.type === 'group' ? (t.subtasks ?? []) : [t]))
    .find((t) => task?.carryCodeFrom != null && t?.id === task.carryCodeFrom)
  const starter = getStarterStage(task)?.stage?.code ?? task?.starterCode
  const from = getCompleteStage(carried)?.stage?.code ?? carried?.completeCode ?? starter
  const fromKeys = codeKeys(from)
  // Code carried from another lesson can't be read here: no step before to compare with.
  if (task?.carryCodeFromLesson != null) return []
  const isBase = (s) => {
    const keys = new Set(codeKeys(s?.code))
    const shared = fromKeys.filter((k) => keys.has(k)).length
    const whole = fromKeys.length && keys.size >= fromKeys.length && shared * 2 >= fromKeys.length
    const ok = getStageRole(s) === 'complete' || (isSupport(s) && whole)
    return typeof s?.code === 'string' && ok
  }
  const earlier = (task?.codeStages ?? []).slice(0, Math.max(at, 0)).filter(isBase).reverse()
  return [...earlier.map((s) => s.code), ...(fromKeys.length ? [from] : [])]
}
const isSupport = (s) => getStageRole(s) === 'support' && s.show !== 'change'

// The change view from the nearest of `bases`: its changes, or the whole stage unmarked when the
// same (kind 'fallback', reason 'same'); a fall-back (too big) tries the next base back, and when
// all are, it is the nearest fall-back.
export function pickStageChange(bases, targetCode, options) {
  const fallbacks = []
  // No base (nothing before the stage): the stage is its own base, so it shows whole, unmarked.
  for (const base of bases.length ? bases : [targetCode]) {
    const found = computeStageChange(base, targetCode, options)
    if (found.kind === 'changes') return found
    if (found.kind === 'same') return { ...found, kind: 'fallback', reason: 'same' }
    fallbacks.push(found)
  }
  return fallbacks[0]
}

/** The change view `pickStageChange` gives the stage at `at` in `task`, or null when it has none. */
export function lessonStageChange(task, at, lessonTasks) {
  const stage = task?.codeStages?.[at]
  if (!stageShowsChange(stage)) return null
  const excerpt = stageChangeIsExcerpt(stage)
  return pickStageChange(stageChangeBases(task, at, lessonTasks), stage.code, { excerpt })
}

/**
 * Whether a stage shows the change view: a Complete code stage unless `show: 'full'`, or a
 * Support code stage with `show: 'change'` (an excerpt, stageChangeIsExcerpt).
 */
export function stageShowsChange(stage) {
  const role = getStageRole(stage)
  const wanted =
    role === 'complete' ? stage?.show !== 'full' : role === 'support' && stage?.show === 'change'
  return !!stage && wanted && typeof stage.code === 'string'
}

/** A Support stage's code is an excerpt of the program, not all of it (computeStageChange). */
export function stageChangeIsExcerpt(stage) {
  return getStageRole(stage) === 'support'
}

// Line diff of two key lists: ops in order, each { op: 'same' | 'remove' | 'add', a, b } with the
// indexes it uses. Removes come before adds in a run, so a swap reads old then new.
function diffKeys(aKeys, bKeys) {
  let start = 0
  while (start < aKeys.length && start < bKeys.length && aKeys[start] === bKeys[start]) start += 1
  let endA = aKeys.length
  let endB = bKeys.length
  while (endA > start && endB > start && aKeys[endA - 1] === bKeys[endB - 1]) {
    endA -= 1
    endB -= 1
  }
  const ops = []
  for (let i = 0; i < start; i += 1) ops.push({ op: 'same', a: i, b: i })
  const n = endA - start
  const m = endB - start
  if (n * m > CHANGE_LIMITS.maxDiffCells) {
    for (let i = start; i < endA; i += 1) ops.push({ op: 'remove', a: i })
    for (let j = start; j < endB; j += 1) ops.push({ op: 'add', b: j })
  } else {
    // lcs[i][j]: the longest common run of a[start+i..endA) and b[start+j..endB).
    const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        lcs[i][j] =
          aKeys[start + i] === bKeys[start + j]
            ? lcs[i + 1][j + 1] + 1
            : Math.max(lcs[i + 1][j], lcs[i][j + 1])
      }
    }
    let i = 0
    let j = 0
    while (i < n || j < m) {
      if (i < n && j < m && aKeys[start + i] === bKeys[start + j]) {
        ops.push({ op: 'same', a: start + i, b: start + j })
        i += 1
        j += 1
      } else if (j >= m || (i < n && lcs[i + 1][j] >= lcs[i][j + 1])) {
        ops.push({ op: 'remove', a: start + i })
        i += 1
      } else {
        ops.push({ op: 'add', b: start + j })
        j += 1
      }
    }
  }
  for (let k = 0; endA + k < aKeys.length; k += 1)
    ops.push({ op: 'same', a: endA + k, b: endB + k })
  return ops
}

function countOf(keys, key) {
  let count = 0
  for (const k of keys) if (k === key) count += 1
  return count
}

function pairCountOf(keys, first, second) {
  let count = 0
  for (let i = 0; i + 1 < keys.length; i += 1) {
    if (keys[i] === first && keys[i + 1] === second) count += 1
  }
  return count
}

// The clearest unchanged line(s) naming where a hunk goes, by text: the line before it if that
// text is unique (in the student's code and the Complete), else the line after it, else the two
// lines before it as a pair. `before`/`after` are Complete item indexes (or -1 / past the end).
function findAnchor(beforeIndex, afterIndex, items, baseKeys, targetKeys, { allowAfterLine }) {
  const unique = (key) => countOf(baseKeys, key) === 1 && countOf(targetKeys, key) === 1
  if (beforeIndex >= 0 && unique(items[beforeIndex].key)) {
    return { lines: [items[beforeIndex].text], position: 'after' }
  }
  if (allowAfterLine && afterIndex < items.length && unique(items[afterIndex].key)) {
    return { lines: [items[afterIndex].text], position: 'before' }
  }
  if (beforeIndex >= 1) {
    const first = items[beforeIndex - 1].key
    const second = items[beforeIndex].key
    if (
      pairCountOf(baseKeys, first, second) === 1 &&
      pairCountOf(targetKeys, first, second) === 1
    ) {
      return { lines: [items[beforeIndex - 1].text, items[beforeIndex].text], position: 'after' }
    }
  }
  return null
}

function indentNote(lines) {
  if (!lines.length) return null
  const shifts = lines.map(({ from, to }) => to - from)
  const direction = shifts.every((d) => d > 0) ? 'in' : shifts.every((d) => d < 0) ? 'out' : 'mixed'
  const spaces = shifts.every((d) => d === shifts[0]) ? Math.abs(shifts[0]) : null
  return { lines: lines.map(({ text }) => text), direction, spaces }
}

/**
 * The change from `baseCode` (the step before, stageChangeBases) to `targetCode` (the stage):
 * - kind 'same': nothing changes (pickStageChange shows the whole stage, unmarked).
 * - kind 'changes': `hunks`, each { anchor: { lines, position: 'after'|'before' } | null,
 *   rows: [{ type: 'add'|'remove', text }], indent: { lines, direction, spaces } | null }.
 * - kind 'fallback' (with `reason`: 'most' | 'many' | 'big-add' | 'no-anchor'): show the whole
 *   program instead; `hunks` is [].
 * `fullRows` (always): the whole Complete as [{ type: 'same'|'add'|'remove'|'indent', text }],
 * removed lines in place, for the fall-back and "Show all the code". Its rows other than
 * 'remove' are the Complete's cleaned lines in order (cleanCodeLineIndexes gives their places).
 *
 * `excerpt` (a Support stage, stageChangeIsExcerpt): `targetCode` is a few lines of the program,
 * not all of it. The student's lines it leaves out are not removals: a removed line is kept only
 * when a new line in the same change only extends it or swaps a small piece of it (the pairs
 * matchInlinePairs finds, which pairInlineRows then shows as one row). Most of an excerpt is
 * new, so there is no 'most' fall-back. An excerpt may sit at any indent (lifted out of a
 * block), so the student's lines are read at the excerpt's indent first (excerptIndentShift).
 */
export function computeStageChange(baseCode, targetCode, { excerpt = false } = {}) {
  const toItems = (code) =>
    cleanCodeLines(code)
      .map((text, index) => ({ text, index, key: text.trim(), width: indentWidth(text) }))
      .filter((item) => item.key !== '')
  const targetLines = cleanCodeLines(targetCode)
  const targetItems = toItems(targetCode)
  const targetKeys = targetItems.map((item) => item.key)
  const rawBaseItems = toItems(baseCode)
  const baseKeys = rawBaseItems.map((item) => item.key)
  const keyOps = diffKeys(baseKeys, targetKeys)
  const baseItems = excerpt
    ? shiftIndent(rawBaseItems, excerptIndentShift(keyOps, rawBaseItems, targetItems))
    : rawBaseItems
  const diffOps = keyOps.map((op) =>
    op.op === 'same' && baseItems[op.a].width !== targetItems[op.b].width
      ? { ...op, op: 'indent' }
      : op
  )
  const ops = excerpt ? excerptOps(diffOps, baseItems, targetItems) : diffOps

  // The whole Complete, marked, with its own blank lines kept in place (trailing ones dropped).
  const fullRows = []
  let cursor = 0
  const typeOf = { same: 'same', indent: 'indent', add: 'add' }
  for (const op of ops) {
    if (op.op === 'remove') {
      fullRows.push({ type: 'remove', text: baseItems[op.a].text })
      continue
    }
    const item = targetItems[op.b]
    for (; cursor < item.index; cursor += 1)
      fullRows.push({ type: 'same', text: targetLines[cursor] })
    fullRows.push({ type: typeOf[op.op], text: item.text })
    cursor = item.index + 1
  }

  // Hunks: runs of changed ops, with the Complete item indexes either side of them.
  // Every op but a remove uses one Complete item, in order.
  const runs = []
  let open = null
  let targetSeen = 0
  for (const op of ops) {
    if (op.op === 'same') {
      open = null
      targetSeen += 1
      continue
    }
    if (!open) {
      open = { ops: [], before: targetSeen - 1 }
      runs.push(open)
    }
    open.ops.push(op)
    if (op.op !== 'remove') targetSeen += 1
    open.after = targetSeen
  }

  const result = (kind, hunks, reason = null) => ({ kind, reason, hunks, fullRows })
  if (!runs.length) return result('same', [])

  const changedTarget = ops.filter((op) => op.op === 'add' || op.op === 'indent').length
  const hunks = runs.map((run) => {
    const adds = run.ops.filter((op) => op.op === 'add')
    const removes = run.ops.filter((op) => op.op === 'remove')
    const rows = run.ops
      .filter((op) => op.op === 'add' || op.op === 'remove')
      .map((op) =>
        op.op === 'add'
          ? { type: 'add', text: targetItems[op.b].text }
          : { type: 'remove', text: baseItems[op.a].text }
      )
    const indent = indentNote(
      run.ops
        .filter((op) => op.op === 'indent')
        .map((op) => ({
          text: targetItems[op.b].text,
          from: baseItems[op.a].width,
          to: targetItems[op.b].width,
        }))
    )
    // New lines need a place. A swap's red line, or re-indented lines, are found by their own
    // text, so their anchor (the line before) is a help, not a must, and a swap never uses the
    // line after: the red line is already the "this line changes" row.
    const needsAnchor = adds.length > 0 && removes.length === 0
    const anchor =
      adds.length > 0 || removes.length > 0
        ? findAnchor(run.before, run.after, targetItems, baseKeys, targetKeys, {
            allowAfterLine: needsAnchor,
          })
        : null
    return { hunk: { anchor, rows, indent }, adds: adds.length, needsAnchor }
  })

  // A fall-back shows only the whole program (`fullRows`), so it has no hunks: a hunk there
  // could be a new line with no place.
  if (
    !excerpt &&
    targetItems.length &&
    changedTarget / targetItems.length > CHANGE_LIMITS.maxChangedShare
  ) {
    return result('fallback', [], 'most')
  }
  if (!excerpt && !targetItems.length && baseItems.length) return result('fallback', [], 'most')
  if (hunks.length > CHANGE_LIMITS.maxHunks) return result('fallback', [], 'many')
  if (hunks.some(({ adds }) => adds > CHANGE_LIMITS.maxAddedBlock)) {
    return result('fallback', [], 'big-add')
  }
  if (hunks.some(({ hunk, needsAnchor }) => needsAnchor && !hunk.anchor)) {
    return result('fallback', [], 'no-anchor')
  }
  return result(
    'changes',
    hunks.map(({ hunk }) => hunk)
  )
}

// ---- Inline change inside a line (platform request 135) ----
// A changed line that only gains text, or has a small swap, shows once with only the changed part
// marked. The line is split into tokens (names, numbers, whole strings, whitespace, single
// punctuation), the tokens are diffed, and neighbouring changed tokens make one change. A string
// swapped for one that shares its start or end (whole words) shows only the words that differ.

const LINE_TOKEN =
  /[\p{L}_][\p{L}\p{N}_]*|\d+(?:\.\d+)?|"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|\s+|[^]/gu

function lineTokens(text) {
  return text.match(LINE_TOKEN) ?? []
}

const isBlank = (text) => text.trim() === ''
const isWordChar = (ch) => ch !== undefined && /[\p{L}\p{N}_]/u.test(ch)
const isStringToken = (token) => token.length >= 2 && /^(["'])[^]*\1$/.test(token)

// One string swapped for another: [prefix, old middle, new middle, suffix], cut only between
// words, or null when they share no more than their quotes.
function splitStrings(oldString, newString) {
  if (!isStringToken(oldString) || !isStringToken(newString) || oldString[0] !== newString[0]) {
    return null
  }
  const shorter = Math.min(oldString.length, newString.length)
  const cutsWord = (text, at) => isWordChar(text[at - 1]) && isWordChar(text[at])
  let start = 0
  while (start < shorter && oldString[start] === newString[start]) start += 1
  while (start > 1 && (cutsWord(oldString, start) || cutsWord(newString, start))) start -= 1
  let end = 0
  while (
    end < shorter - start &&
    oldString[oldString.length - 1 - end] === newString[newString.length - 1 - end]
  ) {
    end += 1
  }
  while (
    end > 1 &&
    (cutsWord(oldString, oldString.length - end) || cutsWord(newString, newString.length - end))
  ) {
    end -= 1
  }
  if (start <= 1 && end <= 1) return null
  return [
    oldString.slice(0, start),
    oldString.slice(start, oldString.length - end),
    newString.slice(start, newString.length - end),
    newString.slice(newString.length - end),
  ]
}

// Every change view pairs its removed and added lines on each render, so the answers are kept.
const inlineCache = new Map()
const INLINE_CACHE_SIZE = 500

/**
 * The change from `oldLine` to `newLine` inside the line, or null when the two lines should stay a
 * red row and a green row: the lines match, their indent widths differ, only spaces changed, more
 * than about half the characters of either line changed, or there are 3 or more separate changes.
 * Returns { kind: 'insert' | 'change', pieces: [{ type: 'same' | 'add' | 'remove', text }] }:
 * 'insert' when the line only gains text. The pieces spell the new line (with its own indent) once
 * the 'remove' pieces are left out; each change is its 'remove' piece, then its 'add' piece.
 */
export function inlineLineChange(oldLine, newLine) {
  if (typeof oldLine !== 'string' || typeof newLine !== 'string') return null
  const key = `${oldLine}\u0000${newLine}`
  if (inlineCache.has(key)) return inlineCache.get(key)
  const found = computeInlineChange(oldLine, newLine)
  if (inlineCache.size >= INLINE_CACHE_SIZE) inlineCache.clear()
  inlineCache.set(key, found)
  return found
}

function computeInlineChange(oldLine, newLine) {
  if (indentWidth(oldLine) !== indentWidth(newLine)) return null
  const oldText = oldLine.trim()
  const lead = newLine.match(/^\s*/)[0]
  const newText = newLine.trim()
  if (!oldText || !newText || oldText === newText) return null
  const share = CHANGE_LIMITS.inlineMaxChangedShare
  // Cheap checks first: one line much longer than the other always changes over the share, and a
  // line sharing neither its first nor its last token is a new line.
  const longer = Math.max(oldText.length, newText.length)
  if (Math.abs(oldText.length - newText.length) > longer * share) return null
  const oldTokens = lineTokens(oldText)
  const newTokens = lineTokens(newText)
  if (oldTokens[0] !== newTokens[0] && oldTokens.at(-1) !== newTokens.at(-1)) return null
  const ops = diffKeys(oldTokens, newTokens)

  const pieces = []
  let changes = 0
  let group = null
  const push = (type, text) => {
    if (text === '') return
    const last = pieces.at(-1)
    if (last?.type === type && type === 'same') last.text += text
    else pieces.push({ type, text })
  }
  const closeGroup = () => {
    if (!group) return
    const { remove, add, removeTokens, addTokens } = group
    group = null
    // Only spaces changed here: show the new spacing as it is, not as a change.
    if (isBlank(remove) && isBlank(add)) {
      push('same', add)
      return
    }
    changes += 1
    const strings =
      removeTokens.length === 1 && addTokens.length === 1
        ? splitStrings(removeTokens[0], addTokens[0])
        : null
    if (strings) {
      push('same', strings[0])
      push('remove', strings[1])
      push('add', strings[2])
      push('same', strings[3])
      return
    }
    push('remove', remove)
    push('add', add)
  }
  push('same', lead)
  for (const op of ops) {
    if (op.op === 'same') {
      closeGroup()
      push('same', newTokens[op.b])
      continue
    }
    if (!group) group = { remove: '', add: '', removeTokens: [], addTokens: [] }
    if (op.op === 'remove') {
      group.remove += oldTokens[op.a]
      group.removeTokens.push(oldTokens[op.a])
    } else {
      group.add += newTokens[op.b]
      group.addTokens.push(newTokens[op.b])
    }
  }
  closeGroup()

  if (!changes || changes >= CHANGE_LIMITS.inlineMaxChanges) return null
  const removed = changedLength(pieces, 'remove')
  const added = changedLength(pieces, 'add')
  if (removed / oldText.length > share || added / newText.length > share) return null
  return { kind: removed === 0 ? 'insert' : 'change', pieces }
}

function changedLength(pieces, type) {
  return pieces.reduce((sum, piece) => sum + (piece.type === type ? piece.text.length : 0), 0)
}

// The share of the two lines an inline change touches (lower: the closer pair).
function changedShare(inline, oldLine, newLine) {
  const changed = changedLength(inline.pieces, 'remove') + changedLength(inline.pieces, 'add')
  return changed / (oldLine.trim().length + newLine.trim().length)
}

/**
 * Change-view rows (ChangeHunk's `rows`, or the whole-program `fullRows`) with each removed line
 * and the new line that only extends it, or swaps a small piece of it, made one row: the new
 * line's row, with `inline` (inlineLineChange) and type 'add' (it only gains text) or 'change'.
 * Pairs only inside a run of removed and added rows, in order, each new line with the removed line
 * it changes least. A run with more than CHANGE_LIMITS.inlineMaxRunLines on a side, and every
 * other row, is kept as it is.
 */
export function pairInlineRows(rows) {
  const out = []
  let index = 0
  while (index < rows.length) {
    if (rows[index].type !== 'remove' && rows[index].type !== 'add') {
      out.push(rows[index])
      index += 1
      continue
    }
    const run = []
    while (index < rows.length && (rows[index].type === 'remove' || rows[index].type === 'add')) {
      run.push(rows[index])
      index += 1
    }
    const merged = new Map()
    const dropped = new Set()
    for (const [at, best] of pairRun(run)) {
      dropped.add(best.r)
      const type = best.inline.kind === 'insert' ? 'add' : 'change'
      merged.set(at, { ...run[at], type, inline: best.inline })
    }
    run.forEach((row, at) => {
      if (!dropped.has(at)) out.push(merged.get(at) ?? row)
    })
  }
  return out
}

// The one place a run of removed and added rows is paired, for both the rows on screen
// (pairInlineRows) and a Support stage's excerpt (excerptOps), so the two cannot drift: an empty
// Map when the run has no removed line or more than CHANGE_LIMITS.inlineMaxRunLines on a side,
// else matchInlinePairs.
function pairRun(run) {
  const removeCount = run.filter((row) => row.type === 'remove').length
  const limit = CHANGE_LIMITS.inlineMaxRunLines
  if (!removeCount || removeCount > limit || run.length - removeCount > limit) return new Map()
  return matchInlinePairs(run)
}

// In a run of removed and added rows ([{ type, text }]), each new line's removed line: a Map from
// the new line's place to { r (the removed line's place), inline }. In order, each new line takes
// the removed line it changes least that comes after the last one taken.
function matchInlinePairs(run) {
  const pairs = new Map()
  let lastRemove = -1
  run.forEach((row, at) => {
    if (row.type !== 'add') return
    let best = null
    for (let r = lastRemove + 1; r < run.length; r += 1) {
      if (run[r].type !== 'remove') continue
      const inline = inlineLineChange(run[r].text, row.text)
      if (!inline) continue
      const share = changedShare(inline, run[r].text, row.text)
      if (!best || share < best.share) best = { r, inline, share }
    }
    if (!best) return
    lastRemove = best.r
    pairs.set(at, best)
  })
  return pairs
}

// A Support stage's line-diff ops (computeStageChange `excerpt`): each removed line is dropped
// unless a new line in its run pairs with it (pairRun). A run's removed lines are the student's
// lines the excerpt skipped, so a long run tries only the CHANGE_LIMITS.inlineMaxRunLines nearest
// the excerpt's next shared line (the last ones), or, in a run after the excerpt's last shared
// line, the first ones. A run too big to pair loses nothing: its skipped lines are never removals.
function excerptOps(ops, baseItems, targetItems) {
  const limit = CHANGE_LIMITS.inlineMaxRunLines
  const out = []
  let index = 0
  while (index < ops.length) {
    if (ops[index].op === 'same') {
      out.push(ops[index])
      index += 1
      continue
    }
    const run = []
    while (index < ops.length && ops[index].op !== 'same') {
      run.push(ops[index])
      index += 1
    }
    const trailing = index >= ops.length && index > run.length
    const removes = run.filter((op) => op.op === 'remove')
    const adds = run.filter((op) => op.op === 'add')
    const tried = trailing ? removes.slice(0, limit) : removes.slice(-limit)
    const rows = [
      ...tried.map((op) => ({ type: 'remove', text: baseItems[op.a].text, op })),
      ...adds.map((op) => ({ type: 'add', text: targetItems[op.b].text, op })),
    ]
    const kept = new Set()
    for (const { r } of pairRun(rows).values()) kept.add(rows[r].op)
    out.push(...run.filter((op) => op.op !== 'remove' || kept.has(op)))
  }
  return out
}

// How far an excerpt sits right of the student's code (negative: left), from the shared lines at
// the excerpt's own outermost indent: the shift most of them agree on (the first on a tie), or 0
// when none is shared. A line the excerpt moves deeper than that (into a new loop) is still an
// indent change.
function excerptIndentShift(ops, baseItems, targetItems) {
  const shared = ops.filter((op) => op.op === 'same')
  if (!shared.length) return 0
  const outer = Math.min(...targetItems.map((item) => item.width))
  const counts = new Map()
  for (const op of shared) {
    if (targetItems[op.b].width !== outer) continue
    const shift = outer - baseItems[op.a].width
    counts.set(shift, (counts.get(shift) ?? 0) + 1)
  }
  let best = 0
  let bestCount = 0
  for (const [shift, count] of counts) {
    if (count > bestCount) {
      best = shift
      bestCount = count
    }
  }
  return best
}

// The student's lines re-indented by `shift` spaces (never below 0), so they read at the
// excerpt's indent: a matching line is not a re-indent and a small swap still pairs.
function shiftIndent(items, shift) {
  if (!shift) return items
  return items.map((item) => {
    const width = Math.max(0, item.width + shift)
    return { ...item, width, text: ' '.repeat(width) + item.text.trimStart() }
  })
}

/**
 * The Copy the Code panel's anchored look: { anchor, rows, beside } with the typed lines as adds,
 * or null with no `copyAfter` / `copyBefore` (after wins). The anchor takes its indent from
 * `starter` (starterCodeOf) when its matches agree. A typed line that only extends it, or the
 * starter line beside it on the typed side, shows only the extension (an 'add' row with `inline`).
 * `beside`: that starter line, on the other side of the typed lines (an anchor of the opposite
 * position), so they read as slotting in between; left out when the anchor names no one starter
 * line, at the start or end of the code, or when a typed line repeats or extends either line (a
 * new line like one of them, `colour = "pink"` under `colour = "orange"`, keeps it).
 * `swaps` (idea tabs): a one-line idea swapping a small piece of that starter line beside the
 * anchor replaces it, one 'change' row, and the starter line past it is `beside`.
 * A `#@yours` line is a 'yours' row (its indent as `text`). `indent` (request 151, copyIndent):
 * the starter lines the typed block line wraps; a line of them is then never an anchor row.
 */
export function copyAnchorRows({ code, after, before, starter = '', complete, swaps = false }) {
  const named = (value) => typeof value === 'string' && value.trim() !== ''
  const position = named(after) ? 'after' : named(before) ? 'before' : null
  if (!position) return null
  const anchorText = (position === 'after' ? after : before).replace(/\s+$/, '')
  const typed = String(code ?? '')
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+$/, ''))
  while (typed.length && typed.at(-1) === '') typed.pop()
  const [own, near, beyond] = extensionCandidates(starter, anchorText, position)
  const candidates = [own, near].filter((line) => line !== undefined)
  // Only a one-line idea swaps: in a longer one a line like its neighbour is a new branch.
  const one = typed.filter((text) => text.trim() && !isYoursLine(text)).length === 1
  const swapOf = (text) => (swaps && one && near ? inlineLineChange(near, text) : null)
  const swapAt = typed.findIndex((text) => swapOf(text)?.kind === 'change')
  const extension = (text) => {
    if (!candidates.length || !text.trim()) return null
    const found = candidates
      .map((line) => inlineLineChange(line, text))
      .filter((inline) => inline?.kind === 'insert')
    return found.length === 1 ? found[0] : null
  }
  const same = new Set(cleanCodeLines(starter).filter((l) => l.trim() === anchorText.trim()))
  const shown = same.size === 1 ? [...same][0] : anchorText
  const touches = (line) =>
    typed.some(
      (t) => t.trim() === line.trim() || inlineLineChange(line.trim(), t.trim())?.kind === 'insert'
    )
  let beside =
    swapAt >= 0
      ? beyond && !touches(beyond) && beyond
      : candidates.length === 2 && !candidates.some(touches) && near
  const indent = copyIndent(typed, anchorText, position, starter, complete)
  // With `before` and an indent note the place line is in the note: the line before it marks
  // the place instead, none on the first line.
  let anchor = { lines: [shown], position }
  const above = beside || near
  if (indent && position === 'before') anchor = above ? { lines: [above], position: 'after' } : null
  if (indent) beside = false
  return {
    anchor,
    rows: typed.map((text, at) => {
      if (isYoursLine(text)) return { type: 'yours', text: /^\s*/.exec(text)[0] }
      if (at === swapAt) return { type: 'change', text, inline: swapOf(text) }
      const inline = extension(text)
      return inline ? { type: 'add', text, inline } : { type: 'add', text }
    }),
    beside: beside
      ? { lines: [beside], position: position === 'after' ? 'before' : 'after' }
      : undefined,
    ...(indent && { indent }),
  }
}

// A line's code without its comment.
const codeOf = (line) => /^(?:[^#'"]|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")*/.exec(line)[0].trim()

// Request 151: when the last typed line opens a block (ends in ':'), the starter lines after the
// place that the child pushes in with Tab, at their new indent, or null. Only the Complete stage
// says which: a wrong instruction is worse than none. Its typed lines are found by those after
// the last `#@yours` (the child's own lines can be anything).
function copyIndent(typed, anchorText, position, starter, complete) {
  const real = typed.filter((text) => text.trim())
  if (!real.length || !codeOf(real.at(-1)).endsWith(':')) return null
  const lines = cleanCodeLines(starter)
  const key = anchorText.trim()
  const hits = lines.flatMap((line, at) => (line.trim() === key ? [at] : []))
  if (hits.length !== 1) return null
  const next = lines.slice(hits[0] + (position === 'after' ? 1 : 0)).filter((line) => line.trim())
  const full = cleanCodeLines(complete).filter((line) => line.trim())
  const bare = (line = '') => codeOf(line) || line.trim()
  const isKey = (line) => line?.trim() === key
  const own = real.slice(real.map(isYoursLine).lastIndexOf(true) + 1).map(bare)
  const ends = full.flatMap((_, from) => {
    const end = from + own.length
    const after = own.length < real.length ? full.slice(0, from).some(isKey) : isKey(full[from - 1])
    const placed = position === 'after' ? after : isKey(full[end])
    return placed && own.every((text, i) => bare(full[from + i]) === text) ? [end] : []
  })
  if (ends.length !== 1) return null
  // The next starter lines inside the typed block, past any new lines there.
  const header = indentWidth(full[ends[0] - 1])
  const moved = []
  let at = ends[0]
  for (; at < full.length && indentWidth(full[at]) > header; at += 1) {
    const line = next[moved.length]
    if (line?.trim() === full[at].trim() && indentWidth(full[at]) === indentWidth(line) + 4) {
      moved.push(full[at])
    }
  }
  // The line after the block shows the list is whole.
  const rest = next[moved.length]
  const whole =
    rest === undefined ||
    (codeOf(rest) && full[at]?.trim() === rest.trim() && indentWidth(full[at]) <= indentWidth(rest))
  return whole && moved.length ? { lines: moved, direction: 'tab' } : null
}

// The starter lines a typed line may extend: the anchor line (when its text names one line) and
// the next non-blank line on the side the typed lines go; then the line past that one.
function extensionCandidates(starter, anchorText, position) {
  const lines = cleanCodeLines(starter).filter((line) => line.trim())
  const key = anchorText.trim()
  const matches = lines.flatMap((line, at) => (line.trim() === key ? [at] : []))
  if (matches.length !== 1) return []
  const at = matches[0]
  const step = position === 'after' ? 1 : -1
  return [lines[at], lines[at + step], lines[at + 2 * step]].filter((line) => line !== undefined)
}
