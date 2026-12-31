import { get, ref, serverTimestamp, set, update } from 'firebase/database'
import { db } from '../../shared/firebase'
import { deckPath } from './deckData'

/**
 * Links the deck showing this code to the tutor. False: no deck shows it, or not for the last 5
 * minutes (the rules decide). Throws when it could not ask.
 */
export async function linkDeck(uid, code) {
  const shown = `deckPairing/${code}`
  const deck = (await get(ref(db, shown))).val()
  if (!deck) return false
  try {
    // Both or neither: the deck is linked by the time it reads whose it is.
    await update(ref(db), {
      [`${shown}/ownerUid`]: uid,
      [deckPath(uid, 'paired', deck.deckUid)]: {
        label: 'Stream Deck',
        pairedAt: serverTimestamp(),
      },
    })
  } catch (err) {
    if (err.code === 'PERMISSION_DENIED') return false
    throw err
  }
  return true
}

/** Every deck of theirs: its keys go dark, and it asks for a new code. */
export const unlinkDecks = (uid, decks) =>
  update(
    ref(db, deckPath(uid, 'paired')),
    Object.fromEntries(Object.keys(decks).map((id) => [id, null]))
  )

export const setNamesOnKeys = (uid, on) => set(ref(db, deckPath(uid, 'names')), on)
