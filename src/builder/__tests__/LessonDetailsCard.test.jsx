import React, { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BuilderView from '../views/BuilderView'

// Builder, new blank lesson (sketch OK'd 17 Dec 2026): the lesson's title, ID and level are in a
// "Lesson details" card in the empty area, not only behind the small tab on the left.

// The lesson IDs already in Firestore (lessons/<id>).
const taken = vi.hoisted(() => new Set())
// A lookup held open until the test lets it answer (lessons/<id> -> promise).
const held = vi.hoisted(() => new Map())
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn((_db, _collection, id) => ({ id })),
  getDoc: vi.fn(async (ref) => {
    if (ref.id === 'offline') throw new Error('offline')
    if (held.has(ref.id)) await held.get(ref.id)
    return { exists: () => taken.has(ref.id), data: () => ({}) }
  }),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
  query: vi.fn(),
  setDoc: vi.fn(),
  where: vi.fn(),
  onSnapshot: vi.fn((_ref, next) => {
    next({
      docs: [
        {
          id: 'lvl-1',
          data: () => ({ title: 'Level 1', scopeType: 'collection', scopeId: 'lessons' }),
        },
      ],
    })
    return () => {}
  }),
}))
vi.mock('../../shared/firebase', () => ({ firestore: {} }))
vi.mock('../../auth/useAuth', () => ({ useAuth: () => ({ role: 'admin' }) }))
vi.mock('../../shared/useTypeAssets', () => ({ useTypeAssets: () => ({ defaultSprites: [] }) }))
vi.mock('../../shared/topicLibrary', () => ({
  useTopicLibrary: () => ({ allTopics: [], loading: false, error: null }),
}))
vi.mock('../components/LessonMetaPanel', () => ({ default: () => null }))
vi.mock('../components/TaskList', () => ({ default: () => null }))
vi.mock('../components/ValidationPanel', () => ({ default: () => null }))

let latest = null
function Harness({ start }) {
  const [lesson, setLesson] = useState(start)
  latest = lesson
  return (
    <BuilderView
      lesson={lesson}
      advanced
      onUpdate={(next) => setLesson((prev) => (typeof next === 'function' ? next(prev) : next))}
      onNew={vi.fn()}
      onMarkSaved={vi.fn()}
    />
  )
}

const BLANK = { id: '', type: 'composed', title: '', description: '', version: 0, tasks: [] }

