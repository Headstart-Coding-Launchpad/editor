import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, afterEach } from 'vitest'
import FeedbackPanel from '../FeedbackPanel.jsx'
import { resetAdminSnapshots } from '../adminSnapshots'

const updateDocMock = vi.fn()
const snapshotErrors = { current: null }
const platformDocs = { current: null }
const limitMock = vi.fn((n) => ({ limit: n }))
const platformListeners = { current: [] }
const lessonDocs = { current: [] }

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({ kind: 'platform' })),
  collectionGroup: vi.fn(() => ({ kind: 'lessonFeedback' })),
  doc: vi.fn((...args) => args),
  orderBy: vi.fn(() => ({})),
  query: vi.fn((q) => q),
  limit: (...args) => limitMock(...args),
  updateDoc: (...args) => updateDocMock(...args),
  onSnapshot: (q, next, onError) => {
    if (q?.kind !== 'lessonFeedback') platformListeners.current.push({ next, onError })
    if (snapshotErrors.current) {
      onError?.(new Error(snapshotErrors.current))
    } else if (q?.kind === 'lessonFeedback') {
      next({ docs: lessonDocs.current })
    } else if (platformDocs.current) {
      next({ docs: platformDocs.current })
    } else {
      next({
        docs: [
          {
            id: 'fb1',
            data: () => ({
              teacherEmail: 't@example.com',
              submittedAt: Date.now(),
              text: 'Great platform!',
              archived: false,
            }),
          },
        ],
      })
    }
    return () => {}
  },
}))
vi.mock('../../shared/firebase', () => ({ firestore: {} }))

describe('FeedbackPanel — destructive delete confirmation', () => {
  afterEach(() => {
    resetAdminSnapshots()
    updateDocMock.mockReset()
    limitMock.mockClear()
    platformDocs.current = null
    snapshotErrors.current = null
    vi.restoreAllMocks()
  })

  it('does not archive feedback when the confirmation is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)

    fireEvent.click(screen.getByTitle('Archive feedback'))

    expect(window.confirm).toHaveBeenCalled()
    expect(updateDocMock).not.toHaveBeenCalled()
  })

  it('archives feedback once the confirmation is accepted', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)

    fireEvent.click(screen.getByTitle('Archive feedback'))

    expect(updateDocMock).toHaveBeenCalledTimes(1)
  })

  it('shows an error instead of an empty list when a listener fails', () => {
    snapshotErrors.current = 'Missing or insufficient permissions.'
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)

    expect(
      screen.getByText(/Could not load platform feedback: Missing or insufficient/)
    ).toBeInTheDocument()
  })

  it('shows an error when archiving fails', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    updateDocMock.mockRejectedValue(new Error('permission-denied'))
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)

    fireEvent.click(screen.getByTitle('Archive feedback'))

    await waitFor(() =>
      expect(
        screen.getByText(/Could not archive the feedback: permission-denied/)
      ).toBeInTheDocument()
    )
  })
})

describe('FeedbackPanel — reads a page at a time', () => {
  afterEach(() => {
    resetAdminSnapshots()
    platformListeners.current = []
    snapshotErrors.current = null
    limitMock.mockClear()
    platformDocs.current = null
  })

  it('reads the newest 30 platform feedback items, with Load more for 30 more', () => {
    platformDocs.current = Array.from({ length: 30 }, (_, i) => ({
      id: `fb${i}`,
      data: () => ({ teacherEmail: 't@example.com', submittedAt: 1000 - i, text: `Note ${i}` }),
    }))
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)
    expect(limitMock).toHaveBeenLastCalledWith(30)

    fireEvent.click(screen.getByRole('button', { name: 'Load more feedback' }))
    expect(limitMock).toHaveBeenLastCalledWith(60)
  })

  const page = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: `fb${i}`,
      data: () => ({ teacherEmail: 't@example.com', submittedAt: 1000 - i, text: `Note ${i}` }),
    }))

  it('keeps Load more when archiving or deleting shrinks a full page', () => {
    platformDocs.current = page(30)
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)
    act(() => platformListeners.current.at(-1).next({ docs: page(29) }))
    expect(screen.getByRole('button', { name: 'Load more feedback' })).toBeInTheDocument()
  })

  it('offers Retry, not nothing, when the bigger page fails to load', () => {
    platformDocs.current = page(30)
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)
    platformDocs.current = null
    snapshotErrors.current = 'quota'
    fireEvent.click(screen.getByRole('button', { name: 'Load more feedback' }))
    expect(screen.getByText('Note 0')).toBeInTheDocument()

    snapshotErrors.current = null
    platformDocs.current = page(45)
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading more feedback' }))
    expect(limitMock).toHaveBeenLastCalledWith(60)
    expect(screen.getByText('Note 44')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /more feedback/ })).not.toBeInTheDocument()
  })

  it('offers no Load more when everything fits', () => {
    render(<FeedbackPanel subtab="platform" onSubtabChange={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Load more feedback' })).not.toBeInTheDocument()
  })
})

describe('FeedbackPanel — submittedAt shapes', () => {
  afterEach(() => {
    resetAdminSnapshots()
    lessonDocs.current = []
  })

  const when = Date.UTC(2026, 5, 1, 12)
  const entry = (id, submittedAt) => ({
    id,
    ref: { parent: { parent: { id: 'lesson1' } } },
    data: () => ({ teacherEmail: 't@example.com', text: id, submittedAt }),
  })

  it('shows a date for every readable shape and "No date" otherwise', () => {
    lessonDocs.current = [
      entry('number', when),
      entry('timestamp', { toMillis: () => when }),
      entry('plain', { seconds: when / 1000, nanoseconds: 0 }),
      entry('exported', { _seconds: when / 1000, _nanoseconds: 0 }),
      entry('iso', new Date(when).toISOString()),
      entry('missing', undefined),
      entry('junk', 'not a date'),
    ]
    render(<FeedbackPanel subtab="lesson" onSubtabChange={vi.fn()} />)

    expect(screen.queryByText('Invalid Date')).not.toBeInTheDocument()
    expect(screen.getAllByText(new Date(when).toLocaleString())).toHaveLength(5)
    expect(screen.getAllByText('No date')).toHaveLength(2)
  })

  it('sorts lesson feedback newest first across shapes, undated last', () => {
    lessonDocs.current = [
      entry('undated', undefined),
      entry('older', when - 1000),
      entry('newest', { toMillis: () => when }),
      entry('middle', new Date(when - 500).toISOString()),
    ]
    render(<FeedbackPanel subtab="lesson" onSubtabChange={vi.fn()} />)

    const order = screen.getAllByText(/^(undated|older|newest|middle)$/).map((el) => el.textContent)
    expect(order).toEqual(['newest', 'middle', 'older', 'undated'])
  })
})
