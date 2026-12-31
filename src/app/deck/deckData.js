// A tutor's Stream Deck (docs/architecture/stream-deck.md). LaunchPad and the deck meet only in the
// Realtime Database, under the tutor's own uid. No surname, child id, code or reason goes there.
//
//   decks/{tutorUid}/paired/{deckUid}   which decks are linked; none: nothing here is ever written
//   decks/{tutorUid}/names              false = no first names on the keys
//   decks/{tutorUid}/tabs/{tabId}       what the keys show, one entry per open class or recording
//   decks/{tutorUid}/commands/{id}      a key press: { from, tab, do, seen, at }
export const deckPath = (uid, ...rest) => ['decks', uid, ...rest].join('/')

export const NAME_MAX = 30 // characters, as in database.rules.json
export const TITLE_MAX = 40

export const LATE_MS = 3000 // a press this old is dropped
export const LEFT_BEHIND_MS = 6 * 60 * 60 * 1000 // an entry this old is a dead tab's

/** What a press came to: `say` is for the key, in capitals, and empty when there is nothing to say. */
export const done = (say = '') => ({ ok: true, say })
export const no = (say = '') => ({ ok: false, say })
export const NOT_NOW = no('NOT NOW')
export const FAILED = no('DID NOT WORK')
