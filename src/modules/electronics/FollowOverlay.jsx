// How "tap a part to follow its wires" looks on the board (what to light: followPath.js).
import React from 'react'
import { componentDimensions, partPoint, pinPointOn } from './boardGeometry'

const FOLLOW_COLOUR = '#2563eb'

// Drawn over a lit wire, under its moving current dots.
export function FollowedWire({ follow, wireId, path }) {
  if (!follow?.wireIds.has(wireId)) return null
  const line = { d: path, stroke: FOLLOW_COLOUR, fill: 'none', style: { pointerEvents: 'none' } }
  return (
    <g data-follow-wire={wireId} strokeLinecap="round" strokeLinejoin="round">
      <path {...line} strokeWidth="16" opacity="0.3" />
      <path {...line} strokeWidth="6" />
    </g>
  )
}

// One line in the spare strip under the board (`lift`: that strip's height on screen). It sticks
// to the bottom of the pane when the board is taller, and presses go through it to the board.
export function FollowLine({ follow, lift }) {
  if (!follow) return null
  const line = { ...s.line, ...(follow.gap && s.gapLine), marginTop: 8 - 16 - lift }
  return (
    <p style={line} role="status" data-follow-line>
      {follow.steps?.map(({ text, tapped }, index) => (
        <React.Fragment key={index}>
          {index > 0 && follow.arrow}
          <span style={tapped ? s.tapped : undefined}>{text}</span>
        </React.Fragment>
      )) ?? follow.note}
    </p>
  )
}

// Where a dark lamp's loop stops (breakGlow.js): a ring on the leg or switch, and a few words that
// stay readable however far the board is zoomed out, on the side with room.
export function BreakGlow({ gap, circuit, board, scale }) {
  const part = gap && circuit.components.find(({ id }) => id === gap.partId)
  if (!part) return null
  let at = gap.ref && pinPointOn(circuit, gap.ref, board)
  if (!at) {
    const [{ x, y }, { width, height }] = [partPoint(part, board), componentDimensions(part)]
    at = { x: x + width / 2, y: y + height / 2 }
  }
  const sides = [gap.ref ? 'leg' : 'part', at.x > board.width * 0.6 && 'left', at.y < 70 && 'below']
  const place = { left: at.x, top: at.y, '--elec-label': 1 / scale }
  return (
    <div className="elec-break" data-side={sides.filter(Boolean).join(' ')} style={place}>
      <span data-break-glow={gap.ref ?? gap.partId}>{gap.label}</span>
    </div>
  )
}

const s = {
  gapLine: { background: '#b45309' },
  line: {
    position: 'sticky',
    left: 16,
    bottom: 8,
    zIndex: 7,
    alignSelf: 'flex-start',
    flexShrink: 0,
    maxWidth: 'calc(100% - 32px)',
    boxSizing: 'border-box',
    margin: '0 16px',
    padding: '7px 14px',
    borderRadius: 'var(--ui-radius-sm)',
    background: FOLLOW_COLOUR,
    color: '#fff',
    fontFamily: 'var(--font-body)',
    fontSize: 15,
    fontWeight: 700,
    lineHeight: 1.35,
    pointerEvents: 'none',
  },
  tapped: { textDecoration: 'underline', textUnderlineOffset: 3 },
}
