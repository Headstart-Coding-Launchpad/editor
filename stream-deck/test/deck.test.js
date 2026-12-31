import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDeck } from '../src/deck.js'
import { APPROVED, KEYS, jobsOf } from '../src/keys.js'

// The keys, from what LaunchPad says to what a press sends (docs/architecture/stream-deck.md).

const CLASS = {
  kind: 'class',
  usedAt: 100,
  state: 'active',
  task: { number: 4, of: 9 },
  next: 5,
  back: 3,
  counts: { here: 6, done: 5, away: 0, needs: 1, badges: 0, hasCheck: true },
  needs: { ref: 'n1', name: 'Maya' },
  live: 'off',
  rec: { state: 'off' },
}
const RECORDING = {
  kind: 'recording',
  usedAt: 50,
  task: { number: 1, of: 3 },
  line: { number: 1, of: 2 },
  then: 'line',
  take: 1,
  cuts: 0,
  rec: { state: 'off' },
  obs: 'on',
}
// 15 keys with these actions on them; null is a key of his own.
const lay = (actions) =>
  actions.map((action, index) => ({
    id: index,
    at: { row: Math.floor(index / 5), column: index % 5 },
    ...(action && jobsOf(KEYS.find(({ id }) => id === action))),
  }))
const NEEDS = 2
const COUNTDOWN = 5
const NEXT = 14

let press
let deck
let keys
const words = (now) =>
  deck.look(keys, now).map((picture) => (picture ? /aria-label="([^"]*)"/.exec(picture)[1] : ''))
const show = (tabs) => deck.show({ tabs }, 0)
const sent = () => press.mock.calls.map(([{ tab, do: what, seen }]) => ({ tab, do: what, seen }))
const idSent = () => press.mock.calls.at(-1)[0].id

beforeEach(() => {
  press = vi.fn(() => Promise.resolve())
  deck = createDeck({ press })
  keys = lay(APPROVED)
})

