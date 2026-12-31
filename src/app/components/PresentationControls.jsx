import { usePresentationDeck } from '../deck/presentationLink'
import { FAILED, NOT_NOW, done, no } from '../deck/deckData'
import PresentationDrawButton from '../liveInk/PresentationDrawButton'
import { ClassCodeChip } from './roblox/ClassCode'
import ClassCountdownPill from './ClassCountdownPill'

/**
 * The presentation window's bar: countdown, Prev / Next, Go Live and the drawing tools. The Stream
 * Deck's keys press the same Prev, Next and Go Live from here (deck/presentationLink.js), because
 * only this window has the work a Go Live shows.
 */
export default function PresentationControls({
  sessionKey,
  classCode, // a Roblox class only
  countdown,
  serverTimeOffset,
  tasks,
  taskId,
  nextTaskId, // null: nowhere to go
  onGoTo, // resolves whether the class moved
  live,
  onToggleLive,
}) {
  const at = tasks.findIndex((t) => t.id === taskId)
  const backTaskId = tasks[at - 1]?.id ?? null

  usePresentationDeck(sessionKey, async (press) => {
    if (String(press.taskId) !== String(taskId)) return no('CLASS HAS MOVED')
    if (press.do === 'live.start') {
      if (!live) await onToggleLive()
      return done()
    }
    const to = press.do === 'task.next' ? nextTaskId : backTaskId
    if (to == null) return NOT_NOW
    return (await onGoTo(to)) ? done() : FAILED
  })

  return (
    <div style={s.bar} className="presentation-controls">
      <ClassCodeChip code={classCode} />
      <ClassCountdownPill
        countdown={countdown}
        serverTimeOffset={serverTimeOffset}
        variant="presentation"
        hideWhenExpired
      />
      <button
        className="btn-ghost presentation-header-btn"
        style={s.btn}
        disabled={backTaskId == null}
        onClick={() => onGoTo(backTaskId)}
        aria-label="Previous"
        title="Previous task"
      >
        ‹ Prev
      </button>
      <span style={s.place}>
        Task {at + 1} / {tasks.length}
      </span>
      <button
        className="btn-ghost presentation-header-btn"
        style={s.btn}
        disabled={nextTaskId == null}
        onClick={() => onGoTo(nextTaskId)}
        aria-label="Next"
        title="Next task"
      >
        Next ›
      </button>
      <button
        className={`${live ? 'btn-danger' : 'btn-primary'} presentation-header-btn`}
        style={s.btn}
        onClick={onToggleLive}
        aria-label={live ? 'Stop Live to Students' : 'Go Live to Students'}
        title={live ? 'Stop Live to Students' : 'Go Live to Students'}
      >
        {live ? '■ Stop Live' : '📡 Go Live'}
      </button>
      {/* The Pointer / Ink / Highlight toolbar opens from here (closed by default). The
          Explainer / Both / Code layout switch is gone from this bar (calm presenter, sketch
          v2): Go Live uses PRESENTER_LAYOUT ('both'). */}
      <PresentationDrawButton className="btn-ghost presentation-header-btn" style={s.btn} />
    </div>
  )
}

const s = {
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    justifyContent: 'flex-end',
    minWidth: 0,
  },
  btn: {
    fontSize: 13,
    padding: '5px 10px',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  place: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: 13,
    color: '#fff',
    opacity: 0.9,
    minWidth: 72,
    textAlign: 'center',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
}
