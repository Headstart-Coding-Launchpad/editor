import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ChangeSet, EditorState, Text } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  CodeEditor,
  isAutocompletePick,
  isCorrectionKey,
  isUserEditUpdate,
  typedCharsInUpdate,
} from '../CodeEditor'
import {
  mapThroughText,
  minimalReplace,
  replaceChanges,
  setTeacherHighlights,
  teacherHighlightsField,
} from '../teacherHighlightsEditor'
import { errorLineField, setErrorLine } from '../errorLine.js'

// Per docs/TESTING.md, CodeMirror editor internals (EditorView/DOM) are not
// unit-tested — instead we exercise the errorLineField StateField directly
// against an EditorState, the same way createBaseExtensions is tested as a
// config factory rather than a rendered editor.

function decorationRanges(state) {
  const ranges = []
  state.field(errorLineField).between(0, state.doc.length, (from, to, deco) => {
    ranges.push({ from, to, class: deco.spec.class })
  })
  return ranges
}

describe('errorLineField', () => {
  it('starts with no decorations', () => {
    const state = EditorState.create({ doc: 'a\nb\nc', extensions: [errorLineField] })
    expect(decorationRanges(state)).toEqual([])
  })

  it('highlights the requested line when setErrorLine is dispatched', () => {
    let state = EditorState.create({ doc: 'line1\nline2\nline3', extensions: [errorLineField] })
    state = state.update({ effects: setErrorLine.of(2) }).state

    const ranges = decorationRanges(state)
    expect(ranges).toHaveLength(1)
    expect(ranges[0].class).toBe('cm-errorLine')
    expect(ranges[0].from).toBe(state.doc.line(2).from)
  })

  it('clears the highlight when setErrorLine is dispatched with null', () => {
    let state = EditorState.create({ doc: 'line1\nline2', extensions: [errorLineField] })
    state = state.update({ effects: setErrorLine.of(1) }).state
    expect(decorationRanges(state)).toHaveLength(1)

    state = state.update({ effects: setErrorLine.of(null) }).state
    expect(decorationRanges(state)).toEqual([])
  })

  it('clears the highlight as soon as the document changes (first keystroke)', () => {
    let state = EditorState.create({ doc: 'line1\nline2', extensions: [errorLineField] })
    state = state.update({ effects: setErrorLine.of(1) }).state
    expect(decorationRanges(state)).toHaveLength(1)

    state = state.update({ changes: { from: 0, insert: 'x' } }).state
    expect(decorationRanges(state)).toEqual([])
  })

  it('leaves the highlight untouched across an unrelated selection-only transaction', () => {
    let state = EditorState.create({ doc: 'line1\nline2', extensions: [errorLineField] })
    state = state.update({ effects: setErrorLine.of(2) }).state
    state = state.update({ selection: { anchor: 0 } }).state
    expect(decorationRanges(state)).toHaveLength(1)
  })

  it('clamps an out-of-range line number to the last valid line', () => {
    let state = EditorState.create({ doc: 'only one line', extensions: [errorLineField] })
    state = state.update({ effects: setErrorLine.of(50) }).state

    const ranges = decorationRanges(state)
    expect(ranges).toHaveLength(1)
    expect(ranges[0].from).toBe(0)
  })
})