describe('what is on the keys', () => {
  it('is dark until it knows, then the code, then the page used last', () => {
    expect(words(0).join('')).toBe('')
    deck.show({ code: 'K7QP-M4XD' }, 0)
    expect(words(0)[7]).toBe('LINK CODE K7QP M4XD')
    show({})
    expect(words(0)[7]).toBe('OPEN LAUNCHPAD')
    show({ t1: CLASS, t2: RECORDING })
    expect(words(0)[NEXT]).toBe('NEXT to task 5')
    show({ t1: CLASS, t2: { ...RECORDING, usedAt: 200 } })
    expect(words(0)[NEXT]).toBe('NEXT LINE')
  })

  it('shows no name once LaunchPad cannot be reached', () => {
    show({ t1: CLASS })
    expect(words(0)[NEEDS]).toBe('MAYA NEEDS YOU')
    deck.show({ lost: true }, 0)
    expect(words(0).join(' ')).not.toMatch(/maya/i)
    expect(words(0)[7]).toMatch(/CAN'T REACH/)
  })

  it("runs LaunchPad's clocks on server time", () => {
    deck.show({ tabs: { t1: { ...CLASS, countdownEndsAt: 95_000 } } }, 5000)
    expect(words(0)[COUNTDOWN]).toMatch(/^1:30/)
  })

  it('leaves the bottom row his two keys on both pages', () => {
    for (const entry of [CLASS, RECORDING]) {
      show({ t1: entry })
      expect(words(0).slice(11, 13)).toEqual(['', ''])
    }
  })
})

describe('a press', () => {
  it('goes when the finger lifts, for the page and face it was put down on', () => {
    show({ t1: CLASS, t2: { ...RECORDING, usedAt: 200 } })
    deck.down(keys[NEXT], 0)
    expect(press).not.toHaveBeenCalled()
    show({ t1: CLASS, t2: { ...RECORDING, usedAt: 200, line: { number: 2, of: 2 }, then: 'task' } })
    deck.up(keys[NEXT], 100)
    expect(sent()).toEqual([{ tab: 't2', do: 'line.next', seen: '1:1' }])
  })

  it('of a hold key does nothing until held half a second, then goes once', () => {
    show({ t1: CLASS })
    deck.down(keys[NEXT], 0)
    deck.up(keys[NEXT], 300)
    deck.down(keys[NEXT], 1000)
    deck.look(keys, 1400)
    expect(press).not.toHaveBeenCalled()
    deck.look(keys, 1500)
    deck.look(keys, 1600)
    deck.up(keys[NEXT], 1700)
    expect(sent()).toEqual([{ tab: 't1', do: 'task.next', seen: '4' }])
  })

  it('adds a minute to the countdown, and a hold clears it', () => {
    show({ t1: { ...CLASS, countdownEndsAt: 95_000 } })
    deck.down(keys[COUNTDOWN], 0)
    deck.up(keys[COUNTDOWN], 200)
    deck.down(keys[COUNTDOWN], 1000)
    deck.look(keys, 1500)
    deck.up(keys[COUNTDOWN], 1600)
    expect(sent().map((command) => command.do)).toEqual(['countdown.add', 'countdown.clear'])
  })

  it('is forgotten when the key goes away under the finger', () => {
    show({ t1: CLASS })
    deck.down(keys[NEXT], 0)
    deck.cancel(keys[NEXT])
    deck.look(keys, 1000)
    deck.up(keys[NEXT], 1000)
    expect(press).not.toHaveBeenCalled()
  })

  it('of a dark key, or of one that only tells, sends nothing', () => {
    show({ t1: CLASS })
    for (const index of [0, 11]) {
      deck.down(keys[index], 0)
      deck.look(keys, 600)
      deck.up(keys[index], 700)
    }
    expect(press).not.toHaveBeenCalled()
  })
})

describe('keys he has moved', () => {
  const BADGE = { ref: 'r1', title: 'Bug Hunter', name: 'Maya' }
  const tap = (index, now) => {
    deck.down(keys[index], now)
    deck.up(keys[index], now)
  }

  it('do the same wherever they are, on both pages', () => {
    keys = lay([...APPROVED].reverse())
    show({ t1: CLASS })
    expect(words(0)[0]).toBe('NEXT to task 5')
    show({ t1: RECORDING })
    expect(words(0)[0]).toBe('NEXT LINE')
    tap(0, 0)
    expect(sent()).toEqual([{ tab: 't1', do: 'line.next', seen: '1:1' }])
  })

  it('give a badge from three keys that are nowhere near each other', () => {
    keys = lay(['award', null, 'badges', null, null, null, null, null, null, null, 'not-now'])
    show({ t1: { ...CLASS, counts: { ...CLASS.counts, badges: 1 } } })
    expect(words(0)[0]).toBe('')
    tap(2, 0)
    show({ t1: { ...CLASS, badge: BADGE } })
    expect([0, 2, 10].map((index) => words(0)[index])).toEqual([
      'AWARD',
      'Bug Hunter MAYA',
      'NOT NOW',
    ])
    tap(0, 5000)
    tap(10, 6000)
    expect(sent().map((command) => [command.do, command.seen])).toEqual([
      ['badges.open', undefined],
      ['badges.award', 'r1'],
      ['badges.notNow', 'r1'],
    ])
  })

  it('show the link code on the middle key, or the first there is', () => {
    deck.show({ code: 'K7QP-M4XD' }, 0)
    keys = lay(APPROVED).filter(({ id }) => id !== 7)
    expect(words(0).filter(Boolean)).toHaveLength(1)
    expect(words(0)[0]).toBe('LINK CODE K7QP M4XD')
    keys = [keys.at(-1), keys[4]]
    expect(words(0)[1]).toBe('LINK CODE K7QP M4XD')
  })
})

describe('the answer', () => {
  const pressNeeds = () => {
    show({ t1: CLASS })
    deck.down(keys[NEEDS], 0)
    deck.up(keys[NEEDS], 0)
  }

  it('is said on the key for two seconds', () => {
    pressNeeds()
    show({ t1: { ...CLASS, last: { id: idSent(), ok: false, say: 'TOO LATE' } } })
    expect(words(100)[NEEDS]).toBe('TOO LATE')
    expect(words(2200)[NEEDS]).toBe('MAYA NEEDS YOU')
  })

  it('that never comes is said too', () => {
    pressNeeds()
    expect(words(1900)[NEEDS]).toBe('MAYA NEEDS YOU')
    expect(words(2100)[NEEDS]).toBe('NO ANSWER')
  })

  it('is not waited for once the page has gone', () => {
    pressNeeds()
    show({})
    expect(words(2100).join('')).toBe('OPEN LAUNCHPAD')
    show({ t1: CLASS })
    expect(words(2200)[NEEDS]).toBe('MAYA NEEDS YOU')
  })

  it('is NOT SENT when the press could not leave', async () => {
    press.mockRejectedValue(new Error('no internet'))
    pressNeeds()
    await Promise.resolve()
    await Promise.resolve()
    expect(words(Date.now())[NEEDS]).toBe('NOT SENT')
  })
})
