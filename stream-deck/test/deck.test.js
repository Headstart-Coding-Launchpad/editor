import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDeck } from '../src/deck.js'
import { draw } from '../src/draw.js'
import { APPROVED, KEYS } from '../src/keys.js'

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
  actions.map((action, index) => {
    const key = KEYS.find(({ id }) => id === action)
    return {
      id: index,
      at: { row: Math.floor(index / 5), column: index % 5 },
      ...(key && { job: key.id, page: key.page }),
    }
  })
// His two profiles. Elgato gives the keys of each their own ids.
const CLASS_KEYS = lay(APPROVED.class)
const REC_KEYS = lay(APPROVED.recording).map((key) => ({ ...key, id: key.id + 100 }))
const NEEDS = 2
const COUNTDOWN = 5
const NEXT = 14

let press
let deck
let keys
const words = (now, on = keys) =>
  deck.look(on, now).map((picture) => (picture ? /aria-label="([^"]*)"/.exec(picture)[1] : ''))
const show = (tabs) => deck.show({ tabs }, 0)
const sent = () => press.mock.calls.map(([{ tab, do: what, seen }]) => ({ tab, do: what, seen }))
const idSent = () => press.mock.calls.at(-1)[0].id

beforeEach(() => {
  press = vi.fn(() => Promise.resolve())
  deck = createDeck({ press })
  keys = CLASS_KEYS
})

