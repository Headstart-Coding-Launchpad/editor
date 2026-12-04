import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let fire
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  doc: vi.fn((_db, col, id) => ({ col, id })),
  onSnapshot: vi.fn((_ref, onNext) => {
    fire = onNext
    return () => {}
  }),
}))
vi.mock('../../../shared/firebase', () => ({ firestore: {} }))
vi.mock('../../../shared/roster/rosterService', () => ({ subscribeRoster: vi.fn() }))

const { useClassList, useClassRoster } = await import('../useClassRoster')
const { subscribeRoster } = await import('../../../shared/roster/rosterService')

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
    const { result } = renderHook(() => useClassList(true, 'tutor-a', 'teacher'))
    emit()
    expect(result.current).toEqual([{ id: 'maple', name: 'Maple' }])
  })

  it('lists nothing for a tutor with no classes', () => {
    const { result } = renderHook(() => useClassList(true, 'tutor-b', 'teacher'))
    emit()
    expect(result.current).toEqual([])
  })

  it('lists every active class for an admin', () => {
    const { result } = renderHook(() => useClassList(true, 'ryan', 'admin'))
    emit()
    expect(result.current.map((c) => c.id)).toEqual(['maple', 'oak'])
  })
})

describe('useClassRoster when the class is not open to the tutor', () => {
  const denied = { code: 'permission-denied', message: 'Missing or insufficient permissions.' }
  const classSnap = (tutorIds) => act(() => fire({ data: () => ({ name: 'Maple', tutorIds }) }))

  beforeEach(() => {
    fire = null
    subscribeRoster.mockReset()
  })

  it('reports the refusal, then opens the list once an admin gives the class, with no reload', () => {
    subscribeRoster
      .mockImplementationOnce((_id, _onChange, onError) => {
        onError(denied)
        return () => {}
      })
      .mockImplementationOnce((_id, onChange) => {
        onChange([{ id: 'r1', displayName: 'Jamie B.' }])
        return () => {}
      })
    const { result } = renderHook(() => useClassRoster('maple'))
    expect(result.current.error).toBe(denied)
    expect(result.current.roster).toEqual([])

    classSnap([]) // the class as it is now: nothing to retry
    expect(subscribeRoster).toHaveBeenCalledTimes(1)
    classSnap(['tutor-a']) // an admin ticks the tutor
    expect(subscribeRoster).toHaveBeenCalledTimes(2)
    expect(result.current.error).toBeNull()
    expect(result.current.roster).toEqual([{ id: 'r1', displayName: 'Jamie B.' }])
  })
})
