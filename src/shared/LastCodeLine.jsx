import './calmCode/calmCode.css'

/**
 * "Your code from last time is saved" with its one button, on its own line under the code row
 * (Python, Turtle, Arcade): `cs.lastCode` (useLastClassCode), null when there is nothing to offer.
 * A narrow row (a portrait tablet) uses the shorter words. `onPress` runs before the swap.
 */
export default function LastCodeLine({ cs, onPress }) {
  if (!cs.lastCode) return null
  const { back, swap } = cs.lastCode
  return (
    <div className="last-code-host">
      <div className={`last-code${back ? ' last-code--back' : ''}`}>
        <span role="status" className="last-code__words">
          <span aria-hidden="true">{back ? '✓ ' : '📦 '}</span>
          {back ? (
            'Your last code is back.'
          ) : (
            <>
              <span className="last-code__long">Your code from last time is saved.</span>
              <span className="last-code__short">Last time’s code is saved.</span>
            </>
          )}
        </span>
        <button
          type="button"
          className="calm-row-btn last-code__btn"
          disabled={!!(cs.running || cs.runningTests)}
          onClick={() => {
            onPress?.()
            swap()
          }}
        >
          <span aria-hidden="true">{back ? '↶' : '↩'}</span>
          {back ? 'Undo, show today’s code' : 'Bring back my last code'}
        </button>
      </div>
    </div>
  )
}
