import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { STAGE_SIZE } from './commands.js'
import { colourSquareAt, describeColourSquare } from './colourTap.js'

// A finger that stays still this long drags the pop-up; moving further than this first is a swipe.
const HOLD_MS = 300
const SWIPE_PX = 10

// Callers build a new array each render, so the drawing is compared by what is in it.
const sameDrawing = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

/**
 * The Stage's square box, with the colour tap when `enabled` (./colourTap.js; the student's
 * workspace and the tutor's student modal): a mouse over a grid() square, or a tap (hold, then
 * drag to move along; tap elsewhere or Escape closes), outlines it and pops up its colour as
 * Python would compare it, its place in the list and its row and column. A swipe still scrolls
 * the page. Nothing is stored or sent.
 * Without `enabled` it is the plain box.
 */
export default function ColourTapSquare({ enabled, commands, style, children }) {
  const boxRef = useRef(null)
  // The finger on the Stage: { x, y, timer, held, swiped }, or null.
  const finger = useRef(null)
  const commandsRef = useRef(commands)
  commandsRef.current = commands
  const [tap, setTap] = useState(null)
  const hasGrid = enabled && Array.isArray(commands) && commands.some((c) => c?.type === 'grid')

  useEffect(() => {
    setTap((old) => (old && enabled && sameDrawing(old.commands, commands) ? old : null))
  }, [commands, enabled])

  function liftFinger() {
    clearTimeout(finger.current?.timer)
    finger.current = null
  }
  useEffect(() => liftFinger, [])

  // Once a hold has become a drag, the page must not scroll under it (React's own touch
  // listeners are passive, so this one is added by hand).
  useEffect(() => {
    const box = boxRef.current
    if (!box) return undefined
    const onTouchMove = (event) => {
      if (finger.current?.held && event.cancelable) event.preventDefault()
    }
    box.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => box.removeEventListener('touchmove', onTouchMove)
  }, [hasGrid])

  // Escape closes the pop-up (a tapped one first, not the tutor's modal under it; one under a
  // resting mouse lets Escape through); a tap elsewhere, a resize or a scroll that moves the
  // Stage (not the Output's) closes it too, so it never points at the wrong place.
  useEffect(() => {
    if (!tap) return undefined
    const close = () => setTap(null)
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (tap.touch) event.stopPropagation()
      close()
    }
    const onDown = (event) => !boxRef.current?.contains(event.target) && close()
    const onScroll = (event) => event.target.contains?.(boxRef.current) && close()
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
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
  // Measured from the canvas, inside the box's border.
  function show(x, y, touch, drag = false) {
    const rect = boxRef.current?.querySelector('canvas')?.getBoundingClientRect()
    if (!rect || !(rect.width > 0)) return
    const scale = rect.width / STAGE_SIZE
    const drawn = commandsRef.current
    const sx = (x - rect.left) / scale
    const sy = (y - rect.top) / scale
    // A finger dragged off the Stage keeps the last square: a grid may be clipped there.
    if (sx < 0 || sy < 0 || sx >= STAGE_SIZE || sy >= STAGE_SIZE) return
    const square = colourSquareAt(drawn, sx, sy)
    setTap((old) => {
      if (!square) return drag ? old : null
      const same = old && old.touch === touch && old.at === square.at
      if (same && old.row === square.row && old.col === square.col) return old
      return { ...square, touch, rect, scale, commands: drawn }
    })
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse') return
    liftFinger()
    const { clientX: x, clientY: y } = event
    const down = { x, y, held: false, swiped: false }
    down.timer = setTimeout(() => {
      down.held = true
      show(x, y, true)
    }, HOLD_MS)
    finger.current = down
  }

  function onPointerMove(event) {
    const { clientX: x, clientY: y, pointerType } = event
    const down = finger.current
    if (pointerType === 'mouse') show(x, y, false)
    else if (down?.held) show(x, y, true, true)
    else if (down && Math.hypot(x - down.x, y - down.y) > SWIPE_PX) {
      clearTimeout(down.timer)
      down.swiped = true
    }
  }

  function onPointerUp(event) {
    const down = finger.current
    if (down && !down.held && !down.swiped) show(event.clientX, event.clientY, true)
    liftFinger()
  }

  function onPointerLeave(event) {
    if (event.pointerType === 'mouse') setTap((old) => (old && !old.touch ? null : old))
  }

  const pct = (n) => `${(n / STAGE_SIZE) * 100}%`
  return (
    <div
      ref={boxRef}
      style={{ ...style, ...s.box }}
      data-testid="stage-canvas"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={liftFinger}
      onPointerLeave={onPointerLeave}
      onContextMenu={(event) => finger.current && event.preventDefault()}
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
// The widest the pop-up gets.
const POP_WIDTH = 280
// How far a finger covers round the point it touches, and the narrowest pop-up worth reading.
const FINGER = 40
const MIN_BESIDE = 120

// The pop-up beside the square (mouse) or above the finger (touch), kept on screen; above or
// below the square for a mouse when neither side has room. A finger near the top gets it beside
// (narrower if need be), hung from the top of the screen: never under the hand.
function ColourTapPopup({ tap }) {
  const text = describeColourSquare(tap)
  const { rect, scale, box } = tap
  const left = rect.left + box.x * scale
  const top = rect.top + box.y * scale
  const size = box.size * scale
  const viewW = window.innerWidth || 1366
  const viewH = window.innerHeight || 768
  // Clear of the finger, or of the square for a mouse.
  const gap = tap.touch ? FINGER : MARGIN
  const reach = tap.touch ? Math.max(size / 2 + MARGIN, FINGER) : size / 2 + MARGIN
  const before = left + size / 2 - reach
  const after = left + size / 2 + reach
  const fitsBefore = !tap.touch && before - POP_WIDTH >= 0
  const fitsAfter = !tap.touch && after + POP_WIDTH <= viewW
  const rightHalf = left + size / 2 > rect.left + rect.width / 2
  const y = Math.min(Math.max(top + size / 2, 90), viewH - 90)
  const half = POP_WIDTH / 2 + MARGIN
  const x = Math.max(Math.min(left + size / 2, viewW - half), half)
  const above = { left: x, top: top - gap, transform: 'translate(-50%, -100%)' }
  let place
  if (fitsBefore && (rightHalf || !fitsAfter)) {
    place = { left: before, top: y, transform: 'translate(-100%, -50%)' }
  } else if (fitsAfter) {
    place = { left: after, top: y, transform: 'translate(0, -50%)' }
  } else if (top - gap > 170) {
    place = above
  } else if (!tap.touch) {
    place = { left: x, top: top + size + gap, transform: 'translate(-50%, 0)' }
  } else {
    // Left of the finger when it fits (clear of a right hand), else the roomier side.
    const room = [before - MARGIN, viewW - after - MARGIN]
    const side = room[0] >= POP_WIDTH || room[0] >= room[1] ? 0 : 1
    place =
      room[side] >= MIN_BESIDE
        ? {
            left: side ? after : before,
            top: MARGIN,
            transform: side ? 'none' : 'translate(-100%, 0)',
            maxWidth: Math.min(room[side], POP_WIDTH),
            minWidth: 0,
          }
        : { left: x, top: MARGIN, transform: 'translate(-50%, 0)' }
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
  // 'manipulation': a swipe still scrolls; a long press is ours, not the browser's menu.
  box: {
    position: 'relative',
    touchAction: 'manipulation',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
  },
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
    boxSizing: 'border-box',
    width: 'max-content',
    minWidth: 150,
    maxWidth: POP_WIDTH,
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
