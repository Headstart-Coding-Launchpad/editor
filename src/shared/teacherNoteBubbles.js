// Tutor notes as bubbles over the code (layout C2, Ryan 2 Dec 2026): each highlight or pin has a
// small bubble (mark, words, Got it ✓ / Remove) just above its spot's line, its arrow pointing
// down at the spot, floating over the line above in a layer beside the code: no layout space, so
// the code never moves. Rules: docs/agents/classroom-behaviours.md, "Teacher Code Highlights".
import { Facet } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import { NOTE_SHAPES } from './tutorQuickNotes'

/** The editor's Got it / Remove handler, (id) => void (CodeEditor's onHighlightDismiss). */
export const teacherNoteDismiss = Facet.define({ combine: (values) => values[0] ?? null })

const NUMBER_FROM = 3 // notes on one line numbered, on bubble and highlight
const COMPACT_FROM = 7 // notes on one line shown as mark + button only

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))

/**
 * One line's bubbles ({ x: the spot, width }) packed left to right with no overlap, each as near
 * its spot as it can be; a row that runs past the right edge slides left as one block, and what
 * still does not fit wraps to the next row (further from the line). Returns { left, row, arrow }
 * per bubble, in input order; `arrow` (its x in the bubble) only on row 0, nearest the line.
 */
export function packBubbles(bubbles, { minLeft, maxRight, gap }) {
  const order = bubbles.map((_, i) => i).sort((a, b) => bubbles[a].x - bubbles[b].x)
  const layoutRow = (row) => {
    const lefts = []
    for (const [n, i] of row.entries()) {
      const after = n ? lefts[n - 1] + bubbles[row[n - 1]].width + gap : minLeft
      lefts.push(Math.max(minLeft, bubbles[i].x - 20, after))
    }
    let bound = maxRight
    for (let n = row.length - 1; n >= 0; n--) {
      lefts[n] = Math.min(lefts[n], bound - bubbles[row[n]].width)
      bound = lefts[n] - gap
    }
    return lefts
  }
  const rows = [[]]
  for (const i of order) {
    const row = [...rows.at(-1), i]
    if (row.length > 1 && layoutRow(row)[0] < minLeft) rows.push([i])
    else rows[rows.length - 1] = row
  }
  const out = []
  rows.forEach((row, r) => {
    const lefts = layoutRow(row)
    row.forEach((i, n) => {
      const { x, width } = bubbles[i]
      const left = Math.max(minLeft, lefts[n])
      out[i] = { left, row: r, arrow: r ? null : clamp(x - left, 12, width - 12) }
    })
  })
  return out
}

/**
 * The notes to draw: indent marks on neighbouring lines share one ("Indent these 2 lines"),
 * whose button clears them all (`ids`); it sits `beside` the first line's tag.
 */
function joinIndents(items, lineOf) {
  const out = []
  let run = null
  for (const h of [...items].sort((a, b) => a.from - b.from)) {
    const words = h.kind === 'pin' && NOTE_SHAPES[h.emoji]?.indent
    if (!words) {
      out.push(h)
      continue
    }
    const line = lineOf(h)
    if (run && line <= run.last + 1) {
      run.item.ids.push(h.id)
      run.item.spots.push(h.from)
      if (line > run.last) run.item.note = `${words} ${++run.lines} lines`
      run.last = line
    } else {
      run = { item: { ...h, ids: [h.id], spots: [h.from], beside: true }, last: line, lines: 1 }
      out.push(run.item)
    }
  }
  return out
}

const el = (tag, className, text = '') =>
  Object.assign(document.createElement(tag), { className, textContent: text })

class Bubbles {
  constructor(view, field) {
    Object.assign(this, { view, field, cache: new Map(), entries: [] })
    this.layer = el('div', 'cm-teacherBubbles')
    view.scrollDOM.append(this.layer)
    // A press anywhere on a bubble keeps the caret and focus in the code; only its button acts
    // (a mouse press, or Enter/Space: a click with detail 0).
    this.layer.addEventListener('mousedown', (event) => {
      event.preventDefault()
      this.press(event, event.button === 0)
    })
    this.layer.addEventListener('click', (event) => this.press(event, event.detail === 0))
    this.draw()
  }

  press(event, act) {
    if (!act) return
    const button = event.target.closest?.('.cm-teacherNoteGotIt')
    const dismiss = this.view.state.facet(teacherNoteDismiss)
    if (button) button.dataset.highlightId.split(' ').forEach((id) => dismiss?.(id))
    this.view.focus()
  }

