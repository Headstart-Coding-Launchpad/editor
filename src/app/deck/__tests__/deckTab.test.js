import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDeckTab } from '../deckTab'

// The one place that writes to the deck's part of the database. What matters most: a name is never
// there without a standing order to remove it, and never outlives the tab.

const fake = vi.hoisted(() => {
  const state = { log: [], data: {}, listeners: [], refuse: null, hold: null }
  const at = (path) => state.data[path] ?? null
  const snap = (path) => ({
    key: path.split('/').pop(),
    ref: { path },
    val: () => at(path),
    exists: () => at(path) != null,
  })
  state.tell = (path) =>
    state.listeners.filter((l) => l.path === path).forEach((l) => l.heard(snap(path)))
  state.put = (path, value) => {
    state.data[path] = value
    state.tell(path)
  }
  const write = (what, path, value) => {
    state.log.push(value === undefined ? [what, path] : [what, path, value])
    if (state.refuse) return Promise.reject(new Error('PERMISSION_DENIED'))
    if (what === 'set') state.put(path, value)
    if (what === 'remove') state.put(path, null)
    return Promise.resolve()
  }
  state.module = {
    ref: (_db, path) => ({ path }),
    onValue: (r, heard) => {
      const listener = { path: r.path, heard }
      state.listeners.push(listener)
      if (r.path in state.data) heard(snap(r.path))
      return () => (state.listeners = state.listeners.filter((l) => l !== listener))
    },
    onChildAdded: (r, heard) => {
      const listener = { path: `+${r.path}`, heard }
      state.listeners.push(listener)
      return () => (state.listeners = state.listeners.filter((l) => l !== listener))
    },
    get: async (r) => snap(r.path),
    set: (r, value) => write('set', r.path, value),
    remove: (r) => write('remove', r.path),
    onDisconnect: (r) => ({
      remove: () => {
        state.log.push(['arm', r.path])
        return state.hold ?? Promise.resolve()
      },
      cancel: () => {
        state.log.push(['disarm', r.path])
        return Promise.resolve()
      },
    }),
    goOffline: () => state.log.push(['offline']),
    goOnline: () => state.log.push(['online']),
  }
  state.press = (id, command) => {
    const path = `decks/ryan/commands/${id}`
    state.data[path] = command
    state.listeners
      .filter((l) => l.path === '+decks/ryan/commands')
      .forEach((l) => l.heard(snap(path)))
  }
  return state
})
vi.mock('firebase/database', () => fake.module)
const auth = vi.hoisted(() => ({ currentUser: { uid: 'ryan' } }))
vi.mock('../../../shared/firebase', () => ({ db: {}, auth }))

