import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { get, ref, remove, serverTimestamp, set, update } from 'firebase/database'
import { contexts, createTestEnvironment } from './setup.js'

// A tutor's Stream Deck (docs/architecture/stream-deck.md). A child's first name is on it at times,
// so the promise is: only that tutor and the deck they linked can ever see it.

let testEnv, as, tutor, deck, stranger
const TAB = 'decks/admin-1/tabs/t1'
const CLASS = {
  kind: 'class',
  state: 'active',
  usedAt: 1000,
  task: { number: 4, of: 12, startedAt: 1, endsAt: 2 },
  next: 5,
  back: 3,
  counts: { here: 9, done: 5, away: 2, needs: 1, badges: 2, hasCheck: true },
  needs: { ref: 'r1', name: 'Maya' },
  badge: { ref: 'r2', name: 'Leo 2', title: 'Bug Hunter' },
  countdownEndsAt: 5000,
  live: 'noWindow',
  asking: 'mustSee',
  rec: { state: 'off' },
  last: { id: '-Nabc', ok: true, say: '' },
}
const RECORDING = {
  kind: 'recording',
  usedAt: 1000,
  task: { number: 1, of: 3, kind: 'Code' },
  line: { number: 1, of: 2 },
  then: 'line',
  take: 2,
  cuts: 1,
  rec: { state: 'paused', ms: 9000 },
  canPause: true,
  busy: false,
  obs: 'problem',
}
const press = (more) => ({ from: 'deck-1', tab: 't1', do: 'nudge', at: serverTimestamp(), ...more })
const seed = (path, value) =>
  testEnv.withSecurityRulesDisabled((c) => set(ref(c.database(), path), value))

beforeAll(async () => {
  testEnv = await createTestEnvironment()
})
beforeEach(async () => {
  await testEnv.clearDatabase()
  as = contexts(testEnv)
  tutor = as.admin.database()
  deck = testEnv.authenticatedContext('deck-1').database()
  stranger = {
    child: as.student.database(),
    tutor: as.teacher.database(),
    admin: testEnv.authenticatedContext('admin-2', { role: 'admin' }).database(),
    otherDeck: testEnv.authenticatedContext('deck-2').database(),
    nobody: as.anonymous.database(),
  }
  await seed('decks/admin-1/paired/deck-1', { label: 'Desk', pairedAt: 1 })
  await seed(TAB, CLASS)
})
afterAll(() => testEnv.cleanup())

const everyStranger = async (attempt) => {
  for (const db of Object.values(stranger)) await assertFails(attempt(db))
}

