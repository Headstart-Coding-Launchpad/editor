// How a popped LED looks (which ones: useLedPop.js; the looks: "elec-pop" in index.css): cracked
// on the board, one puff of smoke, and the card or the "safe" line in the strip under the board.
import React from 'react'

// Drawn over the LED inside its own picture (ComponentArt), so it turns with the part.
export function CrackedLed({ type }) {
  const [y, r] = type === 'rgb_led' ? [31, 22] : [35, 18]
  return (
    <g data-led-popped-art>
      <circle cx="56" cy={y} r={r} fill="#6b7280" stroke="#374151" strokeWidth="3" />
      <path d={`M48 ${y - 11}l7 8-6 5 10 10`} stroke="#f9fafb" strokeWidth="2.5" fill="none" />
    </g>
  )
}

// About a second, once: `onEnd` when its animation is over.
export function PopPuff({ onEnd }) {
  return (
    <svg
      className="elec-puff"
      viewBox="0 0 160 110"
      data-led-puff
      aria-hidden="true"
      onAnimationEnd={onEnd}
    >
      <g fill="#d1d5db" stroke="#9ca3af" strokeWidth="1.5">
        <circle cx="88" cy="45" r="11" />
        <circle cx="104" cy="35" r="14" />
        <circle cx="84" cy="30" r="9" />
        <circle cx="126" cy="29" r="10" opacity="0.7" />
      </g>
      <path
        d="M50 61l-11-7M48 81H35M54 99l-10 9M110 91l11 8"
        stroke="#f59e0b"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <text x="4" y="45">
        pop!
      </text>
    </svg>
  )
}

export function PopCard({ onUndo }) {
  return (
    <div className="elec-pop-card" role="status" data-pop-card>
      <p>
        <strong>Pop! Too much power for that LED.</strong>{' '}
        <span>
          Give it a <b>resistor</b> in its loop to slow the power down.
        </span>
      </p>
      {onUndo && (
        <button type="button" className="btn-secondary" onClick={onUndo}>
          <span aria-hidden="true">↶ </span>Undo that wire
        </button>
      )}
    </div>
  )
}

export function SafeLine({ name, onEnd }) {
  return (
    <p className="elec-pop-card elec-pop-card--safe" role="status" onAnimationEnd={onEnd}>
      <span aria-hidden="true">✓ </span>
      The resistor slows the power. The {name} is safe.
    </p>
  )
}