describe('teacherHighlightsField', () => {
  const doc = 'name = input()\nprint("Hello")\n'
  const highlight = { id: 'h1', emoji: '👀', note: 'Look here', from: 7, to: 12 }

  function decorations(state) {
    const out = []
    state
      .field(teacherHighlightsField)
      .decorations.between(0, state.doc.length, (from, to, deco) => {
        const { widget, class: cls } = deco.spec
        if (widget) out.push({ at: from, pin: true })
        else out.push({ from, to, class: cls })
      })
    return out
  }

  // The notes themselves are bubbles beside the code (teacherNoteBubbles.js), not decorations.
  it('boxes a one-line highlight, with nothing added inside the code', () => {
    let state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    state = state.update({ effects: setTeacherHighlights.of([highlight]) }).state
    expect(decorations(state)).toEqual([{ from: 7, to: 12, class: 'cm-teacherHighlight' }])
  })

  it('keeps every highlight and bands every line of a multi-line one', () => {
    let state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    state = state.update({
      effects: setTeacherHighlights.of([highlight, { id: 'h2', from: 0, to: 4 }]),
    }).state
    expect(positions(state)).toEqual([
      ['h1', 7, 12],
      ['h2', 0, 4],
    ])
    state = state.update({ effects: setTeacherHighlights.of([{ id: 'm', from: 2, to: 20 }]) }).state
    expect(decorations(state)).toEqual([
      { from: 0, to: 0, class: 'cm-teacherHighlightBand' },
      { from: 15, to: 15, class: 'cm-teacherHighlightBand' },
    ])
  })

  it('puts a whole-line selection (ending after the newline) on the selected line', () => {
    let state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    state = state.update({
      effects: setTeacherHighlights.of([{ id: 'line', from: 0, to: 15 }]),
    }).state
    expect(decorations(state)).toEqual([{ from: 0, to: 15, class: 'cm-teacherHighlight' }])
  })

  it('drops empty highlight ranges and keeps highlights anchored as the student edits', () => {
    let state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    state = state.update({
      effects: setTeacherHighlights.of([highlight, { id: 'empty', from: 3, to: 3 }]),
    }).state
    state = state.update({ changes: { from: 0, insert: '# hi\n' } }).state
    expect(decorations(state)).toEqual([{ from: 12, to: 17, class: 'cm-teacherHighlight' }])
    expect(positions(state)).toEqual([['h1', 12, 17]])
  })

  it('brings a hidden pin or highlight back where it had moved to, not its stored offset', () => {
    let state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    const pin = { id: 'p', kind: 'pin', from: 15, to: 15, note: 'Write this here' }
    state = state.update({ effects: setTeacherHighlights.of([pin, highlight]) }).state
    state = state.update({ changes: { from: 0, insert: 'ab' }, userEvent: 'input.type' }).state
    // Hidden (tutor editing, broadcast), then shown again with the stored offsets.
    state = state.update({ effects: setTeacherHighlights.of([]) }).state
    state = state.update({ effects: setTeacherHighlights.of([pin, highlight]) }).state
    expect(positions(state)).toEqual([
      ['p', 17, 17],
      ['h1', 9, 14],
    ])
    // Hidden while other code is shown (a previous task), then the same code comes back.
    const moved = state.doc.toString()
    state = state.update({ effects: setTeacherHighlights.of([]) }).state
    state = state.update({ changes: { from: 0, to: state.doc.length, insert: 'other' } }).state
    state = state.update({ changes: { from: 0, to: state.doc.length, insert: moved } }).state
    state = state.update({ effects: setTeacherHighlights.of([pin]) }).state
    expect(positions(state)).toEqual([['p', 17, 17]])
  })

  it('keeps a pin (from === to) through typing at it, with the typed text before it', () => {
    let state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    const pin = { id: 'p', kind: 'pin', from: 15, to: 15, note: 'Write this here' }
    state = state.update({ effects: setTeacherHighlights.of([pin]) }).state
    expect(decorations(state)).toEqual([{ at: 15, pin: true }])
    state = state.update({
      changes: { from: 15, insert: 'x = 1\n' },
      userEvent: 'input.type',
    }).state
    expect(positions(state)).toEqual([['p', 21, 21]])
    state = state.update({ changes: { from: 0, to: 30 }, userEvent: 'delete' }).state
    expect(positions(state)).toEqual([['p', 0, 0]])
  })

  function positions(state) {
    return state.field(teacherHighlightsField).highlights.map((h) => [h.id, h.from, h.to])
  }

  function withHighlight() {
    const state = EditorState.create({ doc, extensions: [teacherHighlightsField] })
    return state.update({ effects: setTeacherHighlights.of([highlight]) }).state
  }

  it('keeps the mapped position when the same highlight is set again with its stored one', () => {
    let state = withHighlight()
    state = state.update({ changes: { from: 0, insert: 'xx' }, userEvent: 'input.type' }).state
    expect(positions(state)).toEqual([['h1', 9, 14]])
    state = state.update({
      effects: setTeacherHighlights.of([{ ...highlight, note: 'Changed' }]),
    }).state
    expect(positions(state)).toEqual([['h1', 9, 14]])
    expect(state.field(teacherHighlightsField).highlights[0].note).toBe('Changed')
  })

  it('adds new highlights at their stored position and removes ones no longer listed', () => {
    let state = withHighlight()
    state = state.update({ effects: setTeacherHighlights.of([{ id: 'h2', from: 0, to: 4 }]) }).state
    expect(positions(state)).toEqual([['h2', 0, 4]])
  })

  it('keeps a highlight when the user types right at either edge of it', () => {
    const start = withHighlight().update({
      changes: { from: 7, insert: 'Z' },
      userEvent: 'input.type',
    }).state
    expect(positions(start)).toEqual([['h1', 8, 13]])
    const end = withHighlight().update({
      changes: { from: 12, insert: 'Z' },
      userEvent: 'input.type',
    }).state
    expect(positions(end)).toEqual([['h1', 7, 12]])
    const bordering = withHighlight().update({
      changes: { from: 6, to: 7 },
      userEvent: 'delete.backward',
    }).state
    expect(positions(bordering)).toEqual([['h1', 6, 11]])
  })

  it('clears a highlight when the user types inside it or deletes part of it', () => {
    const typed = withHighlight().update({
      changes: { from: 9, insert: 'Z' },
      userEvent: 'input.type',
    }).state
    expect(positions(typed)).toEqual([])
    const deleted = withHighlight().update({
      changes: { from: 11, to: 13 },
      userEvent: 'delete.backward',
    }).state
    expect(positions(deleted)).toEqual([])
  })

  it('maps rather than clears a highlight under a change from outside (a live mirror update)', () => {
    const state = withHighlight().update({ changes: { from: 9, insert: 'Z' } }).state
    expect(positions(state)).toEqual([['h1', 7, 13]])
  })
})

