// Fun moment (sketch OK'd 26 Nov 2026, "Tutor highlights + a new Pin"): the tutor's words
// appear right where the child needs to type, stay while they type there, and go only when the
// child presses "Got it ✓".
import { describe, expect, it, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import { CodeEditor } from '../CodeEditor'
import { mapThroughText, packBubbles } from '../teacherHighlightsEditor'
import { noteMarginLeft } from '../noteRows'

const code = 'def cheer(player):\n    print("Well done " + player + "!")\n\n    return 10\n'
const pinAt = code.indexOf('\n\n') + 1 // the blank line 3

async function renderEditor(props) {
  const { render } = await import('@testing-library/react')
  const utils = render(<CodeEditor value={code} {...props} />)
  const view = EditorView.findFromDOM(utils.container.querySelector('.cm-editor'))
  return { ...utils, view }
}

const noteRows = (container) => [...container.querySelectorAll('.cm-teacherNote')]

// Layout C2 (Ryan 2 Dec 16:33): each note is a small bubble floating over the line above its
// spot, in a layer beside the code: no layout space, so the code never moves.
describe('Fun moment: the note floats over the code and the code never moves', () => {
  it('draws each note as a bubble outside the code lines, one per item, in its own layer', async () => {
    const at = code.indexOf('player +')
    const { container, view } = await renderEditor({
      teacherHighlights: [
        { id: 'h1', from: at, to: at + 6, emoji: '❓', note: 'Check this name' },
        { id: 'p1', kind: 'pin', from: pinAt, to: pinAt, emoji: '📌', note: 'Write this here' },
      ],
    })
    const bubbles = noteRows(container)
    expect(bubbles).toHaveLength(2)
    for (const bubble of bubbles) {
      expect(view.contentDOM.contains(bubble)).toBe(false)
      expect(bubble.closest('.cm-teacherBubbles')).toBeTruthy()
    }
    // No block rows between the code lines: one DOM line per document line.
    expect(view.contentDOM.querySelectorAll('.cm-line')).toHaveLength(view.state.doc.lines)
    expect(view.contentDOM.querySelector('.cm-noteRow')).toBeNull()
  })

  it('numbers 3 or more notes on one line, on the bubble and on the highlight', async () => {
    const line = code.indexOf('print')
    const items = [0, 7, 22].map((off, i) => ({
      id: `h${i}`,
      from: line + off,
      to: line + off + 3,
      emoji: '❓',
      note: null,
    }))
    const { container } = await renderEditor({ teacherHighlights: items })
    const nums = (sel) => [...container.querySelectorAll(sel)].map((n) => n.textContent)
    expect(nums('.cm-teacherNote .cm-teacherBubbleNum')).toEqual(['1', '2', '3'])
    expect(nums('.cm-teacherHighlightNum')).toEqual(['1', '2', '3'])
  })

  it('keeps a focused Got it focused while the code changes, and ignores a right-click', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const onHighlightDismiss = vi.fn()
    const pin = { id: 'p1', kind: 'pin', from: pinAt, to: pinAt, note: 'Write this here' }
    const { container, view } = await renderEditor({ teacherHighlights: [pin], onHighlightDismiss })
    const button = noteRows(container)[0].querySelector('button')
    button.focus()
    view.dispatch({ changes: { from: 0, insert: '# hi\n' } })
    expect(document.activeElement).toBe(button)
    fireEvent.mouseDown(button, { button: 2 })
    expect(onHighlightDismiss).not.toHaveBeenCalled()
  })

  it('shrinks 7 or more notes on one line to the mark and button', async () => {
    const line = code.indexOf('print')
    const items = [...Array(7)].map((_, i) => ({
      id: `h${i}`,
      from: line + i * 4,
      to: line + i * 4 + 2,
      emoji: '❓',
      note: 'Look here',
    }))
    const { container } = await renderEditor({ teacherHighlights: items })
    const bubbles = noteRows(container)
    expect(bubbles.every((b) => b.classList.contains('cm-teacherBubbleCompact'))).toBe(true)
  })
})