describe('what is on the keys', () => {
  it('is dark until it knows, then the code, then the page used last', () => {
    expect(words(0).join('')).toBe('')
    deck.show({ code: 'K7QP-M4XD' }, 0)
    expect(words(0)[7]).toBe('LINK CODE K7QP M4XD')
    show({})
    expect(words(0)[7]).toBe('OPEN LAUNCHPAD')
  })

  it('is its own page on each key, whichever was used last', () => {
    for (const usedAt of [50, 200]) {
      show({ t1: CLASS, t2: { ...RECORDING, usedAt } })
      expect(words(0)[NEXT]).toBe('NEXT to task 5')
      expect(words(0, REC_KEYS)[NEXT]).toBe('NEXT LINE')
    }
  })

  it('follows the class, or the recording, he used last', () => {
    show({ t1: CLASS, t2: { ...CLASS, usedAt: 200, next: 7 } })
    expect(words(0)[NEXT]).toBe('NEXT to task 7')
  })

  it('says on one key what is not open, when that leaves every key dark', () => {
    show({ t1: CLASS })
    expect(words(0, REC_KEYS).filter(Boolean)).toEqual(['NO RECORDING OPEN'])
    expect(words(0, REC_KEYS)[7]).toBe('NO RECORDING OPEN')
    show({ t2: RECORDING })
    expect(words(0).filter(Boolean)).toEqual(['NO CLASS OPEN'])
    expect(words(0)[7]).toBe('NO CLASS OPEN')
  })

  it('says nothing about it where some keys have their page', () => {
    keys = lay(['task', 'rec-time', 'go-live'])
    show({ t2: RECORDING })
    expect(words(0)).toEqual(['', 'NOT RECORDING', ''])
  })

  it('has the code and messages on either profile', () => {
    for (const on of [CLASS_KEYS, REC_KEYS]) {
      deck.show({ code: 'K7QP-M4XD' }, 0)
      expect(words(0, on)[7]).toBe('LINK CODE K7QP M4XD')
      show({})
      expect(words(0, on)[7]).toBe('OPEN LAUNCHPAD')
      deck.show({ lost: true }, 0)
      expect(words(0, on)[7]).toMatch(/CAN'T REACH/)
    }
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

  it('leaves the bottom row his two keys on both profiles', () => {
    for (const [entry, on] of [
      [CLASS, CLASS_KEYS],
      [RECORDING, REC_KEYS],
    ]) {
      show({ t1: entry })
      expect(words(0, on).slice(11, 13)).toEqual(['', ''])
    }
  })

  it('draws a name cut through an emoji', () => {
    const picture = draw({ lines: [['MAYA \ud83d', 20]] })
    expect(() => encodeURIComponent(picture)).not.toThrow()
  })
})

describe('a press', () => {
  it('goes when the finger lifts, for the page and face it was put down on', () => {
    keys = REC_KEYS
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

  it('held long enough is the hold, even if let go before the deck looked', () => {
    show({ t1: { ...CLASS, countdownEndsAt: 95_000 } })
    deck.down(keys[COUNTDOWN], 0)
    deck.look(keys, 450)
    deck.up(keys[COUNTDOWN], 520)
    deck.down(keys[NEXT], 1000)
    deck.up(keys[NEXT], 1500)
    expect(sent().map((command) => command.do)).toEqual(['countdown.clear', 'task.next'])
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
    keys = lay([...APPROVED.class].reverse())
    show({ t1: CLASS })
    expect(words(0)[0]).toBe('NEXT to task 5')
    keys = lay([...APPROVED.recording].reverse())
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
    keys = CLASS_KEYS.filter(({ id }) => id !== 7)
    expect(words(0).filter(Boolean)).toHaveLength(1)
    expect(words(0)[0]).toBe('LINK CODE K7QP M4XD')
    keys = [keys.at(-1), keys[3]]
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

  it('that never comes is said too, once LaunchPad has had all its time', () => {
    // 3 seconds to arrive, then the presentation window's 1.5 to hear and 10 to finish.
    pressNeeds()
    expect(words(14_500)[NEEDS]).toBe('MAYA NEEDS YOU')
    expect(words(15_100)[NEEDS]).toBe('NO ANSWER')
  })

  it('is not waited for once the page has gone', () => {
    pressNeeds()
    show({})
    expect(words(16_000).join('')).toBe('OPEN LAUNCHPAD')
    show({ t1: CLASS })
    expect(words(16_100)[NEEDS]).toBe('MAYA NEEDS YOU')
  })

  it('is NOT SENT when the press could not leave', async () => {
    press.mockRejectedValue(new Error('no internet'))
    pressNeeds()
    await Promise.resolve()
    await Promise.resolve()
    expect(words(Date.now())[NEEDS]).toBe('NOT SENT')
  })
})

describe('recording the class', () => {
  const REC = 4
  const NEXT_PRESS = 9
  const recording = (more) => {
    show({}) // the last press is not waited for any more
    words(0)
    show({ t1: { ...CLASS, needs: undefined, obs: 'on', ...more } })
  }
  const both = (now) => [REC, NEXT_PRESS].map((index) => words(now)[index])
  const tap = (index, now = 0) => {
    deck.down(keys[index], now)
    deck.up(keys[index], now)
    return sent().at(-1).do
  }

  it('is dark until OBS is linked', () => {
    show({ t1: CLASS })
    expect(both(0)).toEqual(['', ''])
  })

  it('shows what it is doing, and the press that comes next', () => {
    recording({ state: 'waiting' })
    expect(both(0)).toEqual(['off', 'START class'])
    expect(tap(NEXT_PRESS)).toBe('rec.start')

    recording({ canPause: true, rec: { state: 'on', since: 0 } })
    expect(both(250_000)).toEqual(['4:10', 'YOUR GO'])
    expect(tap(NEXT_PRESS)).toBe('go')
    expect(tap(REC)).toBe('rec.pause')

    recording({ canPause: true, rec: { state: 'paused', ms: 250_000 } })
    expect(both(0)).toEqual(['their go', 'GO LIVE'])

    recording({ live: 'on', canPause: true, rec: { state: 'on', since: 0 } })
    expect(both(302_000)).toEqual(['5:02', 'LIVE hold to stop'])

    recording({ live: 'child', canPause: false, rec: { state: 'paused', ms: 1 } })
    expect(both(0)).toEqual(['PAUSED', 'no names'])
  })

  it('flashes when he paused it and forgot', () => {
    recording({ canPause: true, rec: { state: 'paused', ms: 1, since: 0 } })
    expect(both(119_000)).toEqual(['PAUSED', 'RECORD'])
    expect(both(120_000)).toEqual(['STILL PAUSED', 'RECORD'])
    expect(deck.look([keys[REC]], 120_000)).not.toEqual(deck.look([keys[REC]], 120_500))
    expect(tap(NEXT_PRESS)).toBe('rec.resume')
  })

  it('says to check OBS, and still starts the class', () => {
    recording({ obs: 'problem', state: 'waiting' })
    expect(both(0)).toEqual(['CHECK OBS', 'START class'])
    recording({ obs: 'problem' })
    expect(both(0)).toEqual(['CHECK OBS', ''])
  })
})
