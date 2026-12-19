import { gzipSync, strToU8 } from 'fflate'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { decodePayload, MESSAGE_READY, MESSAGE_WORK, receive, safeRoute } from '../receive'

const OLD = 'https://old.example/editor/'
const work = { headstart_l_t_kid: '{"code":"print(\\"🐙\\")"}' }

const toLink = (data, kind = 'z') => {
  const bytes = strToU8(JSON.stringify(data))
  const packed = kind === 'z' ? gzipSync(bytes) : bytes
  const text = btoa(Array.from(packed, (b) => String.fromCharCode(b)).join(''))
  return `${kind}.${text.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

function open({ hash = '', search = '', referrer = 'https://old.example/', opener = null } = {}) {
  const listeners = []
  const win = {
    localStorage,
    opener,
    document: { referrer },
    location: { hash: hash && `#${hash}`, search, replace: vi.fn() },
    addEventListener: (_type, fn) => listeners.push(fn),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
  }
  receive({ win, oldAddress: OLD, home: '/' })
  return { to: win.location.replace, message: (event) => listeners.forEach((fn) => fn(event)) }
}

beforeEach(() => {
  localStorage.clear()
  vi.useRealTimers()
})

describe('work in the link', () => {
  it.each(['z', 'j'])('saves it and opens the same lesson (%s)', (kind) => {
    const { to } = open({ hash: toLink({ route: '#/lesson/abc?t=sam', items: work }, kind) })
    expect(localStorage.getItem('headstart_l_t_kid')).toBe(work.headstart_l_t_kid)
    expect(to).toHaveBeenCalledWith('/#/lesson/abc?t=sam')
  })

  it('saves nothing from any other site, and goes back to ask for a tap', () => {
    const hash = toLink({ route: '#/lesson/abc', items: work })
    for (const referrer of ['https://evil.example/', 'https://old.example.evil.com/', '']) {
      const { to } = open({ hash, referrer })
      expect(localStorage.length).toBe(0)
      expect(to).toHaveBeenCalledWith(`${OLD}?tap=1&route=%23%2Flesson%2Fabc`)
    }
  })

  it('goes home on a broken link', () => {
    expect(decodePayload('z.not-gzip')).toBe(null)
    expect(open({ hash: 'z.not-gzip' }).to).toHaveBeenCalledWith('/')
    expect(open().to).toHaveBeenCalledWith('/')
  })
})

describe('work from the tab they tapped in', () => {
  const search = '?tap=1&route=%23%2Flesson%2Fabc'

  it('asks the old tab, saves what it sends and opens the lesson', () => {
    const opener = { postMessage: vi.fn() }
    const { to, message } = open({ search, opener })
    expect(opener.postMessage).toHaveBeenCalledWith({ type: MESSAGE_READY }, 'https://old.example')
    const data = { type: MESSAGE_WORK, items: work }
    message({ origin: 'https://evil.example', source: opener, data })
    message({ origin: 'https://old.example', source: {}, data })
    expect(localStorage.length).toBe(0)
    expect(to).not.toHaveBeenCalled()
    message({ origin: 'https://old.example', source: opener, data })
    expect(localStorage.getItem('headstart_l_t_kid')).toBe(work.headstart_l_t_kid)
    expect(to).toHaveBeenCalledWith('/#/lesson/abc')
  })

  it('opens the lesson anyway when the old tab never answers', () => {
    vi.useFakeTimers()
    const { to } = open({ search, opener: { postMessage: vi.fn() } })
    vi.advanceTimersByTime(15000)
    expect(to).toHaveBeenCalledWith('/#/lesson/abc')
  })
})

it('only ever goes to our own pages', () => {
  expect(safeRoute('?teacher=true#/lesson/a')).toBe('?teacher=true#/lesson/a')
  expect(safeRoute('//evil.example')).toBe('')
  expect(safeRoute('https://evil.example')).toBe('')
  expect(safeRoute(undefined)).toBe('')
})