  update(update) {
    const changed = update.state.field(this.field) !== update.startState.field(this.field)
    if (changed || update.state.readOnly !== update.startState.readOnly) this.draw()
    else this.measure()
  }

  // One bubble (and, from 3 on a line, a number on its highlight) per shown item; unchanged ones
  // keep their DOM, so a focused button survives the student's typing.
  draw() {
    const { state } = this.view
    const lineOf = (h) => state.doc.lineAt(h.from).number
    const shown = state.field(this.field).highlights.filter((h) => !h.pending)
    const items = joinIndents(shown, lineOf)
    const perLine = new Map()
    for (const h of items) perLine.set(lineOf(h), [...(perLine.get(lineOf(h)) ?? []), h])
    const cache = new Map()
    this.entries = items.map((h) => {
      const group = perLine.get(lineOf(h)).sort((a, b) => a.from - b.from)
      const num = group.length >= NUMBER_FROM ? group.indexOf(h) + 1 : null
      const compact = group.length >= COMPACT_FROM
      const sig = [h.emoji, h.note, h.ids, num, compact, state.readOnly].join('|')
      const prev = this.cache.get(h.id)
      const entry = prev?.sig === sig ? prev : build(h, num, compact)
      cache.set(h.id, { ...entry, sig, h, side: prev?.side })
      return cache.get(h.id)
    })
    function build(h, num, compact) {
      const bubble = el(
        'div',
        `cm-teacherNote cm-teacherBubble${compact ? ' cm-teacherBubbleCompact' : ''}`
      )
      bubble.setAttribute('role', 'note')
      if (num) bubble.append(el('span', 'cm-teacherBubbleNum', String(num)))
      const mark = el('span', 'cm-noteMark', h.emoji || (h.kind === 'pin' ? '📌' : '★'))
      mark.setAttribute('aria-hidden', 'true')
      const button = el('button', 'cm-teacherNoteGotIt', state.readOnly ? 'Remove' : 'Got it ✓')
      Object.assign(button, { type: 'button' })
      button.dataset.highlightId = h.ids?.join(' ') ?? h.id
      bubble.append(mark, el('span', 'cm-teacherNoteText', h.note || ''), button)
      return { bubble, marker: num ? el('span', 'cm-teacherHighlightNum', String(num)) : null }
    }
    this.cache = cache
    // Only what changed is moved, so a focused button is never taken out of the page.
    const want = this.entries.flatMap(({ bubble, marker }) =>
      marker ? [bubble, marker] : [bubble]
    )
    for (const node of [...this.layer.children]) if (!want.includes(node)) node.remove()
    want.forEach((node, i) => {
      const here = this.layer.children[i]
      if (here !== node) this.layer.insertBefore(node, here ?? null)
    })
    this.measure()
  }

  measure() {
    this.view.requestMeasure({ key: this, read: () => this.read(), write: (m) => this.write(m) })
  }

