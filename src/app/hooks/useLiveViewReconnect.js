import { useEffect, useRef, useState } from 'react'
import { onDisconnect, ref, runTransaction } from 'firebase/database'
import { db } from '../../shared/firebase'
import { useLatestRef } from './useLatestRef'

// The server can clear a dead connection's view well after the new one is up.
const GRACE_MS = 60000
const RETRY_MS = 2000
const MAX_TRIES = 3

/** Take the live view back only if it is empty or still this student's; re-arm the clear. */
export async function restoreLiveView(sessionKey, anonymousId) {
  const viewRef = ref(db, `sessions/${sessionKey}/activeStudentView`)
  const { snapshot } = await runTransaction(
    viewRef,
    (current) => (current == null || current === anonymousId ? anonymousId : undefined),
    { applyLocally: false }
  )
  if (snapshot.val() === anonymousId) onDisconnect(viewRef).set(null)
}

/**
 * The server clears activeStudentView when the tutor's connection drops (onDisconnect). If the
 * open card held the view at the drop, set it again after the reconnect, also if that clear lands
 * late, until the view has stayed back for GRACE_MS. Never over another window's view, or into an
 * ended or restarted session. `cardId` is null once the student is gone.
 * Returns [held, endRestore]: held while a drop leaves the open card's student not mirroring, so
 * Edit must wait; endRestore() is for the tutor's own Stop Live, which must not be undone.
 */
export function useLiveViewReconnect({ cardId, session, connected, restore }) {
  const { activeStudentView: view, state, createdAt } = session ?? {}
  const liveRef = useRef(null) // the card last seen as the live view while connected
  const dropRef = useRef(null) // { cardId, createdAt, canRestore, tries }
  const [retry, setRetry] = useState(0)
  const restoreRef = useLatestRef(restore)
  useEffect(() => {
    if (dropRef.current?.cardId !== cardId) dropRef.current = null
    const drop = dropRef.current
    if (drop && (drop.createdAt !== createdAt || state === 'ended')) drop.canRestore = false
    const live = !!cardId && view === cardId
    if (connected === false) {
      const canRestore = liveRef.current === cardId
      if (cardId && !drop) dropRef.current = { cardId, createdAt, canRestore, tries: 0 }
      return
    }
    if (connected) liveRef.current = live ? cardId : null
    if (!drop) return
    if (live) {
      // Live again, so a second drop may restore too, whatever the first one recorded.
      if (state !== 'ended') Object.assign(drop, { createdAt, canRestore: true, tries: 0 })
      const timer = setTimeout(() => (dropRef.current = null), GRACE_MS)
      return () => clearTimeout(timer)
    }
    if (view != null) drop.canRestore = false // another window has it now
    if (!drop.canRestore) return
    // Closing the card writes null, which cancels (rejects) a restore still in flight.
    restoreRef.current?.(cardId)?.catch?.((error) => {
      console.warn('Could not restore the live view', error)
      if (++drop.tries < MAX_TRIES) setTimeout(() => setRetry((n) => n + 1), RETRY_MS)
    })
  }, [cardId, view, state, createdAt, connected, retry, restoreRef])
  const held = connected === false || (dropRef.current?.cardId === cardId && view !== cardId)
  const endRestore = () => {
    dropRef.current = liveRef.current = null
  }
  return [!!restore && !!cardId && held, endRestore]
}