describe('replaceChanges', () => {
  it('splits edits in separate places into separate changes', () => {
    const a = ['one', 'two', 'three', 'four', 'five'].join('\n')
    const b = ['one!', 'two', 'three', 'four', 'five?'].join('\n')
    expect(replaceChanges(a, b)).toEqual([
      { from: 3, to: 3, insert: '!' },
      { from: 23, to: 23, insert: '?' },
    ])
    expect(replaceChanges('same', 'same')).toEqual([])
  })

  // Where a pin on the untouched (or only re-indented, or appended-to) code ends up.
  it.each([
    ['a line appended below', 'x = 1\nprint(x)', 'x = 10\nprint(x)\nprint(2)', 8, 9],
    ['the last line deleted', 'x = 1\nprint(x)\nfoo', 'x = 10\nprint(x)', 8, 9],
    ['two adjacent lines edited', 'a = 1\nprint(a)\nz', 'a = 12\nprint(a) # hi\nz', 8, 9],
    [
      'a block indented',
      'if x:\n    pass\na()\nb()\nc()',
      'if x:\n    pass\n    a()\n    b()\n    c()',
      19,
      27,
    ],
  ])('keeps a pin on its code with %s', (_, current, next, from, moved) => {
    const pin = { kind: 'pin', from, to: from, text: current }
    expect(mapThroughText(pin, next).from).toBe(moved)
  })

  it('always turns the current text into exactly the next one', () => {
    let seed = 1
    const random = (n) => (seed = (seed * 48271) % 2147483647) % n
    const parts = ['a', 'b', ' ', '    ', '\n', '\n', 'print(a)\n']
    const text = () =>
      Array.from({ length: random(14) }, () => parts[random(parts.length)]).join('')
    const long = (tag) => Array.from({ length: 600 }, (_, i) => `${tag}${i}`).join('\n')
    const pairs = Array.from({ length: 3000 }, () => [text(), text()])
    // Past the line diff's size limit, where it falls back to one change.
    pairs.push([long('a'), long('b')], [`k\n${long('a')}`, `k\n${long('b')}\nz`])
    for (const [current, next] of pairs) {
      const changes = ChangeSet.of(replaceChanges(current, next), current.length)
      expect(changes.apply(Text.of(current.split('\n'))).toString()).toBe(next)
    }
  })
})

describe('minimalReplace', () => {
  it('changes only the span between the shared prefix and suffix', () => {
    expect(minimalReplace('abcXdef', 'abcYYdef')).toEqual({ from: 3, to: 4, insert: 'YY' })
    expect(minimalReplace('aaa', 'aaaa')).toEqual({ from: 3, to: 3, insert: 'a' })
    expect(minimalReplace('', 'x')).toEqual({ from: 0, to: 0, insert: 'x' })
    expect(minimalReplace('same', 'same')).toEqual({ from: 4, to: 4, insert: '' })
  })
})