  read() {
    const { view } = this
    const { scrollDOM: scroller, state } = view
    const box = scroller.getBoundingClientRect()
    const [ox, oy] = [scroller.scrollLeft - box.left, scroller.scrollTop - box.top]
    const toLocal = (r) => ({
      left: r.left + ox,
      right: r.right + ox,
      top: r.top + oy,
      bottom: r.bottom + oy,
    })
    const gutter = view.dom.querySelector('.cm-gutters')?.offsetWidth ?? 0
    const minLeft = scroller.scrollLeft + gutter + 4
    const maxRight = scroller.scrollLeft + scroller.clientWidth - 6
    const coarse = !!window.matchMedia?.('(pointer: coarse)').matches
    const max = state.doc.length
    // What a bubble must not cover: every note's highlight or spot, the ready-message tags, the
    // rows between lines (a lesson hint, a peek band) and boxes in the code (run counts), the
    // line the child's cursor is on, bubbles already placed, and anything out of view.
    const blocks = '.cm-teacherTag, .cm-content > :not(.cm-line), .cm-line input, .cm-line button'
    const taken = [...view.dom.querySelectorAll(blocks)].map((t) =>
      toLocal(t.getBoundingClientRect())
    )
    const [viewTop, viewBottom] = [scroller.scrollTop, scroller.scrollTop + scroller.clientHeight]
    // On touch a button's hit area reaches past the bubble (see the theme): keep that clear too.
    const reach = coarse ? 8 : 0
    const cursor = !state.readOnly && view.coordsAtPos(state.selection.main.head)
    if (cursor) taken.push({ ...toLocal(cursor), left: -1e6, right: 1e6, cursor: true })
    const rows = new Map()
    for (const entry of this.entries) {
      const { from, to } = entry.h
      const start = view.coordsAtPos(Math.min(from, max), 1)
      const [width, height] = [entry.bubble.offsetWidth, entry.bubble.offsetHeight]
      if (!start || !width) {
        entry.place = null
        continue
      }
      const end = (to > from && view.coordsAtPos(Math.min(to, max), -1)) || start
      const sameRow = Math.abs(end.top - start.top) < 2
      const x =
        (from === to ? start.left : sameRow ? (start.left + end.right) / 2 : start.left + 6) + ox
      const spot = toLocal({
        ...start,
        right: sameRow ? Math.max(end.right, start.left + 2) : start.left + 12,
      })
      taken.push(spot)
      entry.place = { x, width, height, mark: spot }
      // The other joined lines' spots are marked too: cover none of them.
      for (const pos of entry.h.spots?.slice(1) ?? []) {
        const at = view.coordsAtPos(Math.min(pos, max), 1)
        if (at) taken.push(toLocal({ ...at, right: at.left + 12 }))
      }
      if (entry.h.beside) continue
      const key = Math.round(spot.top)
      if (!rows.has(key)) rows.set(key, { spot, list: [] })
      rows.get(key).list.push(entry)
    }
    // Against another bubble, both touch hit areas count (each reaches `reach` up and down).
    const overlaps = (r, boxes = taken) =>
      r.top < viewTop ||
      r.bottom > viewBottom ||
      boxes.some((b) => {
        const pad = b.bubble ? 2 * reach : 0
        return (
          r.left < b.right - 1 &&
          b.left < r.right - 1 &&
          r.top < b.bottom + pad - 1 &&
          b.top - pad < r.bottom - 1
        )
      })
    // An indent note goes right of its first line's tag, on that line, where it covers no code
    // (the cursor's line too: the child is at the other end of it); else it packs like the rest.
    for (const entry of this.entries.filter((e) => e.h.beside && e.place)) {
      const { node } = view.domAtPos(Math.min(entry.h.from, max))
      const line = (node.nodeType === 1 ? node : node.parentElement).closest('.cm-line')
      const tag = line?.querySelector('.cm-teacherTag')?.getBoundingClientRect()
      const { width, height, mark } = entry.place
      const place = tag && {
        ...entry.place,
        left: tag.right + ox + 9,
        top: (tag.top + tag.bottom - height) / 2 + oy,
        beside: true,
        arrow: 0,
      }
      // A bubble is a little taller than a line: its edges may touch the lines around.
      const rect = place && {
        left: place.left,
        right: place.left + width,
        top: place.top + 3,
        bottom: place.top + height - 3,
      }
      const others = taken.filter((b) => !b.cursor)
      if (rect && rect.left >= minLeft && rect.right <= maxRight && !overlaps(rect, others)) {
        entry.place = place
        taken.push({ ...rect, bubble: true })
      } else {
        const key = Math.round(mark.top)
        if (!rows.has(key)) rows.set(key, { spot: mark, list: [] })
        rows.get(key).list.push(entry)
      }
    }
    for (const { spot, list } of [...rows.values()].sort((a, b) => a.spot.top - b.spot.top)) {
      const packed = packBubbles(
        list.map((e) => e.place),
        { minLeft, maxRight, gap: coarse ? 14 : 6 }
      )
      const step = Math.max(...list.map((e) => e.place.height)) + 3 + 2 * reach
      // Where it was last time while that still covers nothing (a Got it elsewhere moves no other
      // bubble), else above the line (over the line before), else below it, else further up.
      const sides = [0, 1, 2, 3].map((lift) => ({ below: false, lift }))
      sides.splice(1, 0, { below: true, lift: 0 })
      const last = list.find((e) => e.side)?.side
      if (last) sides.unshift(last)
      const layout = (side) =>
        list.map((e, i) => {
          const { below, lift } = side
          const { left, row, arrow } = packed[i]
          const k = row + lift
          const top = below ? spot.bottom + 3 + k * step : spot.top - 3 - e.place.height - k * step
          const rect = { left, right: left + e.place.width, top, bottom: top + e.place.height }
          return { ...e.place, left, top, below, rect, side, arrow: k ? null : arrow }
        })
      // The first side that covers nothing; failing all, the one covering least.
      const clashes = (placed) => placed.filter((p) => overlaps(p.rect)).length
      const options = sides.map(layout)
      const choice = options.reduce((best, o) => (clashes(o) < clashes(best) ? o : best))
      list.forEach((e, i) => {
        Object.assign(e, { place: choice[i], side: choice[i].side })
        const { rect } = choice[i]
        taken.push({ ...rect, bubble: true })
      })
    }
    return this.entries.map((e) => e.place)
  }

