import { draw } from './draw.js'
import { LOST, NO_PAGE, codeFace, facesOf } from './faces.js'

// The deck itself: what the keys look like now, and what pressing one sends. The plugin (plugin.js)
// and the pretend deck (dev/pretend-deck/) both run this one. A key is
// { id, at: { row, column }, class, recording }: its two jobs (keys.js), wherever he has put it.

export const LOOK_EVERY_MS = 100 // Elgato asks for no more than 10 pictures a second on a key
const HOLD_MS = 500
const ANSWER_MS = 2000
const SAID_MS = 2000

/** Words as lines short enough for a key. */
export const linesOf = (words) => {
  const lines = ['']
  for (const word of words.split(' ')) {
    if (`${lines.at(-1)} ${word}`.length > 12 && lines.at(-1)) lines.push('')
    lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim()
  }
  return lines
}

// Where the deck says what it needs (the link code, OPEN LAUNCHPAD): the middle key of a 15-key
// deck if that is one of ours, or else the first that is.
function noticeKey(keys) {
  const inOrder = [...keys].sort((a, b) => a.at.row - b.at.row || a.at.column - b.at.column)
  return inOrder.find(({ at }) => at.row === 1 && at.column === 2) ?? inOrder[0]
}

/** `press({ id, tab, do, seen })` sends a press, and rejects if it could not (link.js). */
export function createDeck({ press }) {
  let link = null // what link.js says to show
  let offset = 0
  let pressed = null // { key, at, face, tab }: what was on the key when the finger went down
  let waiting = null // { id, tab, key, until }
  let said = null // { key, lines, until }

  // The page used last, as [tab id, summary].
  const page = () =>
    Object.entries(link?.tabs ?? {}).sort(([, a], [, b]) => b.usedAt - a.usedAt)[0] ?? [null, null]

  // What a key shows, as a function of the key.
  function facesNow(keys, now) {
    const [, entry] = page()
    if (entry) {
      const faces = facesOf(entry, now + offset)
      return (key) => faces[key[entry.kind]] ?? null
    }
    const place = noticeKey(keys)
    const notice = link && (link.lost ? LOST : link.code ? codeFace(link.code) : NO_PAGE)
    return (key) => (key === place ? notice : null)
  }
  function say(key, words, now) {
    said = { key, lines: linesOf(words), until: now + SAID_MS }
  }

  function send({ key, tab }, command, now) {
    const id = crypto.randomUUID()
    waiting = { id, tab, key, until: now + ANSWER_MS }
    press({ id, tab, ...command }).catch(() => {
      if (waiting?.id !== id || !link?.tabs?.[tab]) return
      waiting = null
      say(key, 'NOT SENT', Date.now())
    })
  }

  // LaunchPad's answer to the last press, or that there was none.
  function hear(now) {
    if (said && now > said.until) said = null
    if (!waiting) return
    const { id, tab, key, until } = waiting
    const entry = link?.tabs?.[tab]
    if (entry?.last?.id === id) {
      if (entry.last.say) say(key, entry.last.say, now)
    } else if (entry && now > until) say(key, 'NO ANSWER', now)
    else if (entry) return
    waiting = null // also when the page has gone (STOP does that): the keys show it
  }

  return {
    /** What link.js says to show, and server time minus this computer's. */
    show(next, serverOffset) {
      link = next
      offset = serverOffset
      if (!link?.tabs) said = null
    },
    down(key, now = Date.now()) {
      pressed = { key: key.id, at: now, face: facesNow([], now)(key), tab: page()[0] }
    },
    up({ id }, now = Date.now()) {
      if (pressed?.key !== id) return
      if (pressed.face?.tap) send(pressed, pressed.face.tap, now)
      pressed = null
    },
    /** The finger slid off, or the key has gone. */
    cancel({ id }) {
      if (pressed?.key === id) pressed = null
    },
    /**
     * Each key's picture now, null for a dark one. It is what sends a hold once held long enough:
     * call it often.
     */
    look(keys, now = Date.now()) {
      const held = pressed?.face?.hold ? Math.min(1, (now - pressed.at) / HOLD_MS) : 0
      if (held === 1) {
        send(pressed, pressed.face.hold, now)
        pressed = null
      }
      hear(now)
      const faceOf = facesNow(keys, now)
      return keys.map((key) => {
        const face = faceOf(key)
        const words = said?.key === key.id ? said.lines : null
        if (!face && !words) return null
        return draw(face, { held: pressed?.key === key.id ? held : 0, said: words })
      })
    },
  }
}
