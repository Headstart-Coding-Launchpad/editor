// A note row under a line of code, for the author's line hints (./codemirror.js; tutor notes are
// ./teacherNoteBubbles.js): a block row with an arrow on its top edge pointing at the code, and a
// pill (mark + words) wrapping inside the visible editor. Colours: --note-bg, -line and -ink.
import { EditorView, ViewPlugin } from '@codemirror/view'

/** Left margin (px) putting the pill under the arrow, inside the visible editor width. */
export function noteMarginLeft(arrowX, pillWidth, visibleWidth) {
  return Math.max(0, Math.min(arrowX - 24, visibleWidth - pillWidth - 8))
}

// `div.cm-noteRow.<cls>` (role note) > `span.cm-notePill.<cls>Pill` > the mark, `span.<cls>Text`.
// The arrow points at `from`-`to`, else at the line's code. A press (not on a button) keeps focus.
const el = (tag, className, textContent = '') =>
  Object.assign(document.createElement(tag), { className, textContent })

export function noteRowDOM(view, cls, mark, words, { from, to, onPress } = {}) {
  const [row, pill] = [el('div', `cm-noteRow ${cls}`), el('span', `cm-notePill ${cls}Pill`)]
  row.setAttribute('role', 'note')
  if (from != null) Object.assign(row.dataset, { from, to })
  const icon = el('span', 'cm-noteMark', mark)
  icon.setAttribute('aria-hidden', 'true')
  pill.append(icon, el('span', `${cls}Text`, words || ''))
  row.append(pill)
  row.addEventListener('mousedown', (event) => {
    if (event.target.closest('button')) return
    event.preventDefault()
    onPress?.()
    view.focus()
  })
  return { row, pill }
}

// What a row's arrow points at: its range, else the start of its line's code (stays put as they type).
function target(view, row) {
  if (row.dataset.from != null) return [+row.dataset.from, +row.dataset.to]
  const line = view.state.doc.lineAt(view.posAtDOM(row))
  const start = line.from + /^\s*/.exec(line.text)[0].length
  return [start, start]
}

// Points each row's arrow at its words (a spot; a one-row range's middle; else its start) and wraps
// the pill to the visible editor, counting from the left edge once scrolled past (no sideways rewrap).
function measureRows(view) {
  const { scrollDOM } = view
  view.requestMeasure({
    key: measureRows,
    read: () =>
      [...view.contentDOM.querySelectorAll('.cm-noteRow')].map((row) => {
        const box = row.getBoundingClientRect()
        const max = view.state.doc.length
        const [from, to] = target(view, row)
        const start = view.coordsAtPos(Math.min(from, max), 1)
        const end = view.coordsAtPos(Math.min(to, max), -1)
        if (!start || !box.width) return { row, x: null }
        const sameRow = end && Math.abs(end.top - start.top) < 2
        const x =
          (from === to ? start.left : sameRow ? (start.left + end.right) / 2 : start.left + 6) -
          box.left
        const visible = scrollDOM.getBoundingClientRect().left + scrollDOM.clientWidth - box.left
        const pillWidth = row.firstChild.offsetWidth
        const margin = Math.round(noteMarginLeft(x, pillWidth, visible))
        // The arrow stays on the pill's top edge, clear of its rounded corners.
        const arrow = Math.round(Math.max(margin + 12, Math.min(x, margin + pillWidth - 12)))
        const width = Math.round(Math.max(80, visible - Math.max(margin, scrollDOM.scrollLeft) - 8))
        return { row, margin, x: arrow, width }
      }),
    write: (rows) => {
      rows = rows.filter((r) => r.x != null)
      const rewrapped = rows.some((r) => r.row.firstChild.style.maxWidth !== `${r.width}px`)
      if (rewrapped && !rewrapAllowed(view)) return
      for (const { row, x, margin, width } of rows) {
        row.style.setProperty('--note-arrow', `${x}px`)
        Object.assign(row.firstChild.style, { marginLeft: `${margin}px`, maxWidth: `${width}px` })
      }
      // A rewrap changes the row's height, which a short document misses (CM 6.43): re-measure.
      if (!rewrapped) return
      view.viewState.mustMeasureContent = true
      measureRows(view)
    },
  })
}
// A wrap that keeps flipping (a scrollbar coming and going) froze a child's page (8 Dec), so each
// editor rewraps at most 6 times a second.
const rewraps = new WeakMap() // view -> { since, count }
export function rewrapAllowed(view, now = Date.now()) {
  const r = rewraps.get(view)
  if (!r || now - r.since > 1000) return Boolean(rewraps.set(view, { since: now, count: 1 }))
  return ++r.count <= 6
}

// Measured after every update, and on a scroll (sideways, it moves the visible part of a line).
const rowMeasurer = ViewPlugin.define(
  (view) => {
    measureRows(view)
    return { update: (update) => measureRows(update.view) }
  },
  { eventObservers: { scroll: (event, view) => measureRows(view) } }
)

const rowTheme = EditorView.baseTheme({
  '.cm-noteRow': {
    position: 'relative',
    padding: '7px 0 3px',
    font: '0.82em/1.4 var(--font-body, sans-serif)',
    cursor: 'default',
    '&::before': {
      content: '""',
      position: 'absolute',
      top: '2px',
      left: 'var(--note-arrow, 18px)',
      width: '8px',
      height: '8px',
      background: 'var(--note-bg)',
      border: 'solid var(--note-line)',
      borderWidth: '1px 0 0 1px',
      transform: 'translateX(-4px) rotate(45deg)',
    },
  },
  '.cm-notePill': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '2px 3px 2px 8px',
    border: '1px solid var(--note-line)',
    borderRadius: '8px',
    background: 'var(--note-bg)',
    color: 'var(--note-ink)',
    fontWeight: 700,
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
  },
})

/** Add to any editor that shows note rows (adding it twice is harmless). */
export const noteRowsExtension = [rowMeasurer, rowTheme]