describe('what the keys show', () => {
  it('is for the tutor and their linked deck, and nobody else', async () => {
    await assertSucceeds(get(ref(tutor, TAB)))
    await assertSucceeds(get(ref(deck, 'decks/admin-1/tabs')))
    for (const path of ['decks', 'decks/admin-1', 'decks/admin-1/tabs', TAB, `${TAB}/needs/name`])
      await everyStranger((db) => get(ref(db, path)))
  })

  it('stops for a deck the moment it is unlinked', async () => {
    await assertSucceeds(remove(ref(tutor, 'decks/admin-1/paired/deck-1')))
    await assertFails(get(ref(deck, 'decks/admin-1/tabs')))
  })

  it('is written by that tutor only, not even by the deck', async () => {
    await assertSucceeds(set(ref(tutor, TAB), CLASS))
    await assertSucceeds(set(ref(tutor, TAB), RECORDING))
    await everyStranger((db) => set(ref(db, TAB), CLASS))
    await assertFails(set(ref(deck, TAB), CLASS))
    // Their own node, but not an admin account.
    await assertFails(set(ref(stranger.tutor, 'decks/teacher-1/tabs/t1'), CLASS))
    await assertFails(set(ref(stranger.child, 'decks/student-1/tabs/t1'), CLASS))
  })

  it('never holds a surname, or anything not on the list', async () => {
    for (const more of [
      { needs: { ref: 'r1', name: 'Maya Brown' } },
      { needs: { ref: 'r1', name: 'M'.repeat(31) } },
      { needs: { ref: 'r1', name: 'Maya', studentId: 'student-1' } },
      { badge: { ref: 'r1', name: 'Leo', title: 'Bug Hunter', reason: 'Fixed the loop' } },
      { students: { s1: 'Maya' } },
      { state: 'Maya Brown is stuck' },
      { counts: { Maya: 1 } },
      { task: { number: 4, of: 12, title: 'Loops' } },
    ])
      await assertFails(set(ref(tutor, TAB), { ...CLASS, ...more }))
  })

  it('never holds a name while recording', async () => {
    const on = { ...CLASS, rec: { state: 'on' } }
    await assertFails(set(ref(tutor, TAB), on))
    await assertFails(set(ref(tutor, TAB), { ...on, badge: null }))
    await assertFails(set(ref(tutor, TAB), { ...on, needs: null }))
    await assertSucceeds(set(ref(tutor, TAB), { ...on, needs: null, badge: null }))
    await assertFails(set(ref(tutor, `${TAB}/needs`), CLASS.needs))
    await assertFails(set(ref(tutor, TAB), { ...RECORDING, needs: CLASS.needs }))
  })

  it('cannot turn to recording with a name still there', async () => {
    await assertFails(update(ref(tutor, `${TAB}/rec`), { state: 'on' }))
  })
})

describe('a press', () => {
  const at = (id = 'c1') => `decks/admin-1/commands/${id}`

  it('comes from a linked deck, for an open tab, once', async () => {
    await assertSucceeds(set(ref(deck, at()), press({ seen: '4 mustSee' })))
    await assertFails(set(ref(deck, at()), press()))
    await assertFails(set(ref(deck, at('c2')), press({ tab: 't9' })))
    await everyStranger((db) => set(ref(db, at('c3')), press()))
    await everyStranger((db) => set(ref(db, at('c3')), press({ from: 'admin-2' })))
    await assertFails(set(ref(deck, 'decks/admin-2/commands/c1'), press()))
  })

  it('is one of the keys, says who and when truly, and carries nothing else', async () => {
    const all =
      'task.next task.back needs.next badges.open badges.close badges.award badges.notNow ' +
      'countdown.start countdown.add countdown.clear live.start live.stop nudge ' +
      'rec.start rec.pause rec.resume rec.stop line.next line.back go restart'
    for (const [i, what] of all.split(' ').entries())
      await assertSucceeds(set(ref(deck, at(`ok${i}`)), press({ do: what })))
    for (const more of [
      { do: 'session.end' },
      { do: 'taskxnext' },
      { do: 'task.next now' },
      { from: 'deck-2' },
      { at: Date.now() - 60_000 },
      { seen: 'x'.repeat(21) },
      { name: 'Maya' },
    ])
      await assertFails(set(ref(deck, at('bad')), press(more)))
  })

  it('is read and taken away by the tutor only', async () => {
    await assertSucceeds(set(ref(deck, at()), press()))
    await everyStranger((db) => get(ref(db, 'decks/admin-1/commands')))
    await everyStranger((db) => remove(ref(db, at())))
    await assertFails(remove(ref(deck, at())))
    await assertSucceeds(remove(ref(tutor, at())))
  })
})

