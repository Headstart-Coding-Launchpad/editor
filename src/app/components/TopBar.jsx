import React, { useLayoutEffect, useRef, useState } from 'react'
import { useIsMobile } from '../../shared/useIsMobile'
import { getLessonNumber } from '../../shared/lessonOrder'
import Logo, { COMPACT_LOGO_BELOW, logoWidth } from '../../shared/brand/Logo'

// The room the full logo needs over the compact one: its extra width, the divider and its gap
// (about 13px), and a margin so a bar on the edge does not swap back and forth.
const FULL_LOGO_EXTRA = logoWidth(30) - logoWidth(28, true) + 24
// Below this the one-row bar shows the rocket alone, so a tablet keeps its task circles.
const ROCKET_BELOW = 900

// The one-row bar shows the full logo while it fits. If the lesson title or the controls would be
// cut (the busiest tutor bar at 1366px), the compact one shows until there is room again.
function useFullLogoFits(leftRef, rightRef, on) {
  const [fits, setFits] = useState(true)
  useLayoutEffect(() => {
    const left = leftRef.current
    const right = rightRef.current
    const title = left?.querySelector('[data-top-bar-title]')
    if (!on || !left || !right) return undefined
    const cut = (el) => !!el && el.scrollWidth > el.clientWidth + 1
    const check = () => {
      const end = Math.max(...[...left.children].map((c) => c.getBoundingClientRect().right))
      const spare = left.getBoundingClientRect().right - end
      const squeezed = cut(title) || cut(right)
      setFits((was) => !squeezed && (was || spare > FULL_LOGO_EXTRA))
    }
    const observer = new ResizeObserver(check)
    for (const el of [left, right, title]) if (el) observer.observe(el)
    return () => observer.disconnect()
  }, [leftRef, rightRef, on])
  return fits
}

// isSolo: true = solo, false = live teacher session, undefined = don't show badge (teacher view)
// singleRow: the student view's layout — one fixed-height row that never wraps, so the bar
// doesn't change height as controls come and go; the name shows as a small chip. On a phone it is
// two rows instead (sketch, Ryan OK 3 Dec 2026): the rocket and the title with the whole width,
// then the controls; a student's name is in More, a presentation's pinned student name stays.
export default function TopBar({
  lessonTitle,
  lessonLevel,
  lessonNumber,
  displayName,
  isSandbox,
  isSolo,
  right,
  singleRow = false,
}) {
  const isMobile = useIsMobile()
  // The F logo (src/shared/brand/Logo.jsx): its compact form below 1180px, phone included.
  const narrow = useIsMobile(COMPACT_LOGO_BELOW)
  const rocket = useIsMobile(ROCKET_BELOW) && singleRow
  const twoRows = singleRow && isMobile
  const leftRef = useRef(null)
  const rightRef = useRef(null)
  const fits = useFullLogoFits(leftRef, rightRef, singleRow && !narrow)
  const compact = narrow || (singleRow && !fits)
  // Only a valid authored lessonNumber shows ("Lesson 9"); absent or invalid shows nothing.
  const number = getLessonNumber({ lessonNumber })

  const statusDot =
    isSolo === true ? (
      <span style={{ ...s.statusDot, background: '#6b7280' }} title="Solo mode" />
    ) : isSolo === false ? (
      <span style={{ ...s.statusDot, background: '#22c55e' }} title="Live session" />
    ) : null

  return (
    <header
      style={
        twoRows
          ? { ...s.bar, ...s.barTwoRows }
          : singleRow
            ? { ...s.bar, ...s.barSingleRow }
            : s.bar
      }
      data-two-rows={twoRows || undefined}
    >
      <div style={twoRows ? { ...s.left, ...s.fullRow } : s.left} ref={leftRef}>
        <Logo height={isMobile ? 24 : compact ? 28 : 30} compact={rocket ? 'rocket' : compact} />
        {!compact && <span style={s.divider}>·</span>}
        {lessonLevel && !twoRows && <span style={s.level}>{lessonLevel}</span>}
        {number != null && !twoRows && (
          <span style={s.lessonNumber} data-testid="top-bar-lesson-number">
            Lesson {number}
          </span>
        )}
        <span
          style={{ ...s.title, fontSize: twoRows ? '0.9rem' : isMobile ? '0.8rem' : '0.95rem' }}
          title={lessonTitle}
          data-top-bar-title
        >
          {lessonTitle}
        </span>
        {isSandbox && <span style={s.sandboxBadge}>SANDBOX</span>}
        {!isSandbox &&
          (isMobile || rocket ? (
            statusDot
          ) : (
            <>
              {isSolo === true && (
                <span style={{ ...s.modeBadge, background: '#6b7280' }}>SOLO</span>
              )}
              {isSolo === false && (
                <span style={{ ...s.modeBadge, background: '#22c55e' }}>LIVE</span>
              )}
            </>
          ))}
      </div>
      <div
        style={
          twoRows
            ? { ...s.rightSlot, ...s.secondRow }
            : singleRow
              ? { ...s.rightSlot, ...s.rightSlotSingleRow }
              : s.rightSlot
        }
        ref={rightRef}
        data-top-bar-controls
      >
        {right}
        {displayName &&
          (twoRows ? isSolo === undefined : !isSolo) &&
          (singleRow ? (
            <span style={s.nameChip} title={displayName} data-testid="top-bar-name">
              {displayName}
            </span>
          ) : (
            <span style={{ ...s.name, fontSize: isMobile ? '0.75rem' : '0.9rem' }}>
              {displayName}
            </span>
          ))}
      </div>
    </header>
  )
}

