import { EditorState, Compartment, StateEffect, StateField } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  WidgetType,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from '@codemirror/view'
import {
  defaultKeymap,
  indentWithTab,
  history,
  historyKeymap,
  invertedEffects,
} from '@codemirror/commands'
import {
  bracketMatching,
  syntaxHighlighting,
  defaultHighlightStyle,
  indentOnInput,
  indentUnit,
  HighlightStyle,
} from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { autocompletion, closeBrackets } from '@codemirror/autocomplete'
import { python } from '@codemirror/lang-python'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import { noteRowDOM, noteRowsExtension } from './noteRows'

// ─── Headstart brand theme ───────────────────────────────────────────────────

const headstartTheme = EditorView.theme(
  {
    '&': {
      fontSize: '15px',
      fontFamily: "'JetBrains Mono', monospace",
      backgroundColor: '#fafafa',
      height: '100%',
    },
    // CodeMirror's base theme sets `monospace` on the scroller, which beats the font above.
    // Ligatures off so != and <= show as typed, not as ≠ and ≤ (as in the output panel).
    '.cm-scroller': { fontFamily: "'JetBrains Mono', monospace", fontVariantLigatures: 'none' },
    '.cm-content': { padding: '8px 0', caretColor: '#6222CC' },
    '.cm-line': { padding: '0 14px' },
    '.cm-activeLine': { backgroundColor: 'rgba(240, 234, 250, 0.5)' },
    '.cm-gutters': {
      backgroundColor: '#f0f0f0',
      color: '#9ca3af',
      border: 'none',
      borderRight: '1px solid #e5e7eb',
    },
    '.cm-activeLineGutter': { backgroundColor: '#e8daf8' },
    '.cm-selectionBackground, ::selection': { backgroundColor: '#e9d5ff' },
    '.cm-focused .cm-selectionBackground': { backgroundColor: '#e9d5ff' },
    '.cm-remoteSelection': { backgroundColor: 'rgba(250, 204, 21, 0.42)' },
    '.cm-remoteCursor': {
      borderLeft: '2px solid #f59e0b',
      marginLeft: '-1px',
      height: '1.25em',
      display: 'inline-block',
      verticalAlign: 'text-bottom',
    },
    '.cm-errorLine': {
      backgroundColor: 'rgba(220, 38, 38, 0.14)',
      borderLeft: '3px solid #dc2626',
    },
    '.cm-cursor': { borderLeftColor: '#6222CC', borderLeftWidth: '2px' },
    '.cm-matchingBracket': { backgroundColor: '#e9d5ff', outline: 'none' },
    '.cm-tooltip.cm-tooltip-autocomplete': {
      border: '1px solid #e5e7eb',
      borderRadius: '6px',
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
    },
  },
  { dark: false }
)

const headstartHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#7c3aed', fontWeight: 'bold' },
  { tag: t.string, color: '#059669' },
  { tag: t.comment, color: '#9ca3af', fontStyle: 'italic' },
  { tag: t.number, color: '#0284c7' },
  { tag: t.operator, color: '#374151' },
  { tag: t.function(t.variableName), color: '#2563eb' },
  { tag: t.definition(t.variableName), color: '#111827' },
  { tag: t.typeName, color: '#b45309' },
  { tag: t.bool, color: '#7c3aed' },
  { tag: t.null, color: '#7c3aed' },
  { tag: t.atom, color: '#7c3aed' },
  { tag: t.className, color: '#b45309' },
  { tag: t.attributeName, color: '#0284c7' },
  { tag: t.attributeValue, color: '#059669' },
  { tag: t.tagName, color: '#b91c1c' },
  { tag: t.angleBracket, color: '#6b7280' },
  { tag: t.propertyName, color: '#2563eb' },
])

// ─── Compartments for runtime config changes ─────────────────────────────────

export const readOnlyCompartment = new Compartment()
export const languageCompartment = new Compartment()
export const tabSizeCompartment = new Compartment()
export const indentUnitCompartment = new Compartment()

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Editor language name → CodeMirror language support. Unknown names get Python.
const LANGUAGE_EXTENSIONS = { python, html, css, javascript }
// Tab width per editor language (PEP 8's four spaces for Python); every other language uses 2.
const TAB_SIZES = { python: 4 }
const DEFAULT_TAB_SIZE = 2

