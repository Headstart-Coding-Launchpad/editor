import { act, cleanup, render, waitFor } from '@testing-library/react'
import { onValue } from 'firebase/database'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuth } from '../../../auth/useAuth'
import { newRecording, startRecording } from '../../recording/recording'
import { writeRecordings } from '../../recording/recordingStore'
import DeckLink from '../DeckLink'
import { createDeckTab } from '../deckTab'

// Who gets a deck at all: a tutor without one must notice nothing and write nothing.

vi.mock('../../../auth/useAuth', () => ({ useAuth: vi.fn() }))
vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {} }))
vi.mock('firebase/database', () => ({ ref: (_db, path) => path, onValue: vi.fn() }))
vi.mock('../deckTab', () => ({ createDeckTab: vi.fn() }))

const CLASS = {
  sessionKey: 'loops-1',
  session: { state: 'active', currentTaskId: 1 },
  lesson: { tasks: [{ id: 1, title: 'Count' }] },
  tasks: [{ id: 1, title: 'Count' }],
  nextTaskId: null,
  students: [{ anonymousId: 's1', displayName: 'Maya Brown', online: true, needsHelp: true }],
  suggestions: [],
  actions: {},
}
let there, shown, close
const tell = (path, value) =>
  act(async () => there.get(path)?.({ exists: () => value != null, val: () => value }))
const linkOne = async () => {
  await tell('decks/ryan/paired', { deck1: { label: 'Desk' } })
  await tell('decks/ryan/names', null)
}

beforeEach(() => {
  localStorage.clear()
  there = new Map()
  onValue.mockImplementation((path, heard) => {
    there.set(path, heard)
    return () => there.delete(path)
  })
  shown = null
  close = vi.fn()
  createDeckTab.mockReturnValue({ show: (keys) => void (shown = keys), used() {}, close })
  useAuth.mockReturnValue({ user: { uid: 'ryan' }, role: 'admin' })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('looks nothing up for a tutor account, a child, or nobody', () => {
  for (const who of [
    { user: { uid: 'joe' }, role: 'teacher' },
    { user: null, role: null },
  ]) {
    useAuth.mockReturnValue(who)
    render(<DeckLink page="class" {...CLASS} />)
  }
  expect(onValue).not.toHaveBeenCalled()
})

it('writes nothing with no deck linked, and draws nothing with one', async () => {
  const { container } = render(<DeckLink page="class" {...CLASS} />)
  await tell('decks/ryan/paired', null)
  await tell('decks/ryan/names', null)
  expect(createDeckTab).not.toHaveBeenCalled()
  await tell('decks/ryan/paired', { deck1: { label: 'Desk' } })
  await waitFor(() => expect(shown?.needs?.name).toBe('Maya'))
  expect(container.innerHTML).toBe('')
  await tell('decks/ryan/paired', null) // unlinked: gone at once
  expect(close).toHaveBeenCalled()
})

it('takes the entry away when the class ends', async () => {
  const { rerender } = render(<DeckLink page="class" {...CLASS} />)
  await linkOne()
  await waitFor(() => expect(shown).toBeTruthy())
  rerender(<DeckLink page="class" {...CLASS} session={{ ...CLASS.session, state: 'ended' }} />)
  expect(close).toHaveBeenCalled()
})

it('shows no name when names are off, or while a lesson is being recorded in any tab', async () => {
  render(<DeckLink page="class" {...CLASS} />)
  await linkOne()
  await waitFor(() => expect(shown?.needs?.name).toBe('Maya'))
  await tell('decks/ryan/names', false)
  expect(JSON.stringify(shown)).not.toContain('Maya')
  expect(shown.counts.needs).toBe(1)
  await tell('decks/ryan/names', true)
  expect(shown.needs.name).toBe('Maya')
  const rec = startRecording(newRecording(CLASS.lesson, 'other-lesson', Date.now()), Date.now())
  await act(async () => writeRecordings('other-lesson', [rec]))
  expect(JSON.stringify(shown)).not.toContain('Maya')
  expect(shown.rec.state).toBe('on')
})

it('a fault in the deck never takes the page with it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  createDeckTab.mockImplementation(() => {
    throw new Error('no')
  })
  const { getByText } = render(
    <>
      <p>The class</p>
      <DeckLink page="class" {...CLASS} />
    </>
  )
  await linkOne()
  await waitFor(() => expect(createDeckTab).toHaveBeenCalled())
  expect(getByText('The class')).toBeTruthy()
})