const s = {
  bar: {
    background: 'var(--colour-primary)',
    color: 'var(--colour-text-on-primary)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    padding: '8px 16px',
    minHeight: 52,
    flexShrink: 0,
    gap: 8,
    rowGap: 6,
  },
  barSingleRow: {
    flexWrap: 'nowrap',
    height: 52,
    minHeight: 52,
  },
  barTwoRows: { flexWrap: 'wrap', padding: '6px 12px 8px', rowGap: 6 },
  fullRow: { flex: '1 1 100%', minHeight: 32 },
  // The phone's second row: the controls across the whole width (the student bar never wraps; the
  // presentation window's controls and pinned student name may).
  secondRow: {
    flex: '1 1 100%',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    paddingTop: 6,
    borderTop: '1px solid rgba(255,255,255,0.18)',
  },
  left: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
    overflow: 'hidden',
    flex: '1 1 auto',
  },
  level: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.75rem',
    whiteSpace: 'nowrap',
    background: 'rgba(255,255,255,0.15)',
    color: '#ffffff',
    padding: '2px 8px',
    borderRadius: 4,
    flexShrink: 0,
  },
  lessonNumber: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.75rem',
    whiteSpace: 'nowrap',
    opacity: 0.8,
    flexShrink: 0,
  },
  divider: {
    opacity: 0.4,
    flexShrink: 0,
  },
  title: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.95rem',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    minWidth: 0,
  },
  sandboxBadge: {
    background: 'var(--colour-secondary)',
    color: 'var(--colour-text-on-secondary)',
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.7rem',
    padding: '2px 8px',
    borderRadius: 4,
    letterSpacing: '0.05em',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  modeBadge: {
    color: '#fff',
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.7rem',
    padding: '2px 8px',
    borderRadius: 4,
    letterSpacing: '0.05em',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  rightSlot: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
    minWidth: 0,
    flex: '0 1 auto',
  },
  rightSlotSingleRow: {
    flexWrap: 'nowrap',
    // Take the room the title doesn't need; the task dots inside shrink or scroll first.
    flex: '0 1 auto',
    overflow: 'visible',
  },
  nameChip: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.75rem',
    lineHeight: 1.2,
    padding: '3px 9px',
    borderRadius: 999,
    background: 'rgba(255,255,255,0.16)',
    border: '1px solid rgba(255,255,255,0.28)',
    whiteSpace: 'nowrap',
    maxWidth: 140,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    flexShrink: 0,
  },
  name: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.9rem',
    opacity: 0.9,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: '50%',
    flexShrink: 0,
  },
}
