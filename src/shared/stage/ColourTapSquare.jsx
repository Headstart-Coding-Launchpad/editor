import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { STAGE_SIZE } from './commands.js'
import { colourSquareAt, describeColourSquare } from './colourTap.js'

/**
 * The Stage's square box, with the colour tap when `enabled` (./colourTap.js; the student's
 * workspace and the tutor's student modal): a mouse over a grid() square, or a touch (drag to
 * move along; tap elsewhere or Escape closes), outlines it and pops up its colour as Python
 * would compare it, its place in the list and its row and column. Nothing is stored or sent.
 * Without `enabled` it is the plain box.
 */
export default function ColourTapSquare({ enabled, commands, style, children }) {
  const boxRef = useRef(null)
  const dragging = useRef(false)
  const [tap, setTap] = useState(null)
  const hasGrid = enabled && Array.isArray(commands) && commands.some((c) => c?.type === 'grid')

  useEffect(() => setTap(null), [commands, enabled])

  // Escape closes the pop-up first (not the tutor's modal under it); a tap elsewhere or a
  // scroll closes it too, so it never points at the wrong place.
  useEffect(() => {
    if (!tap) return undefined
    const close = () => setTap(null)
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    const onDown = (event) => !boxRef.current?.contains(event.target) && close()
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', close, true)
    }
  }, [tap])

  if (!hasGrid) {
    return (
      <div style={style} data-testid="stage-canvas">
        {children}
      </div>
    )
  }

  // `drag`: a finger sliding on keeps the last square over a gap; a new tap there closes it.
  function show(event, touch, drag = false) {
    const rect = boxRef.current?.getBoundingClientRect()
    if (!rect || !(rect.width > 0)) return
    const scale = rect.width / STAGE_SIZE
    const square = colourSquareAt(
      commands,
      (event.clientX - rect.left) / scale,
      (event.clientY - rect.top) / scale
    )
    setTap((old) => {
      if (!square) return drag ? old : null
      const same = old && old.touch === touch && old.at === square.at
      if (same && old.row === square.row && old.col === square.col) return old
      return { ...square, touch, rect, scale }
    })
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse') return
    dragging.current = true
    event.currentTarget.setPointerCapture?.(event.pointerId)
    show(event, true)
  }

  function onPointerMove(event) {
    if (event.pointerType === 'mouse') show(event, false)
    else if (dragging.current) show(event, true, true)
  }

  function onPointerUp() {
    dragging.current = false
  }

  function onPointerLeave(event) {
    if (event.pointerType === 'mouse') setTap((old) => (old && !old.touch ? null : old))
  }

  const pct = (n) => `${(n / STAGE_SIZE) * 100}%`
  return (
    <div
      ref={boxRef}
      style={{ ...style, position: 'relative', touchAction: 'none' }}
      data-testid="stage-canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
    >
      {children}
      {tap && (
        <div
          data-testid="colour-tap-outline"
          aria-hidden="true"
          style={{
            ...s.outline,
            left: pct(tap.box.x),
            top: pct(tap.box.y),
            width: pct(tap.box.size),
            height: pct(tap.box.size),
          }}
        >
          {tap.touch && <span style={s.ring} />}
        </div>
      )}
      {tap && createPortal(<ColourTapPopup tap={tap} />, document.body)}
    </div>
  )
}

const MARGIN = 8

// The pop-up beside the square (mouse) or above the finger (touch), kept on screen.
function ColourTapPopup({ tap }) {
  const text = describeColourSquare(tap)
  const { rect, scale, box } = tap
  const left = rect.left + box.x * scale
  const top = rect.top + box.y * scale
  const size = box.size * scale
  const viewW = window.innerWidth || 1366
  const viewH = window.innerHeight || 768
  let place
  if (tap.touch) {
    const x = Math.min(Math.max(left + size / 2, 130), viewW - 130)
    const above = top - 40 > 170
    place = above
      ? { left: x, top: top - 40, transform: 'translate(-50%, -100%)' }
      : { left: x, top: top + size + 40, transform: 'translate(-50%, 0)' }
  } else {
    const y = Math.min(Math.max(top + size / 2, 80), viewH - 80)
    const onLeft = left + size / 2 > rect.left + rect.width / 2 && left > 260
    place = onLeft
      ? { left: left - MARGIN, top: y, transform: 'translate(-100%, -50%)' }
      : { left: left + size + MARGIN, top: y, transform: 'translate(0, -50%)' }
  }
  return (
    <div role="tooltip" data-testid="colour-tap" style={{ ...s.pop, ...place }}>
      <div style={s.head}>
        <span style={{ ...s.swatch, background: tap.hex }} />
        <span style={s.value}>{text.value ?? text.code}</span>
      </div>
      {text.where && <div style={s.where}>{text.where}</div>}
      {text.close && <div style={s.line}>{text.close}</div>}
      {text.noMatch && <div style={s.noMatch}>{text.noMatch}</div>}
      <div style={s.rowCol}>{text.rowCol}</div>
    </div>
  )
}

const s = {
  outline: {
    position: 'absolute',
    boxSizing: 'border-box',
    boxShadow: '0 0 0 2px #fff, 0 0 0 4px #5b21b6',
    pointerEvents: 'none',
  },
  ring: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 44,
    height: 44,
    transform: 'translate(-50%, -50%)',
    borderRadius: '50%',
    border: '3px solid #5b21b6',
    boxShadow: '0 0 0 3px #fff',
  },
  pop: {
    position: 'fixed',
    zIndex: 10001,
    pointerEvents: 'none',
    minWidth: 150,
    maxWidth: 280,
    padding: '8px 12px',
    borderRadius: 12,
    border: '3px solid #5b21b6',
    background: '#fff',
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
    color: '#1f2937',
    fontFamily: 'var(--font-body)',
    fontSize: '0.9rem',
    lineHeight: 1.35,
  },
  head: { display: 'flex', alignItems: 'center', gap: 8 },
  swatch: {
    width: 26,
    height: 26,
    flexShrink: 0,
    borderRadius: 6,
    border: '2px solid #374151',
  },
  value: { fontFamily: 'var(--font-code, monospace)', fontWeight: 700, fontSize: '1.15rem' },
  where: { fontFamily: 'var(--font-code, monospace)', fontSize: '1rem', marginTop: 2 },
  line: { marginTop: 2 },
  noMatch: { color: '#9a3412', fontWeight: 700 },
  rowCol: { color: '#6b7280', fontSize: '0.8rem', marginTop: 2 },
}