describe('CodeEditor teacher highlights', () => {
  const code = 'name = input()\nprint("Hello")\n'
  const stored = () => [{ id: 'h1', emoji: '👀', note: null, from: 7, to: 12 }]

  async function renderEditor(props) {
    const { render } = await import('@testing-library/react')
    const utils = render(<CodeEditor value={code} {...props} />)
    const view = EditorView.findFromDOM(utils.container.querySelector('.cm-editor'))
    const positions = () =>
      view.state.field(teacherHighlightsField).highlights.map((h) => [h.id, h.from, h.to])
    return { ...utils, view, positions }
  }

  it('does not reset mapped positions when handed a new array with the same highlights', async () => {
    const { view, rerender, positions } = await renderEditor({ teacherHighlights: stored() })
    view.dispatch({ changes: { from: 0, insert: '# hi\n' }, userEvent: 'input.type' })
    expect(positions()).toEqual([['h1', 12, 17]])
    rerender(<CodeEditor value={view.state.doc.toString()} teacherHighlights={stored()} />)
    expect(positions()).toEqual([['h1', 12, 17]])
  })

  it('clears an edited highlight, reports it dismissed and does not bring it back', async () => {
    const onHighlightDismiss = vi.fn()
    const { view, rerender, positions } = await renderEditor({
      teacherHighlights: stored(),
      onHighlightDismiss,
    })
    view.dispatch({ changes: { from: 9, insert: 'Z' }, userEvent: 'input.type' })
    expect(positions()).toEqual([])
    expect(onHighlightDismiss).toHaveBeenCalledWith('h1')
    // The session still lists h1 until the dismissal lands; a new highlight arriving meanwhile
    // must not resurrect it.
    rerender(
      <CodeEditor
        value={view.state.doc.toString()}
        teacherHighlights={[...stored(), { id: 'h2', from: 0, to: 4 }]}
        onHighlightDismiss={onHighlightDismiss}
      />
    )
    expect(positions()).toEqual([['h2', 0, 4]])
  })

  it('keeps a highlight, without dismissing it, when the student types next to it', async () => {
    const onHighlightDismiss = vi.fn()
    const { view, positions } = await renderEditor({
      teacherHighlights: stored(),
      onHighlightDismiss,
    })
    view.dispatch({ changes: { from: 12, insert: '!' }, userEvent: 'input.type' })
    expect(positions()).toEqual([['h1', 7, 12]])
    expect(onHighlightDismiss).not.toHaveBeenCalled()
  })

  it('keeps highlights on unchanged code when the value is replaced from outside', async () => {
    const onHighlightDismiss = vi.fn()
    const { view, rerender, positions } = await renderEditor({
      teacherHighlights: stored(),
      onHighlightDismiss,
    })
    rerender(
      <CodeEditor
        value={`# hi\n${code}`}
        teacherHighlights={stored()}
        onHighlightDismiss={onHighlightDismiss}
      />
    )
    expect(view.state.doc.toString()).toBe(`# hi\n${code}`)
    expect(positions()).toEqual([['h1', 12, 17]])
    expect(onHighlightDismiss).not.toHaveBeenCalled()
  })
})

describe('CodeEditor outside value sync keeps the tutor spot', () => {
  const lines = (edits = {}) =>
    Array.from({ length: 12 }, (_, i) => `print("line ${i}")${edits[i] ?? ''}`).join('\n')

  it('keeps a cursor and a pin on an untouched line when the child edited lines above and below it', async () => {
    const { render } = await import('@testing-library/react')
    const code = lines()
    const spot = code.indexOf('line 6') + 2
    const utils = render(
      <CodeEditor
        value={code}
        readOnly
        teacherHighlights={[{ id: 'p', kind: 'pin', from: spot, to: spot }]}
      />
    )
    const view = EditorView.findFromDOM(utils.container.querySelector('.cm-editor'))
    view.dispatch({ selection: { anchor: spot } })
    // Two edits in one snapshot (the child's debounced write): one above, one below.
    const next = lines({ 2: ' # a', 9: ' # b' })
    utils.rerender(
      <CodeEditor
        value={next}
        readOnly
        teacherHighlights={[{ id: 'p', kind: 'pin', from: spot, to: spot }]}
      />
    )
    expect(view.state.doc.toString()).toBe(next)
    const moved = next.indexOf('line 6') + 2
    expect(view.state.selection.main.head).toBe(moved)
    expect(view.state.field(teacherHighlightsField).highlights[0].from).toBe(moved)
  })
})