describe('linking', () => {
  const link = { label: 'Desk', pairedAt: 1 }

  it("is the tutor's to do, and an account that is not an admin cannot have a deck", async () => {
    await assertSucceeds(set(ref(tutor, 'decks/admin-1/paired/deck-2'), link))
    await assertSucceeds(set(ref(tutor, 'decks/admin-1/names'), false))
    await assertFails(set(ref(tutor, 'decks/admin-2/paired/deck-1'), link))
    await assertFails(set(ref(stranger.tutor, 'decks/teacher-1/paired/deck-1'), link))
    await assertFails(set(ref(stranger.otherDeck, 'decks/admin-1/paired/deck-2'), link))
    await assertFails(set(ref(deck, 'decks/admin-1/names'), true))
    await assertFails(set(ref(tutor, 'decks/admin-1/anything'), 1))
  })

  it('a deck can see that it is linked, not what else is', async () => {
    await assertSucceeds(get(ref(deck, 'decks/admin-1/paired/deck-1')))
    await assertFails(get(ref(deck, 'decks/admin-1/paired')))
    await assertSucceeds(get(ref(tutor, 'decks/admin-1/paired')))
  })

  describe('by code', () => {
    const CODE = 'deckPairing/K7QM-4XHP'
    const fresh = () => ({ deckUid: 'deck-1', createdAt: serverTimestamp() })

    it('a deck makes one, and reads its own; nobody can list or guess at others', async () => {
      await assertSucceeds(set(ref(deck, CODE), fresh()))
      await assertSucceeds(get(ref(deck, CODE)))
      await assertFails(get(ref(tutor, 'deckPairing')))
      for (const db of [stranger.child, stranger.tutor, stranger.otherDeck])
        await assertFails(get(ref(db, CODE)))
      await assertFails(set(ref(stranger.otherDeck, CODE), { ...fresh(), deckUid: 'deck-2' }))
      await assertFails(set(ref(deck, 'deckPairing/K7QM-4XHQ'), { ...fresh(), deckUid: 'deck-2' }))
      await assertFails(set(ref(deck, 'deckPairing/short'), fresh()))
    })

    it('an admin claims it once, for themselves', async () => {
      await assertSucceeds(set(ref(deck, CODE), fresh()))
      for (const db of [stranger.child, stranger.tutor, stranger.otherDeck, deck])
        await assertFails(update(ref(db, CODE), { ownerUid: 'admin-1' }))
      await assertFails(update(ref(tutor, CODE), { ownerUid: 'admin-2' }))
      await assertFails(update(ref(tutor, CODE), { ownerUid: 'admin-1', deckUid: 'deck-2' }))
      await assertSucceeds(update(ref(tutor, CODE), { ownerUid: 'admin-1' }))
      await assertFails(update(ref(stranger.admin, CODE), { ownerUid: 'admin-2' }))
      await assertSucceeds(remove(ref(deck, CODE)))
    })

    it('the linking screen claims it and links the deck in one go, or does neither', async () => {
      const link = (uid) => ({
        [`${CODE}/ownerUid`]: uid,
        [`decks/${uid}/paired/deck-3`]: { label: 'Stream Deck', pairedAt: serverTimestamp() },
      })
      const linked = async () => (await get(ref(tutor, 'decks/admin-1/paired/deck-3'))).exists()
      await seed(CODE, { deckUid: 'deck-3', createdAt: Date.now() - 301_000 })
      await assertFails(update(ref(tutor), link('admin-1')))
      expect(await linked()).toBe(false)
      await seed(CODE, { deckUid: 'deck-3', createdAt: Date.now() })
      await assertFails(update(ref(stranger.admin), link('admin-1')))
      await assertFails(update(ref(stranger.tutor), link('teacher-1')))
      await assertSucceeds(update(ref(tutor), link('admin-1')))
      expect(await linked()).toBe(true)
      await assertFails(update(ref(stranger.admin), link('admin-2'))) // it is taken
      await assertSucceeds(
        update(ref(tutor, 'decks/admin-1/paired'), { 'deck-1': null, 'deck-3': null })
      )
    })

    it('runs out after 5 minutes, and the code can then be used again', async () => {
      await seed(CODE, { deckUid: 'deck-1', createdAt: Date.now() - 301_000 })
      await assertFails(update(ref(tutor, CODE), { ownerUid: 'admin-1' }))
      await assertSucceeds(
        set(ref(stranger.otherDeck, CODE), { deckUid: 'deck-2', createdAt: serverTimestamp() })
      )
    })
  })
})