describe('Builder: lesson details on a new lesson', () => {
  beforeEach(() => {
    taken.clear()
    held.clear()
  })

  it('shows the title, ID and level card, and makes the ID from the title', async () => {
    render(<Harness start={BLANK} />)
    const card = screen.getByRole('region', { name: 'Lesson details' })
    fireEvent.change(within(card).getByLabelText('Lesson title'), {
      target: { value: 'Score Game!' },
    })
    expect(latest.title).toBe('Score Game!')
    expect(within(card).getByLabelText(/Lesson ID/)).toHaveValue('score-game')
    expect(latest.id).toBe('score-game')

    // A typed ID keeps the Builder's own rule (lowercase letters, digits and dashes) and stays.
    fireEvent.change(within(card).getByLabelText(/Lesson ID/), { target: { value: 'My Game_2' } })
    expect(latest.id).toBe('mygame2')
    fireEvent.change(within(card).getByLabelText('Lesson title'), { target: { value: 'Other' } })
    expect(latest.id).toBe('mygame2')

    fireEvent.change(within(card).getByLabelText('Level'), { target: { value: 'lvl-1' } })
    expect(latest.levelId).toBe('lvl-1')
    expect(latest.level).toBe('Level 1')

    // Folds away once filled (and the ID is checked as free).
    const done = within(card).getByRole('button', { name: 'Done' })
    await waitFor(() => expect(done).toBeEnabled())
    fireEvent.click(done)
    expect(screen.queryByRole('region', { name: 'Lesson details' })).toBeNull()
  })

  it('never takes an ID another lesson has: a made ID gets -2, a typed one blocks Done', async () => {
    taken.add('score-game')
    render(<Harness start={BLANK} />)
    const card = screen.getByRole('region', { name: 'Lesson details' })
    const done = within(card).getByRole('button', { name: 'Done' })
    fireEvent.change(within(card).getByLabelText('Lesson title'), {
      target: { value: 'Score Game' },
    })
    expect(done).toBeDisabled()
    await waitFor(() => expect(latest.id).toBe('score-game-2'))
    await waitFor(() => expect(done).toBeEnabled())

    fireEvent.change(within(card).getByLabelText(/Lesson ID/), { target: { value: 'score-game' } })
    expect(await within(card).findByText(/already has this ID/)).toBeInTheDocument()
    expect(done).toBeDisabled()
    expect(latest.id).toBe('score-game')

    fireEvent.change(within(card).getByLabelText(/Lesson ID/), { target: { value: 'score-two' } })
    await waitFor(() => expect(done).toBeEnabled())
    expect(within(card).queryByText(/already has this ID/)).toBeNull()
  })

  it('follows the title again once a typed ID is emptied', () => {
    render(<Harness start={BLANK} />)
    const card = screen.getByRole('region', { name: 'Lesson details' })
    fireEvent.change(within(card).getByLabelText(/Lesson ID/), { target: { value: 'mine' } })
    fireEvent.change(within(card).getByLabelText(/Lesson ID/), { target: { value: '' } })
    expect(within(card).getByRole('button', { name: 'Done' })).toBeDisabled()
    fireEvent.change(within(card).getByLabelText('Lesson title'), { target: { value: 'New Name' } })
    expect(latest.id).toBe('new-name')
  })

  it('stays out of the way on a lesson that already has a title and ID', () => {
    render(<Harness start={{ ...BLANK, id: 'score-game', title: 'Score Game' }} />)
    expect(screen.queryByRole('region', { name: 'Lesson details' })).toBeNull()
    expect(screen.getByText(/Select a task from the left panel/)).toBeInTheDocument()
  })
  it('says so when the ID cannot be checked, and lets Done through', async () => {
    render(<Harness start={BLANK} />)
    const card = screen.getByRole('region', { name: 'Lesson details' })
    fireEvent.change(within(card).getByLabelText('Lesson title'), { target: { value: 'Offline' } })
    expect(await within(card).findByText(/Could not check this ID/)).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Done' })).toBeEnabled()
  })

  it("does not call a lesson's own stored ID a clash (a loaded lesson with no title)", async () => {
    taken.add('score-game')
    render(<Harness start={{ ...BLANK, id: 'score-game' }} />)
    const card = screen.getByRole('region', { name: 'Lesson details' })
    fireEvent.change(within(card).getByLabelText('Lesson title'), {
      target: { value: 'Score Game' },
    })
    await waitFor(() => expect(within(card).getByRole('button', { name: 'Done' })).toBeEnabled())
    expect(within(card).queryByText(/already has this ID/)).toBeNull()
    expect(latest.id).toBe('score-game')
  })

  it('drops a check the author has moved on from (a newer ID wins)', async () => {
    const { getDoc } = await import('firebase/firestore')
    let answer
    held.set('first', new Promise((resolve) => (answer = resolve)))
    taken.add('first')
    render(<Harness start={BLANK} />)
    const card = screen.getByRole('region', { name: 'Lesson details' })
    fireEvent.change(within(card).getByLabelText('Lesson title'), { target: { value: 'First' } })
    await waitFor(() => expect(getDoc).toHaveBeenCalledWith({ id: 'first' }))
    fireEvent.change(within(card).getByLabelText('Lesson title'), { target: { value: 'Second' } })
    answer()
    const done = within(card).getByRole('button', { name: 'Done' })
    await waitFor(() => expect(done).toBeEnabled())
    expect(latest.id).toBe('second')
  })
})
