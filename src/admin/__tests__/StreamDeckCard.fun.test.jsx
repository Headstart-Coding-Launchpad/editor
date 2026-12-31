import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StreamDeckCard from '../StreamDeckCard'

// Linking a Stream Deck in Admin > Accounts (sketch OK 31 Dec 2026). The Fun moment: he types the
// code on his deck, and the card turns to Linked.

const fake = vi.hoisted(() => ({ data: {}, heard: new Map(), refuse: null, writes: [] }))
vi.mock('../../auth/useAuth', () => ({ useAuth: () => ({ user: { uid: 'ryan' } }) }))
vi.mock('../../shared/firebase', () => ({ db: {} }))
vi.mock('firebase/database', () => {
  const snap = (path) => ({
    val: () => fake.data[path] ?? null,
    exists: () => fake.data[path] != null,
  })
  const tell = (path) => fake.heard.get(path)?.(snap(path))
  // As the real one: shown here at once, and taken back if the rules refuse it.
  async function write(changes) {
    const before = { ...fake.data }
    fake.writes.push(changes)
    Object.assign(fake.data, changes)
    const paths = ['decks/ryan/paired', 'decks/ryan/names']
    for (const [path, value] of Object.entries(changes)) {
      const [, uid] = path.split('/paired/')
      if (uid) fake.data['decks/ryan/paired'] = value && { [uid]: value }
    }
    paths.forEach(tell)
    await Promise.resolve()
    if (!fake.refuse) return
    fake.data = before
    paths.forEach(tell)
    throw fake.refuse
  }
  return {
    ref: (_db, path = '') => path,
    onValue: (path, heard) => {
      fake.heard.set(path, heard)
      heard(snap(path))
      return () => fake.heard.delete(path)
    },
    get: async (path) => {
      if (fake.offline) throw new Error('Client is offline')
      return snap(path)
    },
    set: (path, value) => write({ [path]: value }),
    update: (path, changes) =>
      write(
        Object.fromEntries(
          Object.entries(changes).map(([key, value]) => [path ? `${path}/${key}` : key, value])
        )
      ),
    serverTimestamp: () => Date.parse('2026-12-31T10:00:00Z'),
  }
})

beforeEach(() => {
  Object.assign(fake, { data: {}, refuse: null, writes: [], offline: false })
  fake.data['deckPairing/K7QP-M4XD'] = { deckUid: 'deck1', createdAt: 1 }
})
afterEach(cleanup)

const box = () => screen.getByRole('textbox', { name: 'Code on your deck' })
const type = async (code) => {
  await userEvent.clear(box())
  await userEvent.type(box(), `${code}{Enter}`)
}
const linked = { deck1: { label: 'Stream Deck', pairedAt: Date.parse('2026-12-31T10:00:00Z') } }

it('typing the code on the deck links it, however he types it', async () => {
  render(<StreamDeckCard />)
  await userEvent.type(box(), 'k7qp m4xd')
  expect(box()).toHaveValue('K7QP-M4XD')
  await userEvent.click(screen.getByRole('button', { name: 'Link' }))
  expect(await screen.findByText(/Linked/)).toBeVisible()
  expect(screen.getByText('since 31 Dec')).toBeVisible()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(fake.writes).toEqual([
    {
      'deckPairing/K7QP-M4XD/ownerUid': 'ryan',
      'decks/ryan/paired/deck1': linked.deck1,
    },
  ])
})

it('says so when the code is wrong or has run out, never showing it as linked', async () => {
  render(<StreamDeckCard />)
  const wrong = 'That code is wrong or has run out. Try the one on your deck now.'
  await type('AAAA-AAAA')
  expect(await screen.findByRole('alert')).toHaveTextContent(wrong)
  expect(box()).toHaveValue('AAAA-AAAA')
  expect(box()).toBeInvalid()
  expect(fake.writes).toEqual([])

  await userEvent.type(box(), '{Backspace}')
  expect(screen.queryByRole('alert')).toBeNull()
  let sawLinked = false
  const watch = new MutationObserver(() => (sawLinked ||= !!screen.queryByText(/Linked/)))
  watch.observe(document.body, { childList: true, subtree: true, characterData: true })
  fake.refuse = Object.assign(new Error('refused'), { code: 'PERMISSION_DENIED' }) // over 5 minutes
  await type('K7QP-M4XD')
  expect(await screen.findByRole('alert')).toHaveTextContent(wrong)
  expect(sawLinked).toBe(false)
  watch.disconnect()
})

it('says so when it could not ask', async () => {
  fake.offline = true
  render(<StreamDeckCard />)
  await type('K7QP-M4XD')
  expect(await screen.findByRole('alert')).toHaveTextContent(/connection/)
})

it('first names are on until he unticks them, and Unlink brings the code box back', async () => {
  fake.data['decks/ryan/paired'] = linked
  render(<StreamDeckCard />)
  const names = screen.getByRole('checkbox', { name: 'First names on keys' })
  expect(names).toBeChecked()
  await userEvent.click(names)
  expect(names).not.toBeChecked()
  expect(fake.data['decks/ryan/names']).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Unlink' }))
  expect(box()).toHaveValue('')
  expect(fake.writes.at(-1)).toEqual({ 'decks/ryan/paired/deck1': null })
})

it('follows an unlink made in another tab', async () => {
  fake.data['decks/ryan/paired'] = linked
  render(<StreamDeckCard />)
  await act(async () => {
    fake.data['decks/ryan/paired'] = null
    fake.heard.get('decks/ryan/paired')({ val: () => null, exists: () => false })
  })
  await waitFor(() => expect(box()).toBeVisible())
})
