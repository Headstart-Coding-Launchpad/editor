import { LATE_MS, SERVER_TIME } from './database.js'

// Whose deck this is, and what LaunchPad says to show on it (docs/architecture/stream-deck.md).

const CODE_MS = 4.5 * 60_000 // a new code before the 5 minutes the rules give one are up
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no I, O, 0 or 1
const LOST_MS = 10_000 // this long with a line down and the keys are cleared, names and all
const RETRY_MS = 500
const RETRY_MOST_MS = 10_000

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function newCode() {
  const letters = Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => LETTERS[n % 32])
  return `${letters.slice(0, 4).join('')}-${letters.slice(4).join('')}`
}

/**
 * Keeps the deck linked for as long as it runs. `show` hears what the keys are for: null (nothing
 * yet), `{ code }` to type into LaunchPad, `{ tabs }` (every open page's summary, by id), or
 * `{ lost: true }`. `tutor` is who linked it last time, and `remember(uid)` keeps that. `trouble`
 * hears each reason a line is down.
 */
export function createLink(database, { tutor, remember, show, trouble = () => {} }) {
  let now = null
  let clearing = null
  const down = new Set() // the lines that have dropped

  function start() {
    down.clear()
    clearTimeout(clearing)
    clearing = null
    show((now = null))
  }
  function heard(line) {
    down.delete(line)
    if (down.size) return
    clearTimeout(clearing)
    clearing = null
    show(now)
  }
  function lost(line) {
    down.add(line)
    clearing ??= setTimeout(show, LOST_MS, { lost: true })
  }

  // Listens until `signal`, again and again if need be. Being refused is one more reason to try
  // again: linking takes a moment, and only `paired` going says a deck was unlinked. Gives up once
  // the line has been down for `patience`.
  async function follow(line, pathFor, signal, seen, patience = Infinity) {
    let wait = RETRY_MS
    let downSince = null
    while (!signal.aborted && !(downSince && Date.now() - downSince >= patience)) {
      try {
        for await (const value of database.listen(pathFor, signal)) {
          wait = RETRY_MS
          downSince = null
          seen(value)
          if (signal.aborted) return
          heard(line)
        }
      } catch (err) {
        if (!signal.aborted) trouble(err)
      }
      if (signal.aborted) return
      lost(line)
      downSince ??= Date.now()
      await pause(wait)
      wait = Math.min(wait * 2, RETRY_MOST_MS)
    }
  }

  // The code on the keys, a new one before it runs out, until a tutor's name is on it.
  async function pair() {
    for (;;) {
      const code = newCode()
      const place = `deckPairing/${code}`
      try {
        await database.write(place, { deckUid: await database.uid(), createdAt: SERVER_TIME })
      } catch (err) {
        trouble(err)
        lost('code')
        await pause(RETRY_MOST_MS / 2)
        continue
      }
      now = { code }
      let owner = null
      const over = new AbortController()
      const timer = setTimeout(() => over.abort(), CODE_MS)
      const seen = (shown) => {
        owner = shown?.ownerUid
        if (owner) over.abort()
      }
      await follow('code', () => place, over.signal, seen, LOST_MS)
      clearTimeout(timer)
      // It may have been claimed without the line saying so: look once before giving it up.
      if (!owner)
        owner = await database.read(place).then(
          (shown) => shown?.ownerUid,
          () => null
        )
      database.write(place, null).catch(() => {}) // it runs out by itself
      if (owner) return owner
    }
  }

  async function followTutor() {
    const unlinked = new AbortController()
    const paired = (uid) => `decks/${tutor}/paired/${uid}`
    const tabs = () => `decks/${tutor}/tabs`
    await Promise.all([
      follow('paired', paired, unlinked.signal, (link) => {
        if (link === null) unlinked.abort()
      }),
      follow('tabs', tabs, unlinked.signal, (open) => {
        now = { tabs: open ?? {} }
      }),
    ])
  }

  return {
    async run() {
      for (;;) {
        start()
        if (tutor) {
          await followTutor()
          tutor = null
        } else tutor = await pair()
        await remember(tutor)
      }
    },
    /**
     * Sends a press: { id, tab, do, seen }. Throws if it did not get there. LaunchPad times it from
     * when it arrives, so one that cannot arrive in time of the finger is not sent at all.
     */
    async press({ id, ...command }) {
      const by = Date.now() + LATE_MS
      const from = await database.uid()
      const place = `decks/${tutor}/commands/${id}`
      await database.write(place, { from, at: SERVER_TIME, ...command }, by)
    },
  }
}
