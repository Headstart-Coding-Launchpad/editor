import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws' // comes with @elgato/streamdeck
import { APPROVED } from '../src/keys.js'

// A pretend Stream Deck app, for the class tests: it starts the plugin as the real one does (its own
// process, in its own folder, told where to connect) and speaks Elgato's plugin protocol to it
// (https://docs.elgato.com/streamdeck/sdk/references/websocket/plugin/), as a 15-key deck with the
// approved profiles or other ones. The keys themselves are a page:
// dev/pretend-deck/?plugin=<port>. It runs build/plugin.js, which knows only the local emulators.

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))
const FOLDER = file('com.headstartcoding.launchpad.sdPlugin')
const PLUGIN = 'com.headstartcoding.launchpad'
const DEVICE = 'pretend'
const APP_ONLY = 2 // a picture for the app's own window, not the deck
const DARK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 144" aria-label=""/>'
const deviceInfo = { name: 'Stream Deck', type: 0, size: { columns: 5, rows: 3 } }

/** `profiles`: by name, 15 of null or an action's id. It starts on the class one. */
export async function startStreamDeckApp(profiles = APPROVED) {
  // Only what this run writes is looked at.
  rmSync(file(`${PLUGIN}.sdPlugin/logs/`), { recursive: true, force: true })
  let layout = profiles.class
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  const { port } = server.address()
  const app = {
    port,
    settings: {}, // the plugin's global settings, kept from one start to the next
    sent: [], // every picture, as { index, at }
    problems: '', // whatever the plugin printed as an error
  }
  let process = null
  let plugin = null
  let page = null
  let pictures = Array(15).fill(DARK)

  const tellPage = (index) => page?.send(JSON.stringify({ index, picture: pictures[index] }))
  const tellPlugin = (message) => plugin?.send(JSON.stringify(message))
  // Elgato gives every key of every profile an id of its own.
  let profile = 'class'
  const keyEvent = (event, index) => ({
    event,
    action: `${PLUGIN}.${layout[index]}`,
    context: `${profile}-${index}`,
    device: DEVICE,
    payload: {
      controller: 'Keypad',
      coordinates: { column: index % 5, row: Math.floor(index / 5) },
      isInMultiAction: false,
      resources: {},
      settings: {},
    },
  })
  /** Every key comes on show, or goes. */
  app.keysAre = (event) => layout.forEach((id, index) => id && tellPlugin(keyEvent(event, index)))
  const clear = () => {
    pictures = pictures.map(() => DARK)
    pictures.forEach((_, index) => tellPage(index))
  }
  /** He changes profile: the app blanks the deck, and the other keys appear. */
  app.profile = (name) => {
    if (name === profile) return
    app.keysAre('willDisappear')
    profile = name
    layout = profiles[name]
    clear()
    app.keysAre('willAppear')
  }

  const answers = {
    registerPlugin(socket) {
      plugin = socket
      tellPlugin({ event: 'deviceDidConnect', device: DEVICE, deviceInfo })
      app.keysAre('willAppear')
    },
    getGlobalSettings: (_, { id }) =>
      tellPlugin({ event: 'didReceiveGlobalSettings', id, payload: { settings: app.settings } }),
    setGlobalSettings: (_, { payload }) => (app.settings = payload),
    setImage(_, { context, payload }) {
      const [of, number] = context.split('-')
      const index = Number(number)
      if (payload.target === APP_ONLY || of !== profile) return
      const [, picture] = payload.image.split('data:image/svg+xml,')
      pictures[index] = decodeURIComponent(picture)
      app.sent.push({ index, at: Date.now() })
      tellPage(index)
    },
    keysPage(socket) {
      page = socket
      pictures.forEach((_, index) => tellPage(index))
    },
    profile: (_, { name }) => app.profile(name),
    keyDown: (_, { index }) => layout[index] && tellPlugin(keyEvent('keyDown', index)),
    keyUp: (_, { index }) => layout[index] && tellPlugin(keyEvent('keyUp', index)),
  }
  server.on('connection', (socket) =>
    socket.on('message', (data) => {
      const message = JSON.parse(data)
      const answer = answers[message.event]
      if (answer) answer(socket, message)
      else app.problems += `The app was sent ${message.event}\n`
    })
  )

  app.startPlugin = () => {
    const info = {
      application: { font: '', language: 'en', platform: 'windows', version: '7.6.0.1' },
      colors: {},
      devicePixelRatio: 1,
      devices: [{ id: DEVICE, ...deviceInfo }],
      plugin: { uuid: PLUGIN, version: '1.0.0.0' },
    }
    const told = ['-port', port, '-pluginUUID', PLUGIN, '-registerEvent', 'registerPlugin']
    process = spawn('node', [file('build/plugin.js'), ...told, '-info', JSON.stringify(info)], {
      cwd: FOLDER,
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    process.stderr.on('data', (words) => (app.problems += words))
  }
  app.stopPlugin = async () => {
    if (process?.exitCode === null) {
      const gone = once(process, 'exit')
      process.kill()
      await gone
    }
    clear()
  }
  /** Everything the plugin has written to its log files. */
  app.log = () => {
    const logs = file(`${PLUGIN}.sdPlugin/logs/`)
    return readdirSync(logs)
      .map((name) => readFileSync(logs + name, 'utf8'))
      .join('')
  }
  app.close = async () => {
    await app.stopPlugin()
    for (const socket of server.clients) socket.terminate()
    server.close()
  }
  app.startPlugin()
  return app
}
