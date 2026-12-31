import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db } from '../../shared/firebase'
import { deckPath } from './deckData'

/**
 * The tutor's linked Stream Deck, `{ names }` (false: no first names on its keys), or null: none is
 * linked, it is not known yet, or this account may not have one. `uid` null looks nothing up.
 */
export function useDeckLink(uid) {
  const [linked, setLinked] = useState(false)
  const [names, setNames] = useState(null)
  useEffect(() => {
    if (!uid) return undefined
    const stops = [
      onValue(
        ref(db, deckPath(uid, 'paired')),
        (snap) => setLinked(snap.exists()),
        () => setLinked(false)
      ),
      onValue(
        ref(db, deckPath(uid, 'names')),
        (snap) => setNames(snap.val() !== false),
        () => setNames(false)
      ),
    ]
    return () => {
      stops.forEach((stop) => stop())
      setLinked(false)
      setNames(null)
    }
  }, [uid])
  return linked && names != null ? { names } : null
}
