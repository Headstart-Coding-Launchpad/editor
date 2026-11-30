import { describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { history, redo, undo, undoDepth } from '@codemirror/commands'
import { getLineHints, lineHintsExtension, setLineHints } from '../codemirror.js'
import { chooseLineHints, parseLineHints } from '../lineHints.js'

// These drive the line-hint StateField through an EditorState; the rows in a real view are in
// ./hintRows.test.js, and their layout (arrow, gutter) needs a real browser check.

function stateWithHints(doc, hints) {
  const state = EditorState.create({ doc, extensions: [history(), lineHintsExtension()] })
  return state.update({ effects: setLineHints.of(hints) }).state
}

function insertAt(state, from, insert) {
  return state.update({ changes: { from, insert }, userEvent: 'input' }).state
}

function deleteRange(state, from, to) {
  return state.update({ changes: { from, to }, userEvent: 'delete' }).state
}

const DOC = 'x = 1\ncolour = "red"\nprint(colour)'

describe('line hints StateField', () => {
  it('shows the hints it is given', () => {
    const state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'Change the colour' }])
  })

  it('joins several hints on one line', () => {
    const state = stateWithHints(DOC, [
      { line: 2, text: 'First' },
      { line: 2, text: 'Second' },
    ])
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'First · Second' }])
  })

  it('ignores hints for lines that do not exist', () => {
    const state = stateWithHints(DOC, [
      { line: 9, text: 'Nowhere' },
      { line: 0, text: 'Nowhere' },
    ])
    expect(getLineHints(state)).toEqual([])
  })

  it('never puts the hint into the document or the undo history', () => {
    const state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    expect(state.doc.toString()).toBe(DOC)
    expect(undoDepth(state)).toBe(0)
  })

  it('follows its line when lines are added above it', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    state = insertAt(state, 0, 'import random\n\n')
    expect(getLineHints(state)).toEqual([{ line: 4, text: 'Change the colour' }])
  })

  it('stays on its line while the student edits that line', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    const line = state.doc.line(2)
    state = deleteRange(state, line.from, line.from + 1)
    state = insertAt(state, line.from, 'C')
    state = insertAt(state, state.doc.line(2).to, '  # mine')
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'Change the colour' }])
  })

  it('moves with the line content when Enter is pressed at its start', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    state = insertAt(state, state.doc.line(2).from, '\n')
    expect(getLineHints(state)).toEqual([{ line: 3, text: 'Change the colour' }])
  })

  it('stays put when Enter is pressed at the end of the hinted line', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    state = insertAt(state, state.doc.line(2).to, '\n')
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'Change the colour' }])
  })

  it('stays on an empty hinted line while the student types on it', () => {
    let state = stateWithHints('a\n\nb', [{ line: 2, text: 'Write here' }])
    state = insertAt(state, state.doc.line(2).from, 'print("hi")')
    state = insertAt(state, state.doc.line(2).to, '\n')
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'Write here' }])
  })

  it('disappears when the student deletes the whole line', () => {
    let state = stateWithHints(DOC, [
      { line: 2, text: 'Change the colour' },
      { line: 3, text: 'Print it' },
    ])
    const line = state.doc.line(2)
    state = deleteRange(state, line.from, line.to + 1)
    expect(state.doc.toString()).toBe('x = 1\nprint(colour)')
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'Print it' }])
  })

  it('disappears when the last line is deleted with the line break before it', () => {
    let state = stateWithHints(DOC, [{ line: 3, text: 'Print it' }])
    const line = state.doc.line(3)
    state = deleteRange(state, line.from - 1, line.to)
    expect(getLineHints(state)).toEqual([])
  })

  it('disappears when an empty hinted line is backspaced away', () => {
    let state = stateWithHints('a\n\nb', [{ line: 2, text: 'Write here' }])
    const line = state.doc.line(2)
    state = deleteRange(state, line.from - 1, line.from)
    expect(getLineHints(state)).toEqual([])
  })

  it('stays when the line text is cleared but the line itself is kept', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    const line = state.doc.line(2)
    state = deleteRange(state, line.from, line.to)
    expect(getLineHints(state)).toEqual([{ line: 2, text: 'Change the colour' }])
  })

  it('comes back with the line on undo, and goes again on redo', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    const line = state.doc.line(2)
    state = deleteRange(state, line.from, line.to + 1)
    let undone = state
    undo({ state, dispatch: (tr) => (undone = tr.state) })
    expect(undone.doc.toString()).toBe(DOC)
    expect(getLineHints(undone)).toEqual([{ line: 2, text: 'Change the colour' }])
    let redone = undone
    redo({ state: undone, dispatch: (tr) => (redone = tr.state) })
    expect(getLineHints(redone)).toEqual([])
  })

  it('comes back on undo after several quick Backspaces joined in one history step', () => {
    const doc = 'a\n\n\nb'
    let state = stateWithHints(doc, [{ line: 3, text: 'Write here' }])
    state = deleteRange(state, state.doc.line(3).from - 1, state.doc.line(3).from)
    state = deleteRange(state, state.doc.line(2).from - 1, state.doc.line(2).from)
    expect(undoDepth(state)).toBe(1)
    let undone = state
    undo({ state, dispatch: (tr) => (undone = tr.state) })
    expect(undone.doc.toString()).toBe(doc)
    expect(getLineHints(undone)).toEqual([{ line: 3, text: 'Write here' }])
  })

  it('is cleared by setLineHints with [] or null', () => {
    let state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    state = state.update({ effects: setLineHints.of([]) }).state
    expect(getLineHints(state)).toEqual([])
    state = stateWithHints(DOC, [{ line: 2, text: 'Change the colour' }])
    state = state.update({ effects: setLineHints.of(null) }).state
    expect(getLineHints(state)).toEqual([])
  })

  it('replaces the hints when the content is swapped out in the same transaction', () => {
    const { code, hints } = parseLineHints('#> Say hello\nprint("hi")', 'python')
    let state = stateWithHints(DOC, [{ line: 2, text: 'Old hint' }])
    state = state.update({
      changes: { from: 0, to: state.doc.length, insert: code },
      effects: setLineHints.of(chooseLineHints(code, [hints])),
    }).state
    expect(getLineHints(state)).toEqual([{ line: 1, text: 'Say hello' }])
  })

  it('re-anchors onto saved code whose lines have moved', () => {
    const { hints } = parseLineHints('x = 1\n#> Change the colour\ncolour = "red"', 'python')
    const saved = 'import random\nx = 1\nprint("hi")\ncolour = "red"'
    const state = stateWithHints(saved, chooseLineHints(saved, [hints]))
    expect(getLineHints(state)).toEqual([{ line: 4, text: 'Change the colour' }])
  })
})

