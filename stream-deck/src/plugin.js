import streamDeck, { SingletonAction, Target } from '@elgato/streamdeck'
import config from 'launchpad-config' // written in by rollup.config.mjs
import { createDatabase } from './database.js'
import { LOOK_EVERY_MS, createDeck, linesOf } from './deck.js'
import { draw } from './draw.js'
import { KEYS, jobsOf } from './keys.js'
import { createLink } from './link.js'

// The Stream Deck side (docs/architecture/stream-deck.md): each of keys.js is an action of its own,
// to put on any key. This hands their presses to the deck (deck.js) and its pictures to them.

// Info, never trace: trace writes every picture to a file, and a first name with it.
streamDeck.logger.setLevel('info')
let noted = null
function note(words) {
  if (words !== noted) streamDeck.logger.info(words)
  noted = words
}
function noteLink(link) {
  if (link?.tabs) note('Linked')
  else if (link?.code) note('Showing a link code')
  else if (link?.lost) note('Keys cleared: LaunchPad cannot be reached')
}

const onShow = new Map() // the keys he can see, by Elgato's id for each

class LaunchPadKey extends SingletonAction {
  constructor(key) {
    super()
    this.manifestId = `com.headstartcoding.launchpad.${key.id}`
    this.key = key
  }
  onWillAppear({ action, payload }) {
    const jobs = jobsOf(this.key, payload.settings)
    const { id } = action
    onShow.set(id, { id, at: payload.coordinates, ...jobs, action, name: this.key.name })
    showKeys()
  }
  onDidReceiveSettings({ action, payload }) {
    Object.assign(onShow.get(action.id) ?? {}, jobsOf(this.key, payload.settings))
    showKeys()
  }
  onWillDisappear({ action }) {
    onShow.delete(action.id)
    deck.cancel(action)
  }
  onKeyDown({ action }) {
    deck.down(onShow.get(action.id))
    showKeys()
  }
  onKeyUp({ action }) {
    deck.up(action)
    showKeys()
  }
}

const image = (picture) => `data:image/svg+xml,${encodeURIComponent(picture)}`
const DARK = image(draw(null))
// A dark key has its name on it in the Stream Deck app, so he can tell them apart to move them.
const named = (name) =>
  image(draw({ tone: 'dark', lines: linesOf(name).map((words) => [words, 17, true]) }))

function showKeys() {
  const keys = [...onShow.values()]
  deck.look(keys).forEach((picture, i) => {
    const { action, name, shown } = keys[i]
    if (picture === shown) return
    keys[i].shown = picture
    if (picture) return action.setImage(image(picture))
    action.setImage(DARK, { target: Target.Hardware })
    action.setImage(named(name), { target: Target.Software })
  })
}

const deck = createDeck({ press: (command) => link.press(command) })

for (const key of KEYS) streamDeck.actions.registerAction(new LaunchPadKey(key))
await streamDeck.connect()

// All that is ever saved: the deck's own sign-in, and whose deck it is.
let saved = await streamDeck.settings.getGlobalSettings()
function remember(news) {
  saved = { ...saved, ...news }
  return streamDeck.settings.setGlobalSettings(saved)
}

const database = createDatabase(config, {
  refreshToken: saved.refreshToken,
  remember: (refreshToken) => remember({ refreshToken }),
})
const link = createLink(database, {
  tutor: saved.tutor,
  remember: (tutor) => remember({ tutor }),
  show(next) {
    noteLink(next)
    deck.show(next, database.offset)
  },
  trouble: (err) => note(`Trying again: ${err.message}`),
})
streamDeck.system.onSystemDidWakeUp(() => database.reconnect())
setInterval(showKeys, LOOK_EVERY_MS)
link.run()
