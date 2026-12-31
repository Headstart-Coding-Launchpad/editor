import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth'
import {
  connectDatabaseEmulator,
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  serverTimestamp,
  set,
} from 'firebase/database'
import { deckPath } from '../../src/app/deck/deckData'
import { draw } from './draw'
import { codeFaces, facesOf } from './faces'

// A pretend Stream Deck for the class test (`npm run test:class`, e2e/class/deck.class.js): what the
// real plugin will do, with its own sign-in, through the same database paths and rules. It is not
// part of the build (vite.config.js builds index.html only), and works on the emulators only.
// Opened as /dev/pretend-deck/ it shows a code to type into Admin > Accounts, as the real one will.
// With ?tutor=<uid> it skips that, and the test links `window.deckUid` itself.

const env = import.meta.env
if (!env.VITE_FIREBASE_EMULATORS || !env.VITE_FIREBASE_PROJECT_ID?.startsWith('demo-'))
  throw new Error('The pretend deck needs the emulators (npm run test:class).')

const HOLD_MS = 500
const ANSWER_MS = 2000
const SAID_MS = 2000
const CODE_MS = 4.5 * 60_000 // a new code before the 5 minutes the rules give one are up
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no I, O, 0 or 1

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

let tutor = new URLSearchParams(location.search).get('tutor')
let code = null // shown until a tutor has typed it in
let tabs = {} // every open page's summary, by id
let entry = null // the page used last, as { id, ...summary }
let offset = 0
let faces = []
let pressed = null // { index, at }
let waiting = null // { id, tab, index, until }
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
  waiting = { id: command.key, tab: entry.id, index, until: Date.now() + ANSWER_MS }
  await command.catch(() => say(index, 'NOT LINKED'))
}

function show() {
  const now = Date.now()
  faces = code ? codeFaces(code) : facesOf(entry, now + offset)
  const holding = pressed && faces[pressed.index]?.hold
  const held = holding ? Math.min(1, (now - pressed.at) / HOLD_MS) : 0
  if (held === 1) {
    send(pressed.index, holding)
    pressed = null
  }
  const page = waiting && tabs[waiting.tab]
  if (waiting && !page) {
    waiting = null // the page has gone (STOP does that), and the keys show it: that is the answer
  } else if (waiting && page.last?.id === waiting.id) {
    if (page.last.say) say(waiting.index, page.last.say)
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
// Not linked yet is a refusal, and a refused listener is over: ask again while this is the tutor.
function listen(uid) {
  if (uid !== tutor) return
  onValue(
    ref(db, deckPath(uid, 'tabs')),
    (snap) => {
      tabs = snap.val() ?? {}
      const newest = Object.entries(tabs).sort(([, a], [, b]) => b.usedAt - a.usedAt)[0]
      entry = newest ? { id: newest[0], ...newest[1] } : null
    },
    () => {
      tabs = {}
      entry = null
      setTimeout(listen, 500, uid)
    }
  )
}

// Linking: the code on the keys, a new one before it runs out, until a tutor's name is on it. Then
// that tutor's until they unlink it, when it asks again.
async function askForLink() {
  tutor = null
  const letters = [...crypto.getRandomValues(new Uint8Array(8))]
    .map((n) => LETTERS[n % 32])
    .join('')
  const mine = `${letters.slice(0, 4)}-${letters.slice(4)}`
  const place = ref(db, `deckPairing/${mine}`)
  await set(place, { deckUid: user.uid, createdAt: serverTimestamp() })
  code = mine
  const again = setTimeout(() => {
    stop()
    remove(place)
    askForLink()
  }, CODE_MS)
  const stop = onValue(place, (snap) => {
    const owner = snap.val()?.ownerUid
    if (!owner) return
    clearTimeout(again)
    setTimeout(() => stop())
    remove(place)
    code = null
    tutor = owner
    listen(owner)
    const stopLink = onValue(ref(db, deckPath(owner, 'paired', user.uid)), (link) => {
      if (link.exists()) return
      setTimeout(() => stopLink())
      askForLink()
    })
  })
}
if (tutor) listen(tutor)
else askForLink()
setInterval(show, 50)