describe('packBubbles (one row of bubbles over a line)', () => {
  const opts = { minLeft: 40, maxRight: 600, gap: 6 }
  it('puts each bubble over its own spot when they do not touch', () => {
    expect(
      packBubbles(
        [
          { x: 100, width: 80 },
          { x: 300, width: 80 },
        ],
        opts
      )
    ).toEqual([
      { left: 80, row: 0, arrow: 20 },
      { left: 280, row: 0, arrow: 20 },
    ])
  })
  it('packs close ones left to right with no overlap', () => {
    const packed = packBubbles(
      [
        { x: 120, width: 80 },
        { x: 100, width: 80 },
      ],
      opts
    )
    expect(packed[1].left).toBe(80)
    expect(packed[0].left).toBe(80 + 80 + 6)
    expect(packed[0].arrow).toBe(12) // its spot is left of the bubble: the arrow stays on it
  })
  it('slides the whole row left near the right edge', () => {
    const packed = packBubbles(
      [
        { x: 560, width: 80 },
        { x: 580, width: 80 },
      ],
      opts
    )
    expect(packed[1].left + 80).toBe(600)
    expect(packed[1].left - (packed[0].left + 80)).toBe(6)
  })
  it('wraps to a second row when one row cannot hold them', () => {
    const many = [...Array(8)].map((_, i) => ({ x: 60 + i * 10, width: 100 }))
    const packed = packBubbles(many, opts)
    expect(packed.filter((p) => p.row === 0).length).toBeLessThan(8)
    expect(packed.some((p) => p.row === 1)).toBe(true)
    for (const p of packed) expect(p.left + 100).toBeLessThanOrEqual(600)
  })
})

describe('Fun moment: the tutor pins words right where the child types', () => {
  it('shows the pin note under its line, keeps it while the child types there, and Got it dismisses it', async () => {
    const onHighlightDismiss = vi.fn()
    const pin = {
      id: 'p1',
      kind: 'pin',
      from: pinAt,
      to: pinAt,
      emoji: '📌',
      note: 'Write this here',
    }
    const { container, view } = await renderEditor({ teacherHighlights: [pin], onHighlightDismiss })

    // The words are on screen (not a hover tooltip), in a bubble by the pinned line.
    const [row] = noteRows(container)
    expect(row).toBeTruthy()
    expect(row.textContent).toContain('Write this here')
    expect(row.closest('.cm-line')).toBeNull()
    expect(container.querySelector('.cm-teacherPin')).toBeTruthy()

    // The child types at the pin: the pin stays, after what they typed, and nothing is dismissed.
    view.dispatch({
      changes: { from: pinAt, insert: '    print("Hooray")' },
      selection: { anchor: pinAt + 19 },
      userEvent: 'input.type',
    })
    expect(onHighlightDismiss).not.toHaveBeenCalled()
    expect(noteRows(container)[0].textContent).toContain('Write this here')
    const pinPos = view.posAtDOM(container.querySelector('.cm-teacherPin'))
    expect(pinPos).toBe(pinAt + 19)

    // Clicking the words does nothing; "Got it ✓" dismisses it.
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.mouseDown(noteRows(container)[0].querySelector('.cm-teacherNoteText'))
    expect(onHighlightDismiss).not.toHaveBeenCalled()
    const gotIt = noteRows(container)[0].querySelector('button')
    expect(gotIt.textContent).toBe('Got it ✓')
    fireEvent.mouseDown(gotIt)
    expect(onHighlightDismiss).toHaveBeenCalledWith('p1')
  })

  it('gives every highlight, even one with no note, the same Got it button and no ✕', async () => {
    const at = code.indexOf('player +')
    const { container } = await renderEditor({
      teacherHighlights: [
        { id: 'h1', from: at, to: at + 6, emoji: '❓', note: 'Check this name' },
        { id: 'h2', from: 0, to: 3, emoji: '⭐', note: null },
      ],
    })
    const rows = noteRows(container)
    expect(rows).toHaveLength(2)
    expect(rows.map((r) => r.querySelector('button').textContent)).toEqual(['Got it ✓', 'Got it ✓'])
    expect(container.textContent).toContain('Check this name')
    expect(container.textContent).not.toContain('✕')
  })

  it('shows the tutor the same pin and words live in their read-only mirror, with Remove', async () => {
    const onHighlightDismiss = vi.fn()
    const pin = { id: 'p1', kind: 'pin', from: pinAt, to: pinAt, note: 'Write this here' }
    const { container } = await renderEditor({
      readOnly: true,
      teacherHighlights: [pin],
      onHighlightDismiss,
    })
    const [row] = noteRows(container)
    expect(row.textContent).toContain('Write this here')
    expect(container.querySelector('.cm-teacherPin')).toBeTruthy()
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.mouseDown(row.querySelector('button'))
    expect(row.querySelector('button').textContent).toBe('Remove')
    expect(onHighlightDismiss).toHaveBeenCalledWith('p1')
  })

  it('dismisses once from the keyboard and once from a mouse click (mousedown then click)', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const onHighlightDismiss = vi.fn()
    const pin = { id: 'p1', kind: 'pin', from: pinAt, to: pinAt, note: 'Write this here' }
    const { container } = await renderEditor({ teacherHighlights: [pin], onHighlightDismiss })
    const button = noteRows(container)[0].querySelector('button')
    // Enter or Space on a focused button fires a click with detail 0 and no mousedown.
    expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true)
    fireEvent.click(button, { detail: 0 })
    expect(onHighlightDismiss).toHaveBeenCalledTimes(1)
    fireEvent.mouseDown(button)
    fireEvent.click(button, { detail: 1 })
    expect(onHighlightDismiss).toHaveBeenCalledTimes(2)
  })

  it('keeps the editor focused and typing working after a press on the words, the row or Got it', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const pin = { id: 'p1', kind: 'pin', from: pinAt, to: pinAt, note: 'Write this here' }
    const { container, view } = await renderEditor({ teacherHighlights: [pin] })
    const row = noteRows(container)[0]
    for (const target of [row.querySelector('.cm-teacherNoteText'), row]) {
      view.contentDOM.blur()
      // A press there must not take focus or the caret away from the code.
      expect(fireEvent.mouseDown(target)).toBe(false)
      expect(view.hasFocus).toBe(true)
    }
    view.contentDOM.blur()
    fireEvent.mouseDown(row.querySelector('button'))
    expect(view.hasFocus).toBe(true)
    // From the keyboard: focus is on the button, and goes back to the code.
    row.querySelector('button').focus()
    fireEvent.click(row.querySelector('button'), { detail: 0 })
    expect(view.hasFocus).toBe(true)
  })
})

