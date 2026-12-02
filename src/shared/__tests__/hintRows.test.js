// @vitest-environment jsdom
// Hint rows (feature/hint-rows, sketch OK'd by Ryan 30 Nov): the Fun moment is "the caret is
// where the letters go". A line hint is a row under its line (amber, a bulb, the full text),
// shaped like the tutor's note; nothing of it sits inline on the code line, so the caret is never
// drawn against it. Real layout (arrow position, gutter numbers level, wrapping) is checked in a
// browser; jsdom has no layout.
import { afterEach, describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { defaultKeymap, deleteCharBackward, history, undo } from '@codemirror/commands'
import { getLineHints, lineHintsExtension, setLineHints } from '../codemirror.js'
import { setTeacherHighlights, teacherHighlightsField } from '../teacherHighlightsEditor.js'

const DOC = 'colour = "orange"\nif colour == "orange":\n    circ\n\nprint("done")'
const views = []

function makeView(hints, doc = DOC) {
  const view = new EditorView({
    state: EditorState.create({
      doc,
      extensions: [
        history(),
        lineHintsExtension(),
        teacherHighlightsField,
        keymap.of(defaultKeymap),
      ],
    }),
    parent: document.body,
  })
  view.dispatch({ effects: setLineHints.of(hints) })
  views.push(view)
  return view
}

afterEach(() => {
  while (views.length) views.pop().destroy()
})

// The content's rows in order: code lines and the block rows between them.
const rows = (view) => [...view.contentDOM.children]
const codeLine = (view, n) => view.contentDOM.querySelectorAll('.cm-line')[n - 1]

describe('hint rows', () => {
  it('puts nothing inline on a hinted line: the hint is a row right after it', () => {
    const view = makeView([
      { line: 3, text: 'Draw a big sun here' },
      { line: 4, text: 'Use your colour here' },
    ])
    for (const n of [3, 4]) {
      expect(codeLine(view, n).textContent).toBe(view.state.doc.line(n).text)
      expect(codeLine(view, n).querySelector('[role="note"]')).toBeNull()
    }
    const after3 = codeLine(view, 3).nextElementSibling
    expect(after3.classList.contains('cm-lineHintRow')).toBe(true)
    expect(after3.getAttribute('role')).toBe('note')
    expect(after3.textContent).toContain('Draw a big sun here')
    expect(after3.querySelector('button')).toBeNull()
    expect(codeLine(view, 4).nextElementSibling.textContent).toContain('Use your colour here')
    expect(rows(view).filter((r) => r.classList.contains('cm-lineHintRow'))).toHaveLength(2)
  })

  it('keeps the hint row on a line with a tutor note, whose bubble floats outside the rows', () => {
    const view = makeView([{ line: 3, text: 'Draw a big sun here' }])
    const at = view.state.doc.line(3).to
    view.dispatch({
      effects: setTeacherHighlights.of([
        { id: 'p1', kind: 'pin', from: at, to: at, note: 'Look at this line' },
      ]),
    })
    const hint = codeLine(view, 3).nextElementSibling
    expect(hint.classList.contains('cm-lineHintRow')).toBe(true)
    expect(hint.nextElementSibling?.classList.contains('cm-teacherNote')).toBeFalsy()
    expect(view.scrollDOM.querySelector('.cm-teacherBubbles .cm-teacherNote')).toBeTruthy()
  })

  it('a tap on the hint puts the caret on its line', () => {
    const view = makeView([{ line: 3, text: 'Draw a big sun here' }])
    const hint = codeLine(view, 3).nextElementSibling
    hint.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }))
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(3)
  })

  it('Backspace on an empty hinted line, then Undo, brings the line and its hint back', () => {
    const view = makeView([{ line: 4, text: 'Use your colour here' }])
    view.dispatch({ selection: { anchor: view.state.doc.line(4).from } })
    deleteCharBackward(view)
    expect(getLineHints(view.state)).toEqual([])
    undo(view)
    expect(view.state.doc.toString()).toBe(DOC)
    expect(getLineHints(view.state)).toEqual([{ line: 4, text: 'Use your colour here' }])
    expect(codeLine(view, 4).nextElementSibling.textContent).toContain('Use your colour here')
  })

  it('Undo of two joined line deletions puts the hint back on its own line', () => {
    const view = makeView([{ line: 3, text: 'Say it' }], 'a\n\nb\nc')
    // Ctrl+Shift+K twice (deleteLine needs layout jsdom lacks): the blank line, then the hinted one.
    const deleteLine = (from, to) =>
      view.dispatch({ changes: { from, to }, userEvent: 'delete.line' })
    deleteLine(2, 3)
    deleteLine(2, 4)
    undo(view)
    expect(view.state.doc.toString()).toBe('a\n\nb\nc')
    expect(getLineHints(view.state)).toEqual([{ line: 3, text: 'Say it' }])
  })

  it('Undo does not bring back hints cleared or replaced since the line went', () => {
    const view = makeView([{ line: 4, text: 'Use your colour here' }])
    view.dispatch({ selection: { anchor: view.state.doc.line(4).from } })
    deleteCharBackward(view)
    view.dispatch({ effects: setLineHints.of(null) }) // the check passed
    undo(view)
    expect(getLineHints(view.state)).toEqual([])

    const synced = makeView([{ line: 4, text: 'Use your colour here' }])
    synced.dispatch({ selection: { anchor: synced.state.doc.line(4).from } })
    deleteCharBackward(synced)
    synced.dispatch({ effects: setLineHints.of([{ line: 4, text: 'Use your colour here' }]) })
    undo(synced)
    expect(getLineHints(synced.state).map((hint) => hint.text)).toEqual(['Use your colour here'])
  })
})