export function getLanguageExtension(type) {
  const language = Object.hasOwn(LANGUAGE_EXTENSIONS, type ?? '') ? type : 'python'
  return LANGUAGE_EXTENSIONS[language]()
}

export function getTabSize(type) {
  return Object.hasOwn(TAB_SIZES, type ?? '') ? TAB_SIZES[type] : DEFAULT_TAB_SIZE
}

export function getIndentUnit(type) {
  return ' '.repeat(getTabSize(type))
}

// Soft line wrapping for touch screens. A tablet hides CodeMirror's horizontal scrollbar, so a
// long line was simply cut off at the panel edge. Wrapped rows get a hanging indent so they
// read as the same line, never as a new (wrongly indented) Python line.
const lineWrapTheme = EditorView.theme({
  '.cm-lineWrapping .cm-line': {
    paddingLeft: 'calc(14px + 2ch)',
    textIndent: '-2ch',
  },
})

export function lineWrapExtension(wrap) {
  return wrap ? [EditorView.lineWrapping, lineWrapTheme] : []
}

export function createBaseExtensions(
  type = 'python',
  readOnly = false,
  { wrapLines = false } = {}
) {
  return [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    bracketMatching(),
    closeBrackets(),
    autocompletion(),
    indentOnInput(),
    drawSelection(),
    keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
    headstartTheme,
    syntaxHighlighting(headstartHighlight),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    languageCompartment.of(getLanguageExtension(type)),
    tabSizeCompartment.of(EditorState.tabSize.of(getTabSize(type))),
    indentUnitCompartment.of(indentUnit.of(getIndentUnit(type))),
    readOnlyCompartment.of(EditorState.readOnly.of(readOnly)),
    lineWrapExtension(wrapLines),
  ]
}

// ─── Line hints ──────────────────────────────────────────────────────────────
// Author hints attached to lines of starter code (see ./lineHints.js for the authoring syntax
// and anchoring). Each hinted line gets a row under it, shaped like the tutor's note
// (./noteRows.js); nothing sits inline, so the caret is drawn where the letters go (30 Nov). A tap
// on the row puts the caret on its line. Hints are never part of the document. A hint follows its
// line through edits and goes when the line itself is deleted (its text and a line break), coming
// back if that is undone; clearing the line's text keeps it.
// Dispatch `setLineHints.of([{ line, text }])` (1-based lines, already anchored — see
// chooseLineHints) to replace the hints; `[]` or null clears them.
export const setLineHints = StateEffect.define()
// Counts the setLineHints, so Undo puts back a deleted line's hint only while the hints set when
// it went still show (not once cleared or replaced).
const hintSets = StateField.define({
  create: () => 0,
  update: (sets, tr) => sets + tr.effects.filter((effect) => effect.is(setLineHints)).length,
})
// Puts back hints a deleted line took with it (`{ sets, hints: [{ pos, text }] }`); only Undo
// sends it. Assoc 1: a line start stays after text put back in front of it (a joined deletion).
const restoreLineHints = StateEffect.define({
  map: ({ sets, hints }, mapping) => ({
    sets,
    hints: hints.map(({ pos, text }) => ({ pos: mapping.mapPos(pos, 1), text })),
  }),
})

// Whether a change removed the whole line [from, to] together with a line break next to it
// (also used by the #@peek band, ./peekBandEditor.js).
export function lineRemoved(changes, from, to) {
  let removed = false
  changes.iterChangedRanges((fromA, toA) => {
    if (fromA <= from && toA >= to && (fromA < from || toA > to)) removed = true
  })
  return removed
}

// The hints whose lines a transaction deletes.
function removedHints(transaction, hints) {
  if (!transaction.docChanged) return []
  return hints.filter((hint) => {
    const line = transaction.startState.doc.lineAt(hint.pos)
    return lineRemoved(transaction.changes, line.from, line.to)
  })
}

