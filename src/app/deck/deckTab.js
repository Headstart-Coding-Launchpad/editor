import {
  get,
  goOffline,
  goOnline,
  onChildAdded,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
} from 'firebase/database'
import { auth, db } from '../../shared/firebase'
import { LATE_MS, LEFT_BEHIND_MS, deckPath, no } from './deckData'

const WRITE_EVERY_MS = 500
const DRIFT_MS = 250 // the server clock moving by less than this is not worth a write
const SIGNED_OUT_MS = 1500 // longer than a sign-in that only blinks (AuthContext)
const OTHERS_MS = 60_000 // a press nobody took this long: its tab is dead

const quietly = (promise, what) =>
  Promise.resolve(promise).catch((err) => console.warn(`[deck] could not ${what}`, err))
const holdsName = (entry) => !!(entry?.needs || entry?.badge)

/**
 * This tab's entry under decks/{uid}/tabs, and the presses meant for it. `show(summary)` writes what
 * changed, at most twice a second; a name being taken away never waits. Nothing is written until
 * Firebase holds a standing order to delete the entry when this tab's connection drops, however it
 * drops. `run({ do, seen })` answers a press; `onOffset` hears server time minus this computer's.
 */
export function createDeckTab({ uid, run, onOffset }) {
  const id = `t${Math.random().toString(36).slice(2, 12)}`
  const tabRef = ref(db, deckPath(uid, 'tabs', id))
  let wanted = null
  let last = null // the answer to the last press
  let used = Date.now()
  let offset = 0
  let armed = false
  let connection = 0
  let swept = false
  let writing = false
  let written = null // what is there, as { entry, text }
  let wroteAt = 0
  let timer = null
  let closed = false

  function write() {
    timer = null
    if (closed || !armed || !wanted) return
    const entry = { ...wanted, usedAt: used + offset, ...(last && { last }) }
    const text = JSON.stringify(entry)
    if (text === written?.text) return
    const wait = wroteAt + WRITE_EVERY_MS - Date.now()
    if (wait > 0 && !(holdsName(written?.entry) && !holdsName(entry))) {
      timer = setTimeout(write, wait)
      return
    }
    written = { entry, text }
    wroteAt = Date.now()
    writing = true
    quietly(set(tabRef, entry), 'show the keys').finally(() => (writing = false))
  }
  function plan() {
    clearTimeout(timer)
    write()
  }

  async function arm() {
    const mine = (connection += 1)
    try {
      await onDisconnect(tabRef).remove()
    } catch (err) {
      console.warn('[deck] could not arm the clean-up, so the keys stay dark', err)
      return
    }
    if (closed || mine !== connection) return
    armed = true
    plan()
    if (swept) return
    swept = true
    quietly(sweep(), 'clear old entries')
  }

  // What a tab left behind some other day (a clean-up that never ran).
  async function sweep() {
    const tabs = (await get(ref(db, deckPath(uid, 'tabs')))).val() ?? {}
    const old = Date.now() + offset - LEFT_BEHIND_MS
    const dead = Object.keys(tabs).filter((key) => key !== id && !(tabs[key]?.usedAt > old))
    await Promise.all(dead.map((key) => remove(ref(db, deckPath(uid, 'tabs', key)))))
  }

  async function pressed(snap) {
    const command = snap.val()
    const age = Date.now() + offset - command.at
    const mine = command.tab === id
    if (mine || age > OTHERS_MS) quietly(remove(snap.ref), 'clear a press')
    if (!mine) return
    const { do: what, seen } = command
    const answer = age > LATE_MS ? no('TOO LATE') : await run({ do: what, seen })
    last = { id: snap.key, ...answer }
    plan()
  }

  function usedNow() {
    used = Date.now()
    plan()
  }

  window.addEventListener('focus', usedNow)
  const stops = [
    () => window.removeEventListener('focus', usedNow),
    onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      const next = Math.round(Number(snap.val()) || 0)
      if (Math.abs(next - offset) < DRIFT_MS) return
      offset = next
      onOffset?.(offset)
      plan()
    }),
    onValue(ref(db, '.info/connected'), (snap) => {
      armed = false
      written = null
      connection += 1
      if (snap.val() === true) arm()
    }),
    // An older connection of this tab's timing out takes the entry away: put it back.
    onValue(tabRef, (snap) => {
      if (snap.exists() || !written || writing) return
      written = null
      plan()
    }),
    onChildAdded(ref(db, deckPath(uid, 'commands')), pressed),
  ]

  return {
    id,
    used: usedNow,
    show(summary) {
      wanted = summary
      plan()
    },
    /** Deletes the entry. If signing out came first, dropping the connection makes Firebase do it. */
    close() {
      if (closed) return
      closed = true
      clearTimeout(timer)
      stops.forEach((stop) => stop())
      remove(tabRef).then(
        () => quietly(onDisconnect(tabRef).cancel(), 'stand down the clean-up'),
        () =>
          setTimeout(() => {
            if (auth.currentUser) return
            goOffline(db)
            goOnline(db)
          }, SIGNED_OUT_MS)
      )
    },
  }
}
