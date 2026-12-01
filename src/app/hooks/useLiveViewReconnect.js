import { useEffect, useRef } from 'react'
import { useLatestRef } from './useLatestRef'

/**
 * The server clears activeStudentView when the tutor's connection drops (onDisconnect). While the
 * same card stays open, set it again after the reconnect, also if that clear lands late.
 * Returns true while the open card's student is not mirroring live, so Edit must wait.
 */
export function useLiveViewReconnect({ cardId, view, connected, restore }) {
  const droppedRef = useRef(null) // the card that was open during a drop
  const restoreRef = useLatestRef(restore)
  useEffect(() => {
    if (connected === false) droppedRef.current = cardId
    else if (droppedRef.current !== cardId) droppedRef.current = null
    // Only an empty (or still our own) view: never take it from another window.
    else if (cardId && (view == null || view === cardId))
      restoreRef.current?.(cardId)?.catch?.(() => {}) // closing the card cancels it
  }, [cardId, view, connected, restoreRef])
  return !!restore && !!cardId && (connected === false || view !== cardId)
}