describe('CodeEditor onPick and onSelectionChange (tutor pin spot)', () => {
  it('reports a click or tap position through onPick, and from/to with a user flag to onSelectionChange', async () => {
    const { render, fireEvent } = await import('@testing-library/react')
    const onPick = vi.fn()
    const onSelectionChange = vi.fn()
    const utils = render(
      <CodeEditor
        value="abc
def"
        readOnly
        onPick={onPick}
        onSelectionChange={onSelectionChange}
      />
    )
    const view = EditorView.findFromDOM(utils.container.querySelector('.cm-editor'))
    view.posAtCoords = () => 5
    fireEvent.click(view.contentDOM, { clientX: 10, clientY: 10, detail: 1 })
    expect(onPick).toHaveBeenCalledWith(5)
    // A selection set from code (a remote or programmatic change) is never a pick.
    view.dispatch({ selection: { anchor: 2 } })
    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onSelectionChange).toHaveBeenLastCalledWith({ from: 2, to: 2 }, { user: false })
    view.dispatch({ selection: { anchor: 1, head: 3 }, userEvent: 'select.pointer' })
    expect(onSelectionChange).toHaveBeenLastCalledWith({ from: 1, to: 3 }, { user: true })
  })
})

describe('CodeEditor indentAtCursor (touch Tab key)', () => {
  it('indents the current line, and every selected line, by one indent unit', async () => {
    const { render, act } = await import('@testing-library/react')
    const ref = React.createRef()
    const doc = ['if x:', 'print(1)', 'print(2)', ''].join('\n')
    const utils = render(<CodeEditor ref={ref} value={doc} language="python" />)
    const view = EditorView.findFromDOM(utils.container.querySelector('.cm-editor'))
    view.dispatch({ selection: { anchor: 8 } })
    act(() => ref.current.indentAtCursor())
    expect(view.state.doc.line(2).text).toBe('    print(1)')
    expect(view.state.doc.line(3).text).toBe('print(2)')
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } })
    act(() => ref.current.indentAtCursor())
    expect(view.state.doc.line(1).text).toBe('    if x:')
    expect(view.state.doc.line(3).text).toBe('    print(2)')
  })
})

describe('isAutocompletePick (✨ Autocomplete Ace)', () => {
  function updateFor(spec) {
    const state = EditorState.create({ doc: 'pri' })
    return { docChanged: true, transactions: [state.update(spec)] }
  }

  it('fires only for an accepted completion', () => {
    const insert = { changes: { from: 0, to: 3, insert: 'print' } }
    expect(isAutocompletePick(updateFor({ ...insert, userEvent: 'input.complete' }))).toBe(true)
    expect(isAutocompletePick(updateFor({ ...insert, userEvent: 'input.type' }))).toBe(false)
    expect(isAutocompletePick(updateFor(insert))).toBe(false)
  })
})

describe('typedCharsInUpdate (session report typing)', () => {
  function updateFor(...specs) {
    let state = EditorState.create({ doc: 'print(1)' })
    const transactions = specs.map((spec) => {
      const tr = state.update(spec)
      state = tr.state
      return tr
    })
    return { docChanged: transactions.some((tr) => tr.docChanged), transactions }
  }

  const typed = (insert, userEvent, from = 0) =>
    typedCharsInUpdate(updateFor({ changes: { from, insert }, userEvent }))

  it('counts characters typed by keystrokes', () => {
    expect(typed('x', 'input.type')).toBe(1)
    // Auto-closed brackets arrive with the keystroke that typed the opener.
    expect(typed('()', 'input.type')).toBe(2)
  })

  it("counts Enter's newline once, not its auto-indent", () => {
    expect(typed('\n    ', 'input', 8)).toBe(1)
  })

  it('never counts pastes, drops, autocomplete, undo or outside value syncs', () => {
    for (const userEvent of [
      'input.paste',
      'input.drop',
      'input.complete',
      'undo',
      'redo',
      'delete.backward',
    ]) {
      expect(typed('abc', userEvent)).toBe(0)
    }
    expect(typedCharsInUpdate(updateFor({ changes: { from: 0, to: 8, insert: 'print(2)' } }))).toBe(
      0
    )
  })

  it('adds up several typed transactions in one update', () => {
    expect(
      typedCharsInUpdate(
        updateFor(
          { changes: { from: 0, insert: 'a' }, userEvent: 'input.type' },
          { changes: { from: 1, insert: 'b' }, userEvent: 'input.type' }
        )
      )
    ).toBe(2)
  })
})

