import React, { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import BuilderView from '../views/BuilderView'

// Builder, new blank lesson (sketch OK'd 17 Dec 2026): the lesson's title, ID and level are in a
// "Lesson details" card in the empty area, not only behind the small tab on the left.

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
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
  it('shows the title, ID and level card, and makes the ID from the title', () => {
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

    // Folds away once filled.
    fireEvent.click(within(card).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('region', { name: 'Lesson details' })).toBeNull()
  })

  it('stays out of the way on a lesson that already has a title and ID', () => {
    render(<Harness start={{ ...BLANK, id: 'score-game', title: 'Score Game' }} />)
    expect(screen.queryByRole('region', { name: 'Lesson details' })).toBeNull()
    expect(screen.getByText(/Select a task from the left panel/)).toBeInTheDocument()
  })
})
