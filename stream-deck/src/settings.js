import { KEYS, jobsOf, otherPage } from './keys.js'

// A key's settings in the Stream Deck app (ui/key.html): its job on the other page. The app calls
// this function once the page has loaded
// (https://docs.elgato.com/streamdeck/sdk/references/websocket/ui/).

const WHEN = { class: 'In a class', recording: 'While recording' }

globalThis.connectElgatoStreamDeckSocket = (port, uuid, event, _info, actionInfo) => {
  const { action, context, payload } = JSON.parse(actionInfo)
  const key = KEYS.find(({ id }) => action.endsWith(`.${id}`))
  const page = otherPage[key.page]
  const list = document.getElementById('also')
  document.querySelector('label').textContent = `${WHEN[page]}, this key is`
  list.append(new Option('Nothing', ''))
  for (const { id, name } of KEYS.filter((other) => other.page === page))
    list.append(new Option(name.replace('Recording: ', ''), id))
  list.value = jobsOf(key, payload.settings)[page]

  const socket = new WebSocket(`ws://127.0.0.1:${port}`)
  socket.addEventListener('open', () => socket.send(JSON.stringify({ event, uuid })))
  list.addEventListener('change', () => {
    const settings = { also: list.value }
    socket.send(JSON.stringify({ event: 'setSettings', action, context, payload: settings }))
  })
}