describe('line hint rows', () => {
  function notes(state) {
    const found = []
    for (const source of state.facet(EditorView.decorations)) {
      // Only state-computed sets (no view needed); skip view-plugin functions.
      if (!source || typeof source === 'function' || typeof source.iter !== 'function') continue
      const cursor = source.iter()
      while (cursor.value) {
        if (!cursor.value.spec?.widget) {
          cursor.next()
          continue
        }
        found.push({
          from: cursor.from,
          block: cursor.value.spec.block,
          side: cursor.value.spec.side,
          widget: cursor.value.spec.widget,
          dom: cursor.value.spec.widget.toDOM(),
        })
        cursor.next()
      }
    }
    return found
  }

  it('shows the hint as a block row after its own line, nothing inline', () => {
    const state = stateWithHints(DOC, [
      { line: 2, text: 'First' },
      { line: 2, text: 'Second' },
    ])
    const [note, ...rest] = notes(state)
    expect(rest).toEqual([])
    expect(note.from).toBe(state.doc.line(2).to)
    expect(note.block).toBe(true)
    expect(note.side).toBeGreaterThan(0)
    expect(note.dom.className).toBe('cm-noteRow cm-lineHintRow')
    expect(note.dom.textContent).toBe('💡First · Second')
    expect(state.doc.toString()).toBe(DOC)
    expect(note.dom.getAttribute('role')).toBe('note')
    expect(note.dom.getAttribute('aria-label')).toBe('Hint: First · Second')
  })

  it('shows a row for a hint on line 1', () => {
    const state = stateWithHints(DOC, [{ line: 1, text: 'Start here' }])
    const found = notes(state)
    expect(found).toHaveLength(1)
    expect(found[0].from).toBe(state.doc.line(1).to)
    expect(found[0].dom.textContent).toBe('💡Start here')
  })

  it('shows one row per hinted line, each after its own line', () => {
    const state = stateWithHints(DOC, [
      { line: 3, text: 'Print it' },
      { line: 1, text: 'Start here' },
    ])
    const found = notes(state)
    expect(found.map((n) => n.from)).toEqual([state.doc.line(1).to, state.doc.line(3).to])
    expect(found.map((n) => n.dom.textContent)).toEqual(['💡Start here', '💡Print it'])
  })

  it('drops the row when its line is deleted', () => {
    let state = stateWithHints(DOC, [
      { line: 2, text: 'Change the colour' },
      { line: 3, text: 'Print it' },
    ])
    const line = state.doc.line(2)
    state = deleteRange(state, line.from, line.to + 1)
    const found = notes(state)
    expect(found).toHaveLength(1)
    expect(found[0].from).toBe(state.doc.line(2).to)
    expect(found[0].dom.textContent).toBe('💡Print it')
  })
})