describe('isCorrectionKey', () => {
  it('is a Backspace or Delete press, not a held-down repeat', () => {
    expect(isCorrectionKey({ key: 'Backspace' })).toBe(true)
    expect(isCorrectionKey({ key: 'Delete' })).toBe(true)
    expect(isCorrectionKey({ key: 'Backspace', repeat: true })).toBe(false)
    expect(isCorrectionKey({ key: 'a' })).toBe(false)
  })
})

describe('isUserEditUpdate (onUserEdit)', () => {
  // A view update as CodeMirror hands it to an update listener.
  function updateFor(spec) {
    const state = EditorState.create({ doc: 'print(1)' })
    const tr = state.update(spec)
    return { docChanged: tr.docChanged, transactions: [tr] }
  }

  it('fires for typing, deleting, moving text, undo and redo', () => {
    for (const userEvent of [
      'input.type',
      'input.paste',
      'delete.backward',
      'move.drop',
      'undo',
      'redo',
    ]) {
      expect(isUserEditUpdate(updateFor({ changes: { from: 0, insert: 'x' }, userEvent }))).toBe(
        true
      )
    }
  })

  it('does not fire for the external value sync (task switch, carry, sandbox push)', () => {
    expect(isUserEditUpdate(updateFor({ changes: { from: 0, to: 8, insert: 'print(2)' } }))).toBe(
      false
    )
  })

  it('does not fire for a selection change without an edit', () => {
    expect(isUserEditUpdate(updateFor({ selection: { anchor: 2 }, userEvent: 'select' }))).toBe(
      false
    )
  })
})

describe('CodeEditor onUserEdit', () => {
  it('does not fire when the value is replaced from outside', async () => {
    const { render } = await import('@testing-library/react')
    const onUserEdit = vi.fn()
    const onChange = vi.fn()
    const { rerender } = render(
      <CodeEditor value="print(1)" onChange={onChange} onUserEdit={onUserEdit} />
    )
    rerender(<CodeEditor value="print(2)" onChange={onChange} onUserEdit={onUserEdit} />)
    expect(onChange).toHaveBeenCalledWith('print(2)', { userEdit: false })
    expect(onUserEdit).not.toHaveBeenCalled()
  })
})

// Request 131: onChange says whether the change was the user's own edit (isUserEditUpdate), so a
// value replaced from outside (a tutor's edit, Reset, carried or restored code) can never pass as
// typing.
describe('CodeEditor onChange userEdit', () => {
  it('is false for a value replaced from outside and true for typing', async () => {
    const { render, act } = await import('@testing-library/react')
    const onChange = vi.fn()
    const ref = React.createRef()
    const { rerender } = render(<CodeEditor ref={ref} value="print(1)" onChange={onChange} />)
    rerender(<CodeEditor ref={ref} value="print(2)" onChange={onChange} />)
    expect(onChange).toHaveBeenLastCalledWith('print(2)', { userEdit: false })
    act(() => ref.current.insertAtCursor('#'))
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining('#'), { userEdit: true })
  })
})

describe('CodeEditor line wrapping (HSC Audit: tablet code cut off)', () => {
  it('soft-wraps long lines when wrapLines is set', async () => {
    const { render } = await import('@testing-library/react')
    const { container } = render(<CodeEditor value="print(1)" wrapLines />)
    expect(container.querySelector('.cm-content.cm-lineWrapping')).not.toBeNull()
  })

  it('does not wrap when wrapLines is false', async () => {
    const { render } = await import('@testing-library/react')
    const { container } = render(<CodeEditor value="print(1)" wrapLines={false} />)
    expect(container.querySelector('.cm-lineWrapping')).toBeNull()
  })
})