  write(places) {
    this.entries.forEach(({ bubble, marker }, i) => {
      const p = places[i]
      bubble.style.visibility = p ? '' : 'hidden'
      if (marker) marker.style.visibility = p ? '' : 'hidden'
      if (!p) return
      Object.assign(bubble.style, { left: `${p.left}px`, top: `${p.top}px` })
      bubble.style.setProperty('--arrow', `${p.arrow ?? 0}px`)
      bubble.classList.toggle('cm-teacherBubbleBelow', !!p.below)
      bubble.classList.toggle('cm-teacherBubbleBeside', !!p.beside)
      bubble.classList.toggle('cm-teacherBubbleNoArrow', p.arrow == null)
      // The highlight's number sits on its corner away from the bubble (clear of the arrow).
      const { left, top, bottom } = p.mark
      const y = p.below ? top - 9 : bottom - 7
      if (marker) Object.assign(marker.style, { left: `${left - 8}px`, top: `${y}px` })
    })
  }

  destroy() {
    this.layer.remove()
  }
}

const blue = 'rgba(37, 99, 235, 0.7)'
const badge = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: '16px',
  height: '16px',
  borderRadius: '999px',
  background: '#2563eb',
  color: '#fff',
  font: '700 11px/1 var(--font-body, sans-serif)',
}
const bubblesTheme = EditorView.baseTheme({
  // Above the gutters (z-index 200), inside the scroller so it scrolls with the code.
  '.cm-teacherBubbles': { position: 'absolute', top: 0, left: 0, width: 0, height: 0, zIndex: 250 },
  '.cm-teacherBubble': {
    position: 'absolute',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    width: 'max-content',
    maxWidth: '280px',
    boxSizing: 'border-box',
    padding: '1px 2px 1px 7px',
    background: '#dbeafe',
    border: `1px solid ${blue}`,
    borderRadius: '10px',
    boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)',
    color: '#1e3a8a',
    font: '700 12px/1.25 var(--font-body, sans-serif)',
    cursor: 'default',
    '&::after': {
      content: '""',
      position: 'absolute',
      left: 'var(--arrow, 20px)',
      bottom: '-5px',
      width: '8px',
      height: '8px',
      background: '#dbeafe',
      border: `solid ${blue}`,
      borderWidth: '0 1px 1px 0',
      transform: 'translateX(-4px) rotate(45deg)',
    },
  },
  '.cm-teacherBubbleBelow::after': { bottom: 'auto', top: '-5px', borderWidth: '1px 0 0 1px' },
  '.cm-teacherBubbleBeside::after': {
    left: '-1px',
    top: '50%',
    bottom: 'auto',
    borderWidth: '0 0 1px 1px',
    transform: 'translate(-50%, -50%) rotate(45deg)',
  },
  '.cm-teacherBubbleNoArrow::after': { display: 'none' },
  '.cm-teacherNoteText:empty, .cm-teacherBubbleCompact .cm-teacherNoteText': { display: 'none' },
  '.cm-teacherBubbleNum': badge,
  '.cm-teacherHighlightNum': { ...badge, position: 'absolute', pointerEvents: 'none' },
  '.cm-teacherNoteGotIt': {
    position: 'relative',
    flexShrink: 0,
    border: 'none',
    borderRadius: '5px',
    background: '#6222CC',
    color: '#fff',
    font: 'inherit',
    padding: '1px 8px',
    cursor: 'pointer',
  },
  // A 44px tap target on touch, without a taller bubble: the button's hit area reaches out.
  '@media (pointer: coarse)': {
    '.cm-teacherNoteGotIt::after': { content: '""', position: 'absolute', inset: '-8px -4px' },
  },
})

/** The bubble layer for a field whose value has `highlights` (teacherHighlightsField). */
export function teacherNoteBubbles(field) {
  return [
    ViewPlugin.define((view) => new Bubbles(view, field), {
      // Sideways scroll moves the visible part of a line: keep the bubbles inside it.
      eventObservers: {
        scroll() {
          this.measure()
        },
      },
    }),
    bubblesTheme,
  ]
}