// Fun moment (sketch OK'd 2 Dec 2026, "What the child sees"): a ready message arrives with a
// shape that shows what to do, picked from its emoji (no new stored field).
describe('Fun moment: a ready message shows the child what to do on their line', () => {
  const lineTwo = code.indexOf('print')
  const shapeOf = async (emoji, note, extra = {}) => {
    const item = { id: 'q1', kind: 'pin', from: lineTwo, to: lineTwo, emoji, note, ...extra }
    const { container } = await renderEditor({ teacherHighlights: [item] })
    return container
  }

  it('indent: a "move in →" tag on the shaded line, with no arrow over the next one', async () => {
    const container = await shapeOf('➡️', 'Just indent this line')
    const tag = container.querySelector('.cm-teacherTag')
    expect(tag.textContent).toBe('move in →')
    expect(tag.closest('.cm-line').textContent).toContain('print("Well done "')
    expect(tag.closest('.cm-line').classList).toContain('cm-teacherHighlightBand')
    expect(container.querySelector('.cm-teacherPin')).toBeNull()
    expect(noteRows(container)[0].textContent).toContain('Just indent this line')
  })

  it.each([
    ['⬅️', '← move back'],
    ['⬆️', '↑ move up'],
    ['⬇️', '↓ move down'],
  ])('%s: tag "%s"', async (emoji, words) => {
    const container = await shapeOf(emoji, 'Move it')
    expect(container.querySelector('.cm-teacherTag').textContent).toBe(words)
  })

  it('after this line: a dashed line under it, no tag', async () => {
    const container = await shapeOf('⤵️', 'Put it after this line')
    const line = container.querySelector('.cm-teacherAfterLine')
    expect(line.textContent).toContain('print("Well done "')
    expect(container.querySelector('.cm-teacherTag')).toBeNull()
  })

  it('a plain pin or highlight has no tag (old notes look as before)', async () => {
    const container = await shapeOf('📌', 'Write this here')
    expect(container.querySelector('.cm-teacherTag')).toBeNull()
    expect(container.querySelector('.cm-teacherAfterLine')).toBeNull()
  })
})

describe("the tutor's pin spot before Drop pin", () => {
  it('shows a pending pin as a marker only: no note row, no button', async () => {
    const pending = { id: 'pending-pin', kind: 'pin', pending: true, from: pinAt, to: pinAt }
    const { container } = await renderEditor({ readOnly: true, teacherHighlights: [pending] })
    expect(container.querySelector('.cm-teacherPin.cm-teacherPinPending')).toBeTruthy()
    expect(noteRows(container)).toHaveLength(0)
  })
})

describe('noteMarginLeft (the note stays inside the visible editor)', () => {
  it('puts the pill under the arrow, but never past the left edge or the visible right edge', () => {
    expect(noteMarginLeft(100, 120, 600)).toBe(76)
    expect(noteMarginLeft(10, 120, 600)).toBe(0)
    expect(noteMarginLeft(560, 120, 600)).toBe(472)
    expect(noteMarginLeft(300, 700, 600)).toBe(0)
  })
})

