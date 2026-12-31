import { createDatabase } from '../../stream-deck/src/database.js'
import { LOOK_EVERY_MS, createDeck } from '../../stream-deck/src/deck.js'
import { draw } from '../../stream-deck/src/draw.js'
import emulators from '../../stream-deck/src/emulators.js'
import { APPROVED, KEYS } from '../../stream-deck/src/keys.js'
import { createLink } from '../../stream-deck/src/link.js'

// A pretend Stream Deck for the class test (`npm run test:class`, e2e/class/deck.class.js): 15 keys
// in a page, with a button for each of the two profiles, running the plugin's own code against the emulators, with its own sign-in. It shows a
// code to type into Admin > Accounts, as the real one does. It is not part of the build
// (vite.config.js builds index.html only).
// With ?plugin=<port> it runs nothing itself: it is the keys of the pretend Stream Deck app
// (stream-deck/test/app.js), which has the real plugin plugged into it.

const port = new URLSearchParams(location.search).get('plugin')
const press = port ? pluginKeys(port) : ownKeys()

const keys = Array.from({ length: 15 }, (_, index) => {
  const key = document.createElement('button')
  for (const type of ['down', 'up', 'leave'])
    key.addEventListener(`pointer${type}`, () => press(type, index))
  return document.getElementById('deck').appendChild(key)
})

for (const button of document.querySelectorAll('#profiles button'))
  button.addEventListener('click', () => press('profile', button.value))

function show(index, picture) {
  const key = keys[index]
  if (key.dataset.picture === picture) return
  key.dataset.picture = picture
  key.innerHTML = picture
  key.setAttribute('aria-label', key.firstChild.getAttribute('aria-label'))
}

function ownKeys() {
  const database = createDatabase(emulators, { remember() {} })
  const deck = createDeck({ press: (command) => link.press(command) })
  const link = createLink(database, {
    remember() {},
    show: (next) => deck.show(next, database.offset),
  })
  link.run()
  // The approved profiles, with nothing on the two keys left for his own.
  const lay = (name) =>
    APPROVED[name].map((job, index) => ({
      id: `${name}-${index}`,
      at: { row: Math.floor(index / 5), column: index % 5 },
      job,
      page: KEYS.find((key) => key.id === job)?.page,
    }))
  const profiles = { class: lay('class'), recording: lay('recording') }
  let laidOut = profiles.class
  setInterval(
    () => deck.look(laidOut).forEach((picture, index) => show(index, picture ?? draw(null))),
    LOOK_EVERY_MS
  )
  const does = { down: deck.down, up: deck.up, leave: deck.cancel }
  return (type, at) => {
    if (type === 'profile') laidOut = profiles[at]
    else does[type](laidOut[at])
  }
}

function pluginKeys(port) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/`)
  socket.addEventListener('open', () => socket.send(JSON.stringify({ event: 'keysPage' })))
  socket.addEventListener('message', ({ data }) => {
    const { index, picture } = JSON.parse(data)
    show(index, picture)
  })
  // A real key has no "slid off": letting go is all there is.
  const events = { down: 'keyDown', up: 'keyUp' }
  return (type, at) => {
    if (type === 'profile') socket.send(JSON.stringify({ event: 'profile', name: at }))
    else if (events[type]) socket.send(JSON.stringify({ event: events[type], index: at }))
  }
}
