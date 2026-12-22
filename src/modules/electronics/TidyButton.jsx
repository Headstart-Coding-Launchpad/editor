// "Tidy up" / "Undo tidy" (useTidyBoard.js), in the spare strip under the board's right-hand
// corner, where no part can sit. It takes no height of its own and does not float over the board.
import React from 'react'
import { MUTED } from './workspaceStyles'

export default function TidyButton({ tidy, boardWidth }) {
  if (!tidy) return null
  const undo = tidy.state === 'undo'
  return (
    <div style={{ ...s.strip, width: `min(100% - 32px, ${boardWidth}px)` }}>
      {tidy.state === 'stuck' ? (
        <span role="status" style={{ ...s.place, ...s.stuck }}>
          As neat as it gets
        </span>
      ) : (
        <button
          type="button"
          className={undo ? 'btn-ghost-outline' : 'btn-secondary'}
          style={{ ...s.place, ...(undo && s.undo) }}
          onClick={tidy.press}
        >
          <span aria-hidden="true">{undo ? '↶ ' : '✨ '}</span>
          {undo ? 'Undo tidy' : 'Tidy up'}
        </button>
      )}
    </div>
  )
}

const s = {
  strip: { position: 'sticky', left: 16, height: 0, margin: '0 16px', flexShrink: 0, zIndex: 6 },
  place: {
    position: 'absolute',
    right: 0,
    bottom: 8,
    minHeight: 40,
    padding: '8px 14px',
    fontSize: 14,
    whiteSpace: 'nowrap',
  },
  undo: { background: 'var(--ui-surface)' },
  stuck: { color: MUTED, fontWeight: 700, boxSizing: 'border-box' },
}