describe('mapThroughText (a pending spot or range follows the mirrored code)', () => {
  it('moves like the editor: text typed at a pin goes before it; a deleted range is gone', () => {
    const pin = { kind: 'pin', from: 3, to: 3, text: 'abcdef' }
    const moved = (item, text) => ({ ...item, text })
    expect(mapThroughText(pin, 'XXabcdef')).toEqual(moved({ ...pin, from: 5, to: 5 }, 'XXabcdef'))
    expect(mapThroughText(pin, 'abcZdef')).toEqual(moved({ ...pin, from: 4, to: 4 }, 'abcZdef'))
    expect(mapThroughText(pin, 'abcdefZ')).toEqual(moved(pin, 'abcdefZ'))
    expect(mapThroughText(pin, 'abcdef')).toBe(pin)
    const range = { from: 1, to: 4, text: 'abcdef' }
    expect(mapThroughText(range, '#abcdef')).toEqual({ from: 2, to: 5, text: '#abcdef' })
    expect(mapThroughText(range, 'af')).toBeNull()
  })
})

// A child reloads: the tutor's marks can arrive while the editor still shows the short starter,
// before their saved code has loaded. The marks must end up on their own lines.
describe('marks that arrive before the child’s code has loaded', () => {
  const starter = '# start here\n'
  const saved = `${starter}def go():\nprint(1)\nprint(2)\nprint(3)\nprint(4)\n`
  const lineAt = (n) =>
    saved
      .split('\n')
      .slice(0, n - 1)
      .join('\n').length + 1
  const marks = [3, 4].map((n) => ({
    id: `i${n}`,
    kind: 'pin',
    from: lineAt(n),
    to: lineAt(n),
    emoji: '➡️',
    note: 'Indent these',
  }))
  const bandedLines = (container) =>
    [...container.querySelectorAll('.cm-teacherHighlightBand')].map((line) => line.textContent)

  it('go to their own lines once the code is there', async () => {
    const { container, rerender } = await renderEditor({ value: starter, teacherHighlights: marks })
    rerender(<CodeEditor value={saved} teacherHighlights={marks} />)
    expect(bandedLines(container).map((text) => text.slice(0, 8))).toEqual(['print(1)', 'print(2)'])
  })

  it('still go there if they were hidden and shown again first', async () => {
    const { container, rerender } = await renderEditor({ value: starter, teacherHighlights: marks })
    rerender(<CodeEditor value={starter} teacherHighlights={[]} />)
    rerender(<CodeEditor value={starter} teacherHighlights={marks} />)
    rerender(<CodeEditor value={saved} teacherHighlights={marks} />)
    expect(bandedLines(container).map((text) => text.slice(0, 8))).toEqual(['print(1)', 'print(2)'])
  })

  it('go there when the code loaded while they were hidden', async () => {
    const { container, rerender } = await renderEditor({ value: starter, teacherHighlights: marks })
    rerender(<CodeEditor value={starter} teacherHighlights={[]} />)
    rerender(<CodeEditor value={saved} teacherHighlights={[]} />)
    rerender(<CodeEditor value={saved} teacherHighlights={marks} />)
    expect(bandedLines(container).map((text) => text.slice(0, 8))).toEqual(['print(1)', 'print(2)'])
  })

  it('keep to their line when the child types above them while they are hidden', async () => {
    const { container, view, rerender } = await renderEditor({
      value: starter,
      teacherHighlights: marks,
    })
    rerender(<CodeEditor value={starter} teacherHighlights={[]} />)
    rerender(<CodeEditor value={saved} teacherHighlights={[]} />)
    view.dispatch({ changes: { from: 0, insert: '# new line\n' }, userEvent: 'input.type' })
    rerender(<CodeEditor value={view.state.doc.toString()} teacherHighlights={marks} />)
    expect(bandedLines(container).map((text) => text.slice(0, 8))).toEqual(['print(1)', 'print(2)'])
  })

  it('do not jump later when the code was simply shorter than the mark', async () => {
    const { container, rerender } = await renderEditor({ value: starter, teacherHighlights: marks })
    rerender(<CodeEditor value={`${starter}x = 1\n`} teacherHighlights={marks} />)
    rerender(<CodeEditor value={saved} teacherHighlights={marks} />)
    expect(bandedLines(container)).not.toContain('print(2)')
  })

  it('still clear when the child then indents the line', async () => {
    const { container, view, rerender } = await renderEditor({
      value: starter,
      teacherHighlights: marks,
    })
    rerender(<CodeEditor value={saved} teacherHighlights={marks} />)
    view.dispatch({ changes: { from: lineAt(3), insert: '    ' }, userEvent: 'input.indent' })
    expect(bandedLines(container)).toHaveLength(1)
  })
})
