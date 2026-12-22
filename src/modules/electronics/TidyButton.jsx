// "Tidy up" / "Undo tidy" (useTidyBoard.js), in the spare strip under the board's right-hand
// corner, where no part can sit. It takes no height of its own and does not float over the board.
import React from 'react'

export default function TidyButton({ tidy, boardWidth }) {
  if (!tidy) return null
  const undo = tidy.state === 'undo'
  // The one value only known here; the rest of the look is .tidy-* in index.css.
  const stripWidth = { width: `min(100% - 32px, ${boardWidth}px)` }
  return (
    <div className="tidy-strip" style={stripWidth}>
      {tidy.state === 'stuck' ? (
        <span role="status" className="tidy-place tidy-stuck">
          As neat as it gets
        </span>
      ) : (
        <button
          type="button"
          className={`tidy-place ${undo ? 'btn-ghost-outline' : 'btn-secondary'}`}
          onClick={tidy.press}
        >
          <span aria-hidden="true">{undo ? '↶ ' : '✨ '}</span>
          {undo ? 'Undo tidy' : 'Tidy up'}
        </button>
      )}
    </div>
  )
}
