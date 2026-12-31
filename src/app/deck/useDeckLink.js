import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db } from '../../shared/firebase'
import { deckPath } from './deckData'

/**
 * The tutor's linked Stream Deck, `{ names, decks }` (`names` false: no first names on its keys;
 * `decks` as stored, by deck uid). null: none is linked, or this account may not have one.
 * undefined: not known yet. `uid` null looks nothing up.
 */
export function useDeckLink(uid) {
  const [decks, setDecks] = useState()
  const [names, setNames] = useState()
  useEffect(() => {
    if (!uid) return undefined
    const stops = [
      onValue(
        ref(db, deckPath(uid, 'paired')),
        (snap) => setDecks(snap.val()),
        () => setDecks(null)
      ),
      onValue(
        ref(db, deckPath(uid, 'names')),
        (snap) => setNames(snap.val() !== false),
        () => setNames(false)
      ),
    ]
    return () => {
      stops.forEach((stop) => stop())
      setDecks(undefined)
      setNames(undefined)
    }
  }, [uid])
  if (decks === undefined || names === undefined) return undefined
  return decks && { names, decks }
}
