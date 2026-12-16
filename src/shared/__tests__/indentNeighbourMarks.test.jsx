// Indent marks on neighbouring lines (sketch 3 Dec 2026): both lines shaded and tagged, one note
// beside them, no under-line arrow, and a line's mark goes by itself once the child indents it.
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { EditorView } from '@codemirror/view'
import { indentMore } from '@codemirror/commands'
import { CodeEditor } from '../CodeEditor'
import { findQuickNote, quickNoteMarks } from '../tutorQuickNotes'

const code = 'for s in snacks:\n    if s in t:\nelse:\nt[s] = 1\n\nprint(t)\n'
const elseAt = code.indexOf('else')
const tallyAt = code.indexOf('t[s]')
const pin = (id, from) => ({
  id,
  kind: 'pin',
  from,
  to: from,
  emoji: '➡️',
  note: 'Just indent this line',
})
const both = [pin('a', elseAt), pin('b', tallyAt)]

function renderEditor(props) {
  const utils = render(<CodeEditor value={code} language="python" {...props} />)
  const view = EditorView.findFromDOM(utils.container.querySelector('.cm-editor'))
  const notes = () => [...utils.container.querySelectorAll('.cm-teacherNote')]
  const bands = () =>
    [...utils.container.querySelectorAll('.cm-teacherHighlightBand')].map((l) => l.textContent)
  return { ...utils, view, notes, bands }
}

describe('quickNoteMarks', () => {
  const indent = findQuickNote('Just indent this line')

  it('marks every line of a drag, skipping blank ones and a trailing line start', () => {
    const marks = quickNoteMarks(code, { from: elseAt + 2, to: code.indexOf('print') }, indent)
    expect(marks.map((m) => m.from)).toEqual([elseAt, tallyAt])
    expect(marks.every((m) => m.kind === 'pin' && m.to === m.from)).toBe(true)
  })

  it('is one mark for a tap, and for any other message', () => {
    expect(quickNoteMarks(code, { from: elseAt, to: elseAt }, indent)).toHaveLength(1)
    const other = findQuickNote('Check your spelling')
    expect(quickNoteMarks(code, { from: elseAt, to: tallyAt + 3 }, other)).toHaveLength(1)
  })
})

describe('indent marks on neighbouring lines', () => {
  it('shades and tags each line, with no caret or under-line arrow', () => {
    const { container, bands } = renderEditor({ teacherHighlights: both })
    expect(bands()).toEqual(['else:move in →', 't[s] = 1move in →'])
    expect(container.querySelector('.cm-teacherPin')).toBeNull()
  })

  it.each([
    [false, 'Got it ✓'],
    [true, 'Remove'],
  ])('has one note for both, whose button clears both (readOnly %s)', (readOnly, label) => {
    const onHighlightDismiss = vi.fn()
    const { notes } = renderEditor({ teacherHighlights: both, readOnly, onHighlightDismiss })
    expect(notes()).toHaveLength(1)
    expect(notes()[0].textContent).toBe(`➡️Indent these 2 lines${label}`)
    fireEvent.mouseDown(notes()[0].querySelector('button'))
    expect(onHighlightDismiss.mock.calls).toEqual([['a'], ['b']])
  })

  it('keeps separate notes for lines that are apart, and one tag for a line marked twice', () => {
    const apart = renderEditor({ teacherHighlights: [pin('a', 0), pin('b', tallyAt)] })
    expect(apart.notes()).toHaveLength(2)
    apart.unmount()
    const twice = renderEditor({ teacherHighlights: [pin('a', elseAt), pin('c', elseAt)] })
    expect(twice.notes()).toHaveLength(1)
    expect(twice.notes()[0].textContent).toContain('Just indent this line')
    expect(twice.container.querySelectorAll('.cm-teacherTag')).toHaveLength(1)
  })

  it('drops a line’s mark once the child indents it, and the note moves on', () => {
    const onHighlightDismiss = vi.fn()
    const { view, notes, bands } = renderEditor({ teacherHighlights: both, onHighlightDismiss })
    view.dispatch({ selection: { anchor: elseAt } })
    indentMore(view)
    expect(onHighlightDismiss.mock.calls).toEqual([['a']])
    expect(bands()).toEqual(['t[s] = 1move in →'])
    expect(notes().map((n) => n.textContent)).toEqual(['➡️Just indent this lineGot it ✓'])
  })

  it('counts spaces typed one at a time, but not one space or a change from outside', () => {
    const onHighlightDismiss = vi.fn()
    const { view } = renderEditor({ teacherHighlights: both, onHighlightDismiss })
    const space = (at) =>
      view.dispatch({ changes: { from: at, insert: ' ' }, userEvent: 'input.type' })
    view.dispatch({ changes: { from: tallyAt, insert: '    ' } })
    for (let i = 0; i < 3; i++) space(elseAt)
    expect(onHighlightDismiss).not.toHaveBeenCalled()
    space(elseAt)
    expect(onHighlightDismiss.mock.calls).toEqual([['a']])
  })
})
