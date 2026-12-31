// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { change, createDatabase, eventsOf } from '../src/database.js'

// Signing in and listening, with a pretend Firebase behind fetch. The class tests use the emulators.

const LIVE = { apiKey: 'key', signIn: 'https://', database: 'https://x.example' }
const HOUR = 3600_000

let asked
let refresh // what the token address answers: [status, body]
const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { date: new Date().toUTCString() } })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_800_000_000_000 })
  asked = []
  refresh = [200, { user_id: 'old', id_token: 'renewed', refresh_token: 'r1', expires_in: '3600' }]
  vi.stubGlobal('fetch', async (url, options) => {
    asked.push(url)
    if (url.includes('signUp'))
      return reply(200, { localId: 'new', idToken: 't', refreshToken: 'r2', expiresIn: '3600' })
    if (url.includes('securetoken')) {
      if (!refresh) throw new TypeError('fetch failed')
      return reply(...refresh)
    }
    return url.includes('secret') ? reply(401, {}) : reply(200, JSON.parse(options.body))
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('signing in', () => {
  it('is anonymous the first time, and keeps only the refresh token', async () => {
    const remember = vi.fn()
    const database = createDatabase(LIVE, { remember })
    expect(await database.uid()).toBe('new')
    expect(remember.mock.calls).toEqual([['r2']])
  })

  it('comes back as the same deck, and renews before the hour is up', async () => {
    const database = createDatabase(LIVE, { refreshToken: 'r1', remember: vi.fn() })
    expect(await database.uid()).toBe('old')
    await database.uid()
    expect(asked).toHaveLength(1)
    vi.setSystemTime(Date.now() + HOUR - 60_000)
    await database.uid()
    expect(asked).toHaveLength(2)
  })

  it('never throws the link away for want of internet', async () => {
    refresh = null
    const remember = vi.fn()
    const database = createDatabase(LIVE, { refreshToken: 'r1', remember })
    await expect(database.uid()).rejects.toThrow('fetch failed')
    refresh = [503, { error: { message: 'UNAVAILABLE' } }]
    await expect(database.uid()).rejects.toThrow('UNAVAILABLE')
    expect(remember).not.toHaveBeenCalled()
    expect(asked.some((url) => url.includes('signUp'))).toBe(false)
  })

  it('starts again only when Firebase no longer knows the deck', async () => {
    refresh = [400, { error: { message: 'USER_NOT_FOUND' } }]
    const database = createDatabase(LIVE, { refreshToken: 'r1', remember: vi.fn() })
    expect(await database.uid()).toBe('new')
  })
})

it('a refused write throws, and the next one signs in afresh', async () => {
  const database = createDatabase(LIVE, { refreshToken: 'r1', remember: vi.fn() })
  await expect(database.write('secret', 1)).rejects.toThrow('401')
  await database.write('open', 1)
  expect(asked.filter((url) => url.includes('securetoken'))).toHaveLength(2)
})

it('a write past its time is never sent, and a read gives what is there', async () => {
  const database = createDatabase(LIVE, { refreshToken: 'r1', remember: vi.fn() })
  await expect(database.write('open', 1, Date.now())).rejects.toThrow('Too slow')
  expect(asked.filter((url) => url.includes('x.example'))).toEqual([])
  vi.stubGlobal('fetch', async () => reply(200, { ownerUid: 'ryan' }))
  expect(await database.read('deckPairing/AAAA-BBBB')).toEqual({ ownerUid: 'ryan' })
})

describe('listening', () => {
  it('puts events back together however they were cut up', async () => {
    const wire = 'event: put\ndata: {"path":"/","data":"é"}\n\nevent: keep-alive\ndata: null\n\n'
    const bytes = new TextEncoder().encode(wire)
    const body = new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]))
        controller.close()
      },
    })
    const seen = []
    for await (const event of eventsOf(body, () => {})) seen.push(event)
    expect(seen).toEqual([
      { event: 'put', data: '{"path":"/","data":"é"}' },
      { event: 'keep-alive', data: 'null' },
    ])
  })

  it('keeps what is there up to date', () => {
    let tree = change(null, '/', { t1: { needs: { name: 'Maya' }, take: 1 } })
    tree = change(tree, '/t1/needs', null)
    expect(tree).toEqual({ t1: { take: 1 } })
    tree = change(tree, '/t2/take', 2)
    expect(tree).toEqual({ t1: { take: 1 }, t2: { take: 2 } })
    expect(change(change(tree, '/t1', null), '/t2/take', null)).toBeNull()
  })
})
