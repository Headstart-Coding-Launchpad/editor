// Tutor highlights and pins in CodeMirror, in the student's editor and the tutor's mirror alike:
// box / band / pin caret, and a bubble with one Got it button (teacherNoteBubbles.js). Rules:
// docs/agents/classroom-behaviours.md, "Teacher Code Highlights".
import { ChangeSet, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { indentUnit } from '@codemirror/language'
import { decodeFileKey } from './fileKeys'
import { teacherNoteBubbles } from './teacherNoteBubbles'
import { NOTE_SHAPES } from './tutorQuickNotes'

export { packBubbles, teacherNoteDismiss } from './teacherNoteBubbles'

export const PIN_NOTE_MAX = 80

// The CodeMirror user-event types that are the student's own editing (see CodeEditor.jsx).
export const USER_EDIT_EVENTS = ['input', 'delete', 'move', 'undo', 'redo']

export const setTeacherHighlights = StateEffect.define()

const isPin = (h) => h.kind === 'pin'

/** The session's `teacherHighlights` map as editor items, for one file (or every file: null). */
export function teacherHighlightsFor(raw, file = null) {
  return Object.entries(raw ?? {})
    .filter(([, h]) => file === null || decodeFileKey(h.file) === file)
    .map(([id, h]) => ({ id, kind: h.kind, from: h.from, to: h.to, emoji: h.emoji, note: h.note }))
}

/**
 * The smallest single change turning `current` into `next`: the shared prefix and suffix are
 * left alone, so decorations on untouched text (teacher highlights, the remote selection) map
 * through an outside update instead of being wiped by a whole-document replace.
 */
export function minimalReplace(current, next) {
  const max = Math.min(current.length, next.length)
  let start = 0
  while (start < max && current.charCodeAt(start) === next.charCodeAt(start)) start++
  let end = 0
  while (
    end < max - start &&
    current.charCodeAt(current.length - 1 - end) === next.charCodeAt(next.length - 1 - end)
  ) {
    end++
  }
  return { from: start, to: current.length - end, insert: next.slice(start, next.length - end) }
}

/**
 * The smallest changes turning `current` into `next`, one per place the text differs (a line
 * diff; each differing run, or each of its lines when both sides have as many, then trimmed to
 * its changed characters). Two edits in one update (a child's debounced write) must not become
 * one span between them: the tutor's cursor, pin or highlight on the untouched lines between
 * would collapse into it.
 */
export function replaceChanges(current, next) {
  if (current === next) return []
  // Every line ends in a newline, the last one in a borrowed one, so that it still equals the
  // same line elsewhere; "inside" then moves a change at the very end back inside `current`.
  const split = (text) => `${text}\n`.match(/[^\n]*\n/g)
  const inside = ({ from, to, insert }) =>
    to <= current.length
      ? { from, to, insert }
      : { from: from - 1, to: to - 1, insert: insert && `\n${insert.slice(0, -1)}` }
  const a = split(current)
  const b = split(next)
  let head = 0
  while (head < a.length && head < b.length && a[head] === b[head]) head++
  let tail = 0
  while (tail < a.length - head && tail < b.length - head && a.at(-1 - tail) === b.at(-1 - tail)) {
    tail++
  }
  const from = a.slice(0, head).join('').length
  const midA = a.slice(head, a.length - tail)
  const midB = b.slice(head, b.length - tail)
  const whole = () => [inside(shifted(minimalReplace(midA.join(''), midB.join('')), from))]
  if (midA.length * midB.length > 250000) return whole()
  // lcs[i][j]: lines kept between midA[i..] and midB[j..].
  const lcs = Array.from({ length: midA.length + 1 }, () => new Array(midB.length + 1).fill(0))
  for (let i = midA.length - 1; i >= 0; i--) {
    for (let j = midB.length - 1; j >= 0; j--) {
      lcs[i][j] =
        midA[i] === midB[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  const changes = []
  let [i, j, at] = [0, 0, from]
  while (i < midA.length || j < midB.length) {
    if (i < midA.length && j < midB.length && midA[i] === midB[j]) {
      at += midA[i++].length
      j++
      continue
    }
    const [i0, j0, at0] = [i, j, at]
    while (
      (i < midA.length || j < midB.length) &&
      !(i < midA.length && j < midB.length && midA[i] === midB[j])
    ) {
      if (j === midB.length || (i < midA.length && lcs[i + 1][j] >= lcs[i][j + 1]))
        at += midA[i++].length
      else j++
    }
    let before = midA.slice(i0, i)
    let after = midB.slice(j0, j)
    if (before.length !== after.length) [before, after] = [[before.join('')], [after.join('')]]
    let lineAt = at0
    before.forEach((line, k) => {
      const change = minimalReplace(line, after[k])
      if (change.from !== change.to || change.insert) changes.push(shifted(change, lineAt))
      lineAt += line.length
    })
  }
  return changes.map(inside)
}

const shifted = (change, by) => ({ ...change, from: change.from + by, to: change.to + by })

/**
 * A pending spot or range moved from its `text` to `nextText` the way the editor moves the marker
 * (itself if unchanged, null once a range's code is gone). Keep the result at every mirrored
 * update: several updates taken in one jump can lose the spot.
 */
export function mapThroughText(item, nextText) {
  const { text } = item
  if (text === nextText) return item
  const moved = mapItem(item, ChangeSet.of(replaceChanges(text, nextText), text.length))
  return isPin(moved) || moved.from < moved.to ? { ...moved, text: nextText } : null
}

// A pin's caret; `pending` is the tutor's clicked spot before Send (mirror only, no note); `arrow`
// ('Out') adds a move-back arrow by it.
class PinWidget extends WidgetType {
  constructor(pending, arrow) {
    super()
    this.pending = !!pending
    this.arrow = arrow ?? ''
  }
  eq(other) {
    return other.pending === this.pending && other.arrow === this.arrow
  }
  toDOM() {
    const caret = document.createElement('span')
    caret.className = this.pending ? 'cm-teacherPin cm-teacherPinPending' : 'cm-teacherPin'
    if (this.arrow) caret.classList.add(`cm-teacherPin${this.arrow}`)
    caret.setAttribute('aria-hidden', 'true')
    return caret
  }
}

// A ready message's tag after the line's code ("move in →"), so the child sees what to do.
class TagWidget extends WidgetType {
  constructor(text) {
    super()
    this.text = text
  }
  eq(other) {
    return other.text === this.text
  }
  toDOM() {
    const tag = Object.assign(document.createElement('span'), { className: 'cm-teacherTag' })
    tag.textContent = this.text
    tag.setAttribute('aria-hidden', 'true')
    return tag
  }
}

function buildDecorations(doc, items) {
  const ranges = []
  const indented = new Set() // lines already shaded and tagged by an indent mark
  for (const h of items) {
    // A selection ending at the very start of a line (a whole line with its newline) belongs
    // to the line before.
    const endsAtLineStart = h.to > h.from && doc.lineAt(h.to).from === h.to
    const first = doc.lineAt(h.from)
    const last = doc.lineAt(endsAtLineStart ? h.to - 1 : h.to)
    const shape = h.pending ? null : NOTE_SHAPES[h.emoji]
    if (isPin(h) && shape?.indent) {
      if (indented.has(first.number)) continue
      indented.add(first.number)
      ranges.push(Decoration.line({ class: 'cm-teacherHighlightBand' }).range(first.from))
    } else if (isPin(h)) {
      const pin = new PinWidget(h.pending, shape?.pin)
      ranges.push(Decoration.widget({ widget: pin, side: 1 }).range(h.from))
      if (h.pending) continue
    } else if (first.number === last.number) {
      ranges.push(Decoration.mark({ class: 'cm-teacherHighlight' }).range(h.from, h.to))
    } else {
      for (let n = first.number; n <= last.number; n++) {
        ranges.push(Decoration.line({ class: 'cm-teacherHighlightBand' }).range(doc.line(n).from))
      }
    }
    if (shape?.tag) {
      ranges.push(Decoration.widget({ widget: new TagWidget(shape.tag), side: 1 }).range(last.to))
    }
    if (shape?.after) {
      ranges.push(Decoration.line({ class: 'cm-teacherAfterLine' }).range(last.from))
    }
  }
  return Decoration.set(ranges, true)
}

const blue = 'rgba(37, 99, 235, 0.6)'
const teacherHighlightsTheme = EditorView.baseTheme({
  '.cm-teacherHighlight': {
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
    outline: `1px solid ${blue}`,
    borderRadius: '3px',
  },
  '.cm-teacherHighlightBand': {
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    boxShadow: `inset 3px 0 0 ${blue}`,
  },
  '.cm-teacherPin': {
    display: 'inline-block',
    width: 0,
    height: '1.2em',
    borderLeft: '2px solid #2563eb',
    verticalAlign: 'text-bottom',
  },
  '.cm-teacherPinPending': { borderLeft: '3px solid #6222CC', boxShadow: '0 0 0 2px #ede9fe' },
  // The move-back arrow, drawn over the code before the caret without moving it.
  '.cm-teacherPinOut': { position: 'relative' },
  '.cm-teacherPinOut::after': {
    position: 'absolute',
    color: '#2563eb',
    fontWeight: 700,
    lineHeight: 1,
    pointerEvents: 'none',
    content: '"⟵"',
    right: '0.2em',
    top: '0.1em',
  },
  '.cm-teacherTag': {
    marginLeft: '0.8em',
    padding: '0 8px',
    borderRadius: '999px',
    background: '#2563eb',
    color: '#fff',
    font: '700 0.82em/1.5 var(--font-body, sans-serif)',
    whiteSpace: 'nowrap',
  },
  // A dashed green line under the line ("put it after this line"), drawn without moving code.
  // (A pseudo-element: Python block brackets set the line's own background inline.)
  '.cm-teacherAfterLine': { position: 'relative' },
  '.cm-teacherAfterLine::after': {
    content: '""',
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderBottom: '2px dashed #16a34a',
    pointerEvents: 'none',
  },
})

// Moves a highlight (from forward, to back) or a pin (typed text goes before it) through a change.
function mapItem(h, changes) {
  const from = changes.mapPos(h.from, 1)
  return { ...h, from, to: isPin(h) ? from : changes.mapPos(h.to, -1) }
}

// The width of the leading spaces and tabs on the line holding `pos`.
const indentAt = (state, pos) =>
  [.../^[ \t]*/.exec(state.doc.lineAt(pos).text)[0]].reduce(
    (width, c) => width + (c === '\t' ? state.tabSize : 1),
    0
  )

export const teacherHighlightsField = StateField.define({
  create() {
    return { decorations: Decoration.none, highlights: [], hidden: new Map() }
  },
  update(value, transaction) {
    let { highlights, hidden } = value
    let changed = false
    const { doc } = transaction.state
    if (transaction.docChanged && (highlights.length > 0 || hidden.size > 0)) {
      // The user's own edit inside a highlighted range clears that highlight for good. A pin,
      // every other highlight, and everything under an outside change (task switch, a live
      // mirror update) is mapped so it stays on its code.
      const touched = new Set()
      if (USER_EDIT_EVENTS.some((type) => transaction.isUserEvent(type))) {
        transaction.changes.iterChangedRanges((fromA, toA) => {
          for (const h of highlights) {
            if (!isPin(h) && fromA < h.to && toA > h.from) touched.add(h.id)
          }
        })
      }
      const { state, startState } = transaction
      const unit = state.facet(indentUnit).length
      const byUser = USER_EDIT_EVENTS.some((type) => transaction.isUserEvent(type))
      // The child's own edit indented an indent mark's line: that mark is done. Only the line's
      // leading space may grow: not a delete or a join that leaves it on an indented line.
      const codeAt = (s, pos) => s.doc.lineAt(pos).text.trimStart()
      let lines = false // a line break was deleted
      transaction.changes.iterChangedRanges((fromA, toA) => {
        lines ||= startState.doc.sliceString(fromA, toA).includes('\n')
      })
      const done = (h, next) => {
        if (!byUser || lines || !('indent' in h)) return false
        const now = indentAt(state, next.from)
        const grew = now > indentAt(startState, h.from)
        return (
          grew && now >= h.indent + unit && codeAt(state, next.from) === codeAt(startState, h.from)
        )
      }
      // A pin past the end of the code as it first arrived (the child's saved code not loaded
      // yet) goes to its stored spot once the code reaches it. Only that first load: a later
      // change must not make it jump. Hidden ones too.
      const move = (h) => {
        const next = mapItem(h, transaction.changes)
        if (!byUser && next.want <= doc.length) {
          next.from = next.to = next.want
          if ('indent' in next) next.indent = indentAt(state, next.from)
        }
        if (byUser || startState.doc.length > 0) delete next.want
        return next
      }
      highlights = highlights
        .filter((h) => !touched.has(h.id))
        .flatMap((h) => {
          const next = move(h)
          return done(h, next) || (!isPin(h) && next.from >= next.to) ? [] : [next]
        })
      hidden = new Map([...hidden].map(([id, h]) => [id, move(h)]))
      changed = true
    }
    for (const effect of transaction.effects) {
      if (!effect.is(setTeacherHighlights)) continue
      // The incoming list says which exist. One already shown keeps its mapped position (the
      // stored one predates the latest edits). One hidden for a while (the caller passed [] during
      // a tutor edit, a broadcast or a previous task's view) comes back where it had moved to:
      // its spot when hidden if the code is the same again, else that spot mapped through the
      // changes since. Only a new one is placed at its stored position.
      const max = doc.length
      const current = new Map(highlights.map((h) => [h.id, h]))
      const incoming = new Set((effect.value ?? []).map((h) => h.id))
      hidden = new Map(hidden)
      for (const h of highlights) {
        if (!incoming.has(h.id)) hidden.set(h.id, { ...h, at: h, doc })
      }
      highlights = []
      for (const h of effect.value ?? []) {
        const existing = current.get(h.id)
        if (existing) {
          highlights.push({ ...existing, emoji: h.emoji, note: h.note })
          continue
        }
        const back = hidden.get(h.id)
        hidden.delete(h.id)
        const placed = back ? (back.doc.eq(doc) ? back.at : back) : h
        const from = Math.min(Math.max(placed.from ?? 0, 0), max)
        const to = isPin(h) ? from : Math.min(Math.max(placed.to ?? from, 0), max)
        if (!isPin(h) && from >= to) continue
        const { id, kind, emoji, note, pending } = h
        const item = { id, kind, emoji, note, pending, from, to }
        const want = back ? back.want : h.from
        if (isPin(h) && want > max) item.want = want
        if (isPin(h) && !pending && NOTE_SHAPES[emoji]?.indent)
          item.indent = back ? placed.indent : indentAt(transaction.state, from)
        highlights.push(item)
      }
      changed = true
    }
    if (!changed) return value
    return { highlights, hidden, decorations: buildDecorations(doc, highlights) }
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.decorations),
    teacherHighlightsTheme,
    teacherNoteBubbles(field),
  ],
})

/**
 * The ids of the highlights a view update cleared because the user edited inside them; the
 * editor reports each through onHighlightDismiss.
 */
export function highlightsClearedByUserEdit(update) {
  const ids = (state) => state.field(teacherHighlightsField, false)?.highlights ?? []
  const before = ids(update.startState)
  if (before.length === 0) return []
  const after = new Set(ids(update.state).map((h) => h.id))
  return before.filter((h) => !after.has(h.id)).map((h) => h.id)
}
