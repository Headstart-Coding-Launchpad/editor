import { useEffect, useRef } from 'react'
import { formatClock } from '../../shared/timeAgo'

// Seconds each key moves the bar.
const BACK = { ArrowLeft: -5, ArrowDown: -5, PageDown: -15, Home: -Infinity }
const KEYS = { ...BACK, ArrowRight: 5, ArrowUp: 5, PageUp: 15, End: Infinity }

/**
 * The bar under a recording part: `at` of `length` seconds, to drag, tap or move with the keys.
 * `onSlide(seconds)` while it moves, `onDrop()` when it is let go. The pointer is read here, not
 * by the range input (an iPad only moves one from its thumb): that is for keys and screen readers.
 */
export function RecordingPartBar({ at, length, onSlide, onDrop }) {
  const lineRef = useRef(null)
  const fingerRef = useRef(null)
  const follow = ({ clientX }) => {
    const { left, width } = lineRef.current.getBoundingClientRect()
    onSlide(((clientX - left) / width) * length)
  }
  const release = ({ pointerId }) => {
    if (pointerId !== fingerRef.current) return
    fingerRef.current = null
    onDrop()
  }
  return (
    <div
      className="recording-part-bar"
      onPointerDown={(event) => {
        if (event.button || fingerRef.current != null) return
        event.preventDefault() // Keeps focus on the range: its blur would let go.
        fingerRef.current = event.pointerId
        event.currentTarget.setPointerCapture?.(event.pointerId)
        follow(event)
      }}
      onPointerMove={(event) => event.pointerId === fingerRef.current && follow(event)}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <progress ref={lineRef} aria-hidden="true" max={length} value={at} />
      <input
        type="range"
        aria-label="Place in this part"
        aria-valuetext={`${formatClock(at)} of ${formatClock(length)}`}
        max={length}
        step="any"
        value={at}
        onKeyDown={(event) => {
          if (!KEYS[event.key] || event.altKey || event.ctrlKey || event.metaKey) return
          event.preventDefault()
          onSlide(at + KEYS[event.key])
        }}
        onKeyUp={onDrop}
        onBlur={onDrop}
        onChange={(event) => {
          onSlide(Number(event.target.value))
          onDrop()
        }}
      />
    </div>
  )
}

/** The speeds to choose from, in a row under the controls (never over the video), in sight. */
export function RecordingPartSpeeds({ rates, rate, onPick }) {
  const rowRef = useRef(null)
  // A block body: newer Chrome returns a Promise here, which React would call as a cleanup.
  useEffect(() => {
    rowRef.current.scrollIntoView?.({ block: 'nearest' })
  }, [])
  return (
    <div ref={rowRef} className="recording-part-speeds" role="group" aria-label="Video speed">
      {rates.map((each) => (
        <button key={each} type="button" aria-pressed={each === rate} onClick={() => onPick(each)}>
          {each}x
        </button>
      ))}
    </div>
  )
}
