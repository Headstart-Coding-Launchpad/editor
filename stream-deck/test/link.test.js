import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLink } from '../src/link.js'

// Linking, unlinking and a line that drops, with a pretend database.

function pretendDatabase() {
  const lines = new Map() // path -> { send(value), drop() }, the newest for each
  return {
    lines,
    writes: [],
    held: {}, // path -> what a read finds there
    down: false,
    uid: async () => 'deck1',
    async read(path) {
      return this.held[path] ?? null
    },
    async write(path, value, by) {
      if (this.down || by <= Date.now()) throw new Error('not sent')
      this.writes.push([path, value])
      this.by = by
    },
    async *listen(pathFor, signal) {
      if (this.down) throw new Error('no internet')
      const queue = []
      let wake
      const put = (item) => {
        queue.push(item)
        wake?.()
      }
      lines.set(pathFor('deck1'), {
        send: (value) => put({ value }),
        drop: () => put({ drop: true }),
      })
      signal.addEventListener('abort', () => put({ drop: true }))
      for (;;) {
        while (queue.length) {
          const { value, drop } = queue.shift()
          if (drop) throw new Error('dropped')
          yield value
        }
        await new Promise((resolve) => (wake = resolve))
      }
    },
  }
}

let database
let shown
let remember
const run = (tutor) => {
  remember = vi.fn(async () => {})
  createLink(database, { tutor, remember, show: (next) => shown.push(next) }).run()
  return settle()
}
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
const now = () => shown.at(-1)
const line = (path) => database.lines.get(path)
const TABS = 'decks/ryan/tabs'
const PAIRED = 'decks/ryan/paired/deck1'
const CLASS = { t1: { kind: 'class', needs: { name: 'Maya' } } }

beforeEach(() => {
  vi.useFakeTimers()
  database = pretendDatabase()
  shown = []
})
afterEach(() => vi.useRealTimers())

describe('a deck nobody has linked', () => {
  it('shows a code, and follows the tutor who types it in', async () => {
    await run()
    const [place, { deckUid }] = database.writes[0]
    expect(place).toMatch(/^deckPairing\/[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(deckUid).toBe('deck1')
    line(place).send({ deckUid })
    await settle()
    expect(now()).toEqual({ code: place.slice(-9) })

    line(place).send({ deckUid, ownerUid: 'ryan' })
    await settle()
    expect(remember).toHaveBeenLastCalledWith('ryan')
    expect(database.writes.at(-1)).toEqual([place, null])
    line(PAIRED).send({ label: 'Stream Deck' })
    line(TABS).send(CLASS)
    await settle()
    expect(now()).toEqual({ tabs: CLASS })
  })

  it('shows a new code before the old one runs out', async () => {
    await run()
    const [first] = database.writes[0]
    line(first).send({ deckUid: 'deck1' })
    await settle(4.6 * 60_000)
    const [second] = database.writes.at(-1)
    expect(second).not.toBe(first)
    expect(database.writes).toContainEqual([first, null])
  })
})

it('a code claimed as it runs out is not thrown away', async () => {
  await run()
  const [place] = database.writes[0]
  line(place).send({ deckUid: 'deck1' })
  await settle()
  database.held[place] = { deckUid: 'deck1', ownerUid: 'ryan' } // the line never said
  await settle(4.6 * 60_000)
  expect(remember).toHaveBeenLastCalledWith('ryan')
  expect(database.writes.at(-1)).toEqual([place, null])
})

describe('a press', () => {
  const linkFor = () => createLink(database, { tutor: 'ryan', remember: vi.fn(), show: () => {} })

  it('has 3 seconds from the finger to arrive', async () => {
    const link = linkFor()
    link.run()
    const pressed = Date.now()
    database.uid = () => new Promise((resolve) => setTimeout(resolve, 2000, 'deck1'))
    const sending = link.press({ id: 'c1', tab: 't1', do: 'nudge' })
    await settle(2000)
    await sending
    expect(database.by).toBe(pressed + 3000)
  })

  it('that waited too long for a sign-in is never written', async () => {
    const link = linkFor()
    link.run()
    database.uid = () => new Promise((resolve) => setTimeout(resolve, 4000, 'deck1'))
    const sending = expect(link.press({ id: 'c1', tab: 't1', do: 'nudge' })).rejects.toThrow()
    await settle(4000)
    await sending
    expect(database.writes).toEqual([])
  })
})

it('a code whose line has died is given up for a new one, not kept till it runs out', async () => {
  await run()
  const [first] = database.writes[0]
  line(first).send({ deckUid: 'deck1' })
  await settle(60_000)
  line(first).drop() // a blip: the same code stays
  await settle(1000)
  line(first).send({ deckUid: 'deck1' })
  await settle()
  const codes = () => database.writes.filter(([, value]) => value).map(([path]) => path)
  expect(codes()).toEqual([first])

  database.listen = () => {
    throw new Error('Firebase refused (401)')
  }
  line(first).drop()
  await settle(20_000)
  expect(codes()).toHaveLength(2)
  expect(codes()[1]).not.toBe(first)
})

describe('a linked deck', () => {
  const linked = async () => {
    await run('ryan')
    line(PAIRED).send({ label: 'Stream Deck' })
    line(TABS).send(CLASS)
    await settle()
  }

  it('shows no page as none', async () => {
    await linked()
    line(TABS).send(null)
    await settle()
    expect(now()).toEqual({ tabs: {} })
  })

  it('clears the keys at once when it is unlinked, and asks again', async () => {
    await linked()
    shown.length = 0
    line(PAIRED).send(null)
    await settle()
    expect(shown[0]).toBeNull()
    expect(remember).toHaveBeenLastCalledWith(null)
    expect(database.writes.at(-1)[0]).toMatch(/^deckPairing/)
  })

  it('rides out a short drop, and clears every name in ten seconds of a long one', async () => {
    await linked()
    line(TABS).drop()
    await settle(600)
    line(TABS).send(CLASS)
    await settle(15_000)
    expect(now()).toEqual({ tabs: CLASS })

    database.down = true
    line(TABS).drop()
    line(PAIRED).drop()
    await settle(9000)
    expect(now()).toEqual({ tabs: CLASS })
    await settle(1100)
    expect(now()).toEqual({ lost: true })

    // Back: only when both lines are. Never taken for being unlinked.
    database.down = false
    await settle(10_000)
    line(TABS).send({ t2: { kind: 'recording' } })
    await settle()
    expect(now()).toEqual({ lost: true })
    line(PAIRED).send({ label: 'Stream Deck' })
    await settle()
    expect(now()).toEqual({ tabs: { t2: { kind: 'recording' } } })
    expect(remember).not.toHaveBeenCalled()
  })
})
