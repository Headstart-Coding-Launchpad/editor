import { gunzipSync, strFromU8 } from 'fflate'
import { importSavedWork } from '../shared/carryOver.js'

// The new address's half of the move (carry/index.html). The old address (old-address/) sends a
// child here with their saved work, either in the link (`#z.…` gzip, `#j.…` plain) or, when that
// is too big, by postMessage from the tab they tapped in. Only the old address is believed: the
// browser's referrer for a link, event.origin for a message. Anyone else's data is ignored.

export const MESSAGE_READY = 'launchpad-carry-ready'
export const MESSAGE_WORK = 'launchpad-carry-work'
const MESSAGE_WAIT_MS = 15000

/** Where to go next: only ever a query and hash on our own home page. */
export const safeRoute = (route) =>
  typeof route === 'string' && /^(\?[^#]*)?(#.*)?$/s.test(route) ? route : ''

export function decodePayload(text) {
  const match = /^([zj])\.([\w-]+)$/.exec(text)
  if (!match) return null
  try {
    const binary = atob(match[2].replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const data = JSON.parse(strFromU8(match[1] === 'z' ? gunzipSync(bytes) : bytes))
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

const originOf = (url) => {
  try {
    return new URL(url).origin
  } catch {
    return null
  }
}

export function receive({ win, oldAddress, home }) {
  const oldOrigin = originOf(oldAddress)
  const go = (route) => win.location.replace(home + safeRoute(route))
  const params = new URLSearchParams(win.location.search)

  if (params.get('tap') === '1') {
    const route = params.get('route')
    if (!win.opener) return go(route)
    const giveUp = win.setTimeout(() => go(route), MESSAGE_WAIT_MS)
    win.addEventListener('message', (event) => {
      if (event.origin !== oldOrigin || event.source !== win.opener) return
      if (event.data?.type !== MESSAGE_WORK) return
      win.clearTimeout(giveUp)
      importSavedWork(win.localStorage, event.data.items)
      go(route)
    })
    win.opener.postMessage({ type: MESSAGE_READY }, oldOrigin)
    return undefined
  }

  const data = decodePayload(win.location.hash.slice(1))
  if (!data) return go('')
  if (originOf(win.document.referrer) !== oldOrigin) {
    // Can't tell who sent this, so don't save it: go back and ask for a tap instead.
    const back = new URL(oldAddress)
    back.searchParams.set('tap', '1')
    back.searchParams.set('route', safeRoute(data.route))
    return win.location.replace(back.href)
  }
  importSavedWork(win.localStorage, data.items)
  return go(data.route)
}
