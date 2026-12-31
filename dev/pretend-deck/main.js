import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth'
import {
  connectDatabaseEmulator,
  getDatabase,
  onValue,
  push,
  ref,
  serverTimestamp,
} from 'firebase/database'
import { deckPath } from '../../src/app/deck/deckData'
import { draw } from './draw'
import { facesOf } from './faces'

// A pretend Stream Deck for the class test (`npm run test:class`, e2e/class/deck.class.js): what the
// real plugin will do, with its own sign-in, through the same database paths and rules. It is not
// part of the build (vite.config.js builds index.html only), and works on the emulators only.
// Open it as /dev/pretend-deck/?tutor=<uid>; `window.deckUid` is what the tutor links.

const env = import.meta.env
if (!env.VITE_FIREBASE_EMULATORS || !env.VITE_FIREBASE_PROJECT_ID?.startsWith('demo-'))
  throw new Error('The pretend deck needs the emulators (npm run test:class).')

const HOLD_MS = 500
const ANSWER_MS = 2000
const SAID_MS = 2000

const app = initializeApp(
  {
    apiKey: env.VITE_FIREBASE_API_KEY,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  },
  'pretend-deck'
)
const auth = getAuth(app)
const db = getDatabase(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectDatabaseEmulator(db, '127.0.0.1', 9000)

const tutor = new URLSearchParams(location.search).get('tutor')
let entry = null // the page used last, as { id, ...summary }
let offset = 0
let faces = []
let pressed = null // { index, at }
let waiting = null // { id, index, until }
let said = null // { index, lines, until }

const twoLines = (words) => {
  const all = words.split(' ')
  const lines = ['']
  for (const word of all) {
    if (`${lines.at(-1)} ${word}`.length > 12 && lines.at(-1)) lines.push('')
    lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim()
  }
  return lines
}
const say = (index, words) =>
  (said = { index, lines: twoLines(words), until: Date.now() + SAID_MS })

const keys = Array.from({ length: 15 }, (_, index) => {
  const key = document.createElement('button')
  key.addEventListener('pointerdown', () => (pressed = { index, at: Date.now() }))
  key.addEventListener('pointerup', () => {
    if (pressed?.index !== index) return
    const face = faces[index]
    if (face?.tap) send(index, face.tap)
    pressed = null
  })
  key.addEventListener('pointerleave', () => (pressed = null))
  return document.getElementById('deck').appendChild(key)
})

async function send(index, press) {
  const command = push(ref(db, deckPath(tutor, 'commands')), {
    from: auth.currentUser.uid,
    tab: entry.id,
    at: serverTimestamp(),
    ...press,
  })
  waiting = { id: command.key, index, until: Date.now() + ANSWER_MS }
  await command.catch(() => say(index, 'NOT LINKED'))
}

function show() {
  const now = Date.now()
  faces = facesOf(entry, now + offset)
  const holding = pressed && faces[pressed.index]?.hold
  const held = holding ? Math.min(1, (now - pressed.at) / HOLD_MS) : 0
  if (held === 1) {
    send(pressed.index, holding)
    pressed = null
  }
  if (waiting && entry?.last?.id === waiting.id) {
    if (entry.last.say) say(waiting.index, entry.last.say)
    waiting = null
  } else if (waiting && now > waiting.until) {
    say(waiting.index, 'NO ANSWER')
    waiting = null
  }
  if (said && now > said.until) said = null
  keys.forEach((key, index) => {
    const face = faces[index]
    const words = said?.index === index ? said.lines : null
    const picture = draw(face, { held: pressed?.index === index ? held : 0, said: words })
    const label = (words ?? face?.lines.map(([line]) => line) ?? []).join(' ')
    if (key.dataset.picture === picture) return
    key.dataset.picture = picture
    key.innerHTML = picture
    key.setAttribute('aria-label', label)
  })
}

const { user } = await signInAnonymously(auth)
window.deckUid = user.uid
onValue(ref(db, '.info/serverTimeOffset'), (snap) => (offset = snap.val() ?? 0))
// Not linked yet is a refusal, and a refused listener is over: ask again.
const listen = () =>
  onValue(
    ref(db, deckPath(tutor, 'tabs')),
    (snap) => {
      const tabs = Object.entries(snap.val() ?? {}).map(([id, tab]) => ({ id, ...tab }))
      entry = tabs.sort((a, b) => b.usedAt - a.usedAt)[0] ?? null
    },
    () => {
      entry = null
      setTimeout(listen, 500)
    }
  )
listen()
setInterval(show, 50)