let tab, run, offsets
const flush = () => vi.advanceTimersByTimeAsync(0)
const entry = () => fake.data[`decks/ryan/tabs/${tab.id}`]
const writes = () => fake.log.filter(([what, path]) => what === 'set' && path.includes('/tabs/'))
const connect = async (on = true) => {
  fake.put('.info/connected', on)
  await flush()
}
const maya = { kind: 'class', rec: { state: 'off' }, needs: { ref: 'r1', name: 'Maya' } }
const quiet = { kind: 'class', rec: { state: 'off' } }

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(50_000_000)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  Object.assign(fake, { log: [], data: {}, listeners: [], refuse: null, hold: null })
  fake.data['.info/serverTimeOffset'] = 500
  auth.currentUser = { uid: 'ryan' }
  run = vi.fn(async () => ({ ok: true, say: 'NUDGED' }))
  offsets = vi.fn()
  tab = createDeckTab({ uid: 'ryan', run, onOffset: offsets })
})
afterEach(() => {
  tab.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('writing what the keys show', () => {
  it('writes nothing until Firebase holds the order to delete it', async () => {
    let armed
    fake.hold = new Promise((resolve) => (armed = resolve))
    tab.show(maya)
    await connect()
    expect(fake.log).toEqual([['arm', `decks/ryan/tabs/${tab.id}`]])
    armed()
    await flush()
    expect(entry()).toMatchObject({ ...maya, usedAt: 50_000_500 })
    expect(offsets).toHaveBeenCalledWith(500)
  })

  it('writes only changes, at most twice a second, and always the last one', async () => {
    tab.show(quiet)
    await connect()
    tab.show({ ...quiet })
    for (const next of [3, 4, 5]) tab.show({ ...quiet, next })
    expect(writes()).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(500)
    expect(writes()).toHaveLength(2)
    expect(entry().next).toBe(5)
    await vi.advanceTimersByTimeAsync(5000)
    expect(writes()).toHaveLength(2)
  })

  it('takes a name away at once', async () => {
    tab.show(maya)
    await connect()
    tab.show(quiet)
    expect(entry()).not.toHaveProperty('needs')
  })

  it('writes nothing while the internet is off, and arms again before it writes', async () => {
    tab.show(maya)
    await connect()
    await connect(false)
    fake.log.length = 0
    tab.show({ ...maya, next: 4 })
    await vi.advanceTimersByTimeAsync(2000)
    expect(fake.log).toEqual([])
    await connect()
    expect(fake.log.map(([what]) => what)).toEqual(['arm', 'set'])
  })

  it('puts itself back when an old connection times out and takes it away', async () => {
    tab.show(maya)
    await connect()
    fake.put(`decks/ryan/tabs/${tab.id}`, null)
    await vi.advanceTimersByTimeAsync(600)
    expect(entry()).toMatchObject(maya)
  })

  it('does not go round and round when the rules refuse it', async () => {
    fake.refuse = true
    tab.show(maya)
    await connect()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(writes()).toHaveLength(1)
  })

  it('says it was used when he clicks into the window', async () => {
    tab.show(quiet)
    await connect()
    vi.setSystemTime(50_090_000)
    window.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(600)
    expect(entry().usedAt).toBe(50_090_500)
  })
})

describe('going away', () => {
  it('deletes its entry, and writes nothing after', async () => {
    tab.show(maya)
    await connect()
    tab.close()
    expect(entry()).toBeNull()
    tab.show(maya)
    await vi.advanceTimersByTimeAsync(5000)
    expect(entry()).toBeNull()
    expect(fake.listeners).toEqual([])
  })

  it('after a sign-out, when it may no longer delete, drops the connection so Firebase does', async () => {
    tab.show(maya)
    await connect()
    fake.log.length = 0
    fake.refuse = true
    auth.currentUser = null
    tab.close()
    await vi.advanceTimersByTimeAsync(3000)
    expect(fake.log.map(([what]) => what)).toEqual(['remove', 'offline', 'online'])
  })

  it('clears what a dead tab left more than 6 hours ago, and nothing newer', async () => {
    const hours = (n) => 50_000_500 - n * 3_600_000
    fake.data['decks/ryan/tabs'] = { old: { usedAt: hours(7) }, new: { usedAt: hours(5) } }
    await connect()
    expect(fake.log.filter(([what]) => what === 'remove')).toEqual([
      ['remove', 'decks/ryan/tabs/old'],
    ])
  })
})

describe('a press', () => {
  const press = (more) =>
    fake.press('c1', { from: 'deck', tab: tab.id, do: 'nudge', seen: '4', at: 50_000_400, ...more })
  beforeEach(async () => {
    tab.show(quiet)
    await connect()
  })

  it('is taken away, done, and answered', async () => {
    press()
    await vi.advanceTimersByTimeAsync(600)
    expect(fake.data['decks/ryan/commands/c1']).toBeNull()
    expect(run).toHaveBeenCalledWith({ do: 'nudge', seen: '4' })
    expect(entry().last).toEqual({ id: 'c1', ok: true, say: 'NUDGED' })
  })

  it('more than 3 seconds old does nothing, and says so', async () => {
    press({ at: 50_000_500 - 3001 })
    await vi.advanceTimersByTimeAsync(600)
    expect(run).not.toHaveBeenCalled()
    expect(entry().last).toEqual({ id: 'c1', ok: false, say: 'TOO LATE' })
  })

  it('for another tab is left for that tab, unless it is long dead', async () => {
    press({ tab: 'other' })
    expect(fake.data['decks/ryan/commands/c1']).not.toBeNull()
    press({ tab: 'other', at: 50_000_500 - 61_000 })
    expect(fake.data['decks/ryan/commands/c1']).toBeNull()
    expect(run).not.toHaveBeenCalled()
  })
})
