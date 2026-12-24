import React, { useLayoutEffect, useRef } from 'react'
import { useIsMobile } from '../../shared/useIsMobile'
import { usePassMoment } from '../../shared/motion'
import { makeCompletionPseudoTask } from '../../shared/taskUtils'

// The solo nav's tasks (StudentView). Solo only, the completion pseudo-task is appended once the
// student has reached the last real task, so Next can step past it (a live session ends when the
// tutor ends it). `index` points at that pseudo entry while the completion screen shows;
// `displayTotal` keeps "Task X of Y" on the real count until then; `nextId` is where Next goes.
export function soloNavTasks({ flatTasks, currentIndex, isSolo, onCompletionScreen }) {
  const pseudo =
    isSolo && (currentIndex === flatTasks.length - 1 || onCompletionScreen)
      ? makeCompletionPseudoTask()
      : null
  const tasks = [...flatTasks, ...(pseudo ? [pseudo] : [])]
  const index = onCompletionScreen ? tasks.length - 1 : currentIndex
  const displayTotal = tasks.length - (pseudo && !onCompletionScreen ? 1 : 0)
  return { tasks, index, displayTotal, nextId: tasks[index + 1]?.id }
}

export default function SoloNav({
  flatTasks,
  currentIndex,
  cs,
  canNavigateNextSolo,
  onNavigate,
  compact = false,
  // Total shown in the "Task X of Y" label, when it must differ from flatTasks.length
  // (e.g. the lesson-complete pseudo-task inflates flatTasks by one only once it's
  // actually reachable, but the label should still read the real task count until then).
  displayTotal = flatTasks.length,
  lockedTitle = 'Pass the completion check before moving on', // Next's title while it is locked
}) {
  const isMobile = useIsMobile()
  // A tablet's one-row top bar shortens Previous to "‹" so the task circles fit (sketch, 3 Dec 2026).
  const shortPrev = useIsMobile(900) && compact && !isMobile
  // On a phone the top bar's second row starts with ‹, "N of M" and › (44px targets).
  const arrows = isMobile && compact
  const navStyle = compact ? s.soloNavCompact : s.soloNav
  const btnStyle = compact ? { ...s.soloNavBtnCompact, ...(arrows ? s.arrow : null) } : s.soloNavBtn
  const labelStyle = compact
    ? { ...s.soloNavLabelCompact, ...(isMobile ? { minWidth: 0 } : {}) }
    : s.soloNavLabel
  const hasNextTask = currentIndex < flatTasks.length - 1
  const nextSuccess = !!cs.checkPassed && hasNextTask
  // Counts passes the student watched on this task (0 on arrival at an already-passed task or
  // a reload). Keying the button by it restarts the one-shot spin; the success look is static.
  const passMoment = usePassMoment(!!cs.checkPassed, flatTasks[currentIndex]?.id)
  const nextSpin = nextSuccess && passMoment > 0
  const nextRef = useRef(null)

  // Restart the spin in place (not by remounting, which would drop keyboard focus): take the
  // class off, force a reflow, put it back.
  useLayoutEffect(() => {
    const el = nextRef.current
    if (!el) return
    el.classList.remove('motion-spin-once')
    if (!nextSpin) return
    void el.offsetWidth
    el.classList.add('motion-spin-once')
  }, [nextSpin, passMoment])

  return (
    // A clicked button lets go of focus, or the next Space (a Scratch key) presses it again.
    <div style={navStyle} onClick={(e) => e.detail && e.target.closest('button')?.blur()}>
      {!cs.inPersonalSandbox && (
        <button
          className={compact ? 'btn-secondary tap-44' : 'btn-secondary'}
          style={btnStyle}
          disabled={currentIndex <= 0}
          onClick={() => onNavigate(flatTasks[currentIndex - 1]?.id)}
          aria-label={shortPrev || arrows ? 'Previous' : undefined}
          title={shortPrev || arrows ? 'Previous task' : undefined}
        >
          {shortPrev || arrows ? '‹' : 'Previous'}
        </button>
      )}
      {cs.inPersonalSandbox ? (
        <span style={labelStyle}>{isMobile ? 'Sandbox' : 'Personal Sandbox'}</span>
      ) : (
        // In the top bar both forms render; index.css shows "5/11" under 900px wide only while the
        // dots are windowed or scrolling (they did not all fit), so a short lesson keeps the words.
        <span style={labelStyle} className="solo-nav__label">
          {isMobile && !compact ? (
            `${currentIndex + 1}/${displayTotal}`
          ) : (
            <>
              <span className="solo-nav__long">{`${arrows ? '' : 'Task '}${currentIndex + 1} of ${displayTotal}`}</span>
              {compact && (
                <span className="solo-nav__short">{`${currentIndex + 1}/${displayTotal}`}</span>
              )}
            </>
          )}
        </span>
      )}
      {!cs.inPersonalSandbox && (
        <button
          ref={nextRef}
          className={`btn-secondary${nextSuccess ? ' btn-next-success' : ''}${compact ? ' tap-44' : ''}`}
          style={{
            ...btnStyle,
            ...(!compact && canNavigateNextSolo && hasNextTask
              ? { fontSize: 18, padding: '14px 36px' }
              : {}),
          }}
          disabled={!hasNextTask || !canNavigateNextSolo}
          onClick={() => onNavigate(flatTasks[currentIndex + 1]?.id)}
          title={canNavigateNextSolo ? 'Next task' : lockedTitle}
          aria-label={arrows ? 'Next' : undefined}
        >
          {arrows ? '›' : 'Next'}
        </button>
      )}
    </div>
  )
}

const s = {
  soloNav: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '12px 16px 16px',
    borderTop: '2px solid #e5e7eb',
    background: '#f5f5f5',
    flexShrink: 0,
  },
  soloNavCompact: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  arrow: { minWidth: 44, minHeight: 44, padding: '0 8px', fontSize: 20 },
  soloNavBtn: {
    fontSize: 16,
    padding: '12px 28px',
    fontWeight: 600,
  },
  soloNavBtnCompact: {
    fontSize: 12,
    padding: '6px 10px',
    fontWeight: 700,
    lineHeight: 1.1,
    minHeight: 30,
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  soloNavLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'var(--font-body)',
    fontSize: '1rem',
    fontWeight: 600,
    color: 'var(--colour-text)',
  },
  soloNavLabelCompact: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    fontWeight: 700,
    color: '#fff',
    opacity: 0.9,
    whiteSpace: 'nowrap',
    minWidth: 70,
    textAlign: 'center',
  },
}
