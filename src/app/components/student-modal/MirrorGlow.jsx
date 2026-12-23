import React, { useEffect } from 'react'
import { CalmKeyRow } from '../../../modules/python/PythonEditor'
import { PYTHON_KEY_ROW, taskKeyCode } from '../../../modules/python/keyRow'
import {
  CONTROL_HIGHLIGHT_REVEAL_EVENT,
  liveControlHighlight,
  resolveHighlightTarget,
} from '../../../shared/controlHighlight'
import StudentMirror from './StudentMirror'
import { useShowUntil } from './useShowUntil'

const KEYS = new Map(PYTHON_KEY_ROW.map((key) => [key.symbol, key]))

/**
 * The Run button or key a tutor's highlight is making glow on this child's screen, as a target
 * (resolveHighlightTarget) or null: for its 20 s, and a Run glow only until they have run.
 */
export function useMirrorGlow(student, session, lessonType) {
  const live = liveControlHighlight(
    student.teacherControlHighlight,
    session?.teacherClassControlHighlight,
    { taskId: session?.currentTaskId ?? null }
  )
  const showing = useShowUntil(live?.endsAt ?? null)
  const target = showing ? resolveHighlightTarget(lessonType, live.target) : null
  if (target?.id === 'run') return student.lastRunAt > live.pushedAt ? null : target
  return target?.revealKey === 'key' ? target : null
}

/** The child's glowing Run, for the empty end of the highlight bar. A picture, not a button. */
export function GhostRun() {
  return (
    <span
      className="btn-primary mirror-glow ghost-run"
      data-testid="ghost-run"
      title="Run is glowing on their screen"
    >
      ▶ Run
    </span>
  )
}

/** The child's touch key row with one key glowing. Whether they are on a tablet is not known. */
export function GhostKeyRow({ task, target }) {
  // Opens "More keys" when the key is behind it, as on the child's screen.
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent(CONTROL_HIGHLIGHT_REVEAL_EVENT, { detail: { target: target.id } })
    )
  }, [target.id])
  return (
    <StudentMirror
      className="ghost-keys"
      data-testid="ghost-keys"
      title="This key is glowing on their screen (tablets only)"
    >
      <CalmKeyRow
        keyCode={taskKeyCode(task)}
        label="Keys on their tablet"
        renderKey={(symbol) => (
          <button
            key={symbol}
            type="button"
            className={symbol === target.option ? 'mirror-glow' : undefined}
            aria-label={KEYS.get(symbol)?.title ?? symbol}
          >
            {KEYS.get(symbol)?.label ?? symbol}
          </button>
        )}
      />
    </StudentMirror>
  )
}
