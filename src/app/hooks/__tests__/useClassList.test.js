import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let fire
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  onSnapshot: vi.fn((_ref, onNext) => {
    fire = onNext
    return () => {}
  }),
}))
vi.mock('../../../shared/firebase', () => ({ firestore: {} }))
vi.mock('../../../shared/roster/rosterService', () => ({ subscribeRoster: vi.fn() }))

const { useClassList } = await import('../useClassRoster')

const CLASSES = [
  { id: 'maple', name: 'Maple', tutorIds: ['tutor-a'] },
  { id: 'oak', name: 'Oak' },
  { id: 'ash', name: 'Ash', tutorIds: ['tutor-a'], archived: true },
]
const emit = () => act(() => fire({ docs: CLASSES.map((c) => ({ id: c.id, data: () => c })) }))

describe('useClassList (the tutor’s class picker)', () => {
  beforeEach(() => {
    fire = null
  })

  it('lists only the active classes Ryan gave this tutor', () => {
    const { result } = renderHook(() => useClassList(true, { uid: 'tutor-a', isAdmin: false }))
    emit()
    expect(result.current).toEqual([{ id: 'maple', name: 'Maple' }])
  })

  it('lists nothing for a tutor with no classes', () => {
    const { result } = renderHook(() => useClassList(true, { uid: 'tutor-b', isAdmin: false }))
    emit()
    expect(result.current).toEqual([])
  })

  it('lists every active class for an admin', () => {
    const { result } = renderHook(() => useClassList(true, { uid: 'ryan', isAdmin: true }))
    emit()
    expect(result.current.map((c) => c.id)).toEqual(['maple', 'oak'])
  })
})