// Holds the hints as `[{ pos, text }]`, `pos` the start of the hinted line.
export const lineHintsField = StateField.define({
  create() {
    return []
  },
  update(hints, transaction) {
    const { doc } = transaction.state
    const removed = removedHints(transaction, hints)
    // Kept at their line's start: a hint stays with its line wherever in it the student types.
    let next = !transaction.docChanged
      ? hints
      : hints
          .filter((hint) => !removed.includes(hint))
          .map(({ pos, text }) => ({
            pos: doc.lineAt(transaction.changes.mapPos(pos, 1)).from,
            text,
          }))
    for (const effect of transaction.effects) {
      if (
        effect.is(restoreLineHints) &&
        effect.value.sets === transaction.startState.field(hintSets)
      )
        next = next.concat(
          effect.value.hints.map(({ pos, text }) => ({ pos: doc.lineAt(pos).from, text }))
        )
      if (!effect.is(setLineHints)) continue
      next = (effect.value ?? [])
        .filter(
          (hint) =>
            Number.isInteger(hint?.line) &&
            hint.line >= 1 &&
            hint.line <= doc.lines &&
            typeof hint.text === 'string' &&
            hint.text
        )
        .map((hint) => ({ pos: doc.line(hint.line).from, text: hint.text }))
    }
    return next
  },
})

// Undo of a line's deletion brings its hint back (the positions are the line's, before it went).
const lineHintsUndo = invertedEffects.of((transaction) => {
  const hints = removedHints(transaction, transaction.startState.field(lineHintsField))
  return hints.length
    ? [restoreLineHints.of({ sets: transaction.state.field(hintSets), hints })]
    : []
})

// The hints grouped by line: `[{ line, texts }]` in document order.
function hintsByLine(state) {
  const byLine = new Map()
  for (const hint of state.field(lineHintsField)) {
    const line = state.doc.lineAt(hint.pos)
    if (!byLine.has(line.from)) byLine.set(line.from, { line, texts: [] })
    byLine.get(line.from).texts.push(hint.text)
  }
  return [...byLine.values()].sort((a, b) => a.line.from - b.line.from)
}

// What a state's hints show as `[{ line, text }]` (texts joined per line).
export function getLineHints(state) {
  if (!state.field(lineHintsField, false)) return []
  return hintsByLine(state).map(({ line, texts }) => ({
    line: line.number,
    text: texts.join(' · '),
  }))
}

class LineHintRowWidget extends WidgetType {
  constructor(text) {
    super()
    this.text = text
  }
  eq(other) {
    return other.text === this.text
  }
  toDOM(view) {
    // A tap puts the caret at its line's end (a values line then selects its value).
    const onPress = () => {
      const anchor = view.state.doc.lineAt(view.posAtDOM(row)).to
      view.dispatch({ selection: { anchor }, userEvent: 'select.pointer' })
    }
    const { row } = noteRowDOM(view, 'cm-lineHintRow', '💡', this.text, { onPress })
    row.setAttribute('aria-label', `Hint: ${this.text}`)
    return row
  }
  ignoreEvent() {
    return true
  }
}

// Side 1: before a tutor note's row (side 2) on the same line.
const hintRow = (text) =>
  Decoration.widget({ widget: new LineHintRowWidget(text), block: true, side: 1 })
const lineHintDecorations = EditorView.decorations.compute([lineHintsField], (state) =>
  Decoration.set(
    hintsByLine(state).map(({ line, texts }) => hintRow(texts.join(' · ')).range(line.to))
  )
)

const lineHintTheme = EditorView.baseTheme({
  '.cm-lineHintRow': { '--note-bg': '#fff7e0', '--note-line': '#f5c542', '--note-ink': '#7a5b00' },
  '.cm-lineHintRow, .cm-lineHintRow *': { cursor: 'pointer', userSelect: 'none' },
  '.cm-lineHintRowPill': { fontWeight: 600 },
})

// The line-hint extension: add it to an editor, then dispatch setLineHints.
export function lineHintsExtension() {
  return [
    hintSets,
    lineHintsField,
    lineHintsUndo,
    lineHintDecorations,
    lineHintTheme,
    noteRowsExtension,
  ]
}
