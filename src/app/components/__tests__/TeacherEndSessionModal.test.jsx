import React from 'react'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TeacherEndSessionModal, { END_WAIT_MS, useEndRun } from '../TeacherEndSessionModal'

function renderModal(overrides = {}) {
  const props = {
    onClose: vi.fn(),
    onEnd: vi.fn(),
    onEndAndGoHome: vi.fn(),
    ...overrides,
  }
  render(<TeacherEndSessionModal {...props} />)
  return props
}

describe('TeacherEndSessionModal', () => {
  it('renders the confirmation heading and message', () => {
    renderModal()
    expect(screen.getByRole('heading', { name: 'End Session?' })).toBeInTheDocument()
    expect(screen.getByText(/end the session for all students/i)).toBeInTheDocument()
  })

  it('calls onClose when Cancel is clicked', () => {
    const props = renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it('calls onEnd when End Session is clicked', () => {
    const props = renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'End Session' }))
    expect(props.onEnd).toHaveBeenCalledOnce()
  })

  it('calls onEndAndGoHome when End & Go to Home is clicked', () => {
    const props = renderModal()
    fireEvent.click(screen.getByRole('button', { name: /End.*Go to Home/i }))
    expect(props.onEndAndGoHome).toHaveBeenCalledOnce()
  })

  it('does not close when the overlay backdrop is clicked', () => {
    const props = renderModal()
    fireEvent.click(
      screen.getByRole('button', { name: 'Cancel' }).closest('.teacher-end-modal__overlay')
    )
    expect(props.onClose).not.toHaveBeenCalled()
  })
  it('says so when ending fails, and lets the tutor try again', async () => {
    const onEnd = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce()
    renderModal({ onEnd })
    fireEvent.click(screen.getByRole('button', { name: 'End Session' }))
    expect(screen.getByRole('button', { name: 'End Session' })).toBeDisabled()
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not end the class/i)
    fireEvent.click(screen.getByRole('button', { name: 'End Session' }))
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // The connection drops mid-end: the save and the end never answer.
  describe('when ending never answers', () => {
    afterEach(() => vi.useRealTimers())
    const never = () => vi.fn(() => new Promise(() => {}))

    it('keeps Cancel usable, and Cancel stops the class being ended later', () => {
      const props = renderModal({ onEnd: never() })
      fireEvent.click(screen.getByRole('button', { name: 'End Session' }))
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
      const wanted = props.onEnd.mock.calls[0][0]
      expect(wanted()).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(props.onClose).toHaveBeenCalledOnce()
      expect(wanted()).toBe(false)
    })

    it('says it could not end after a wait, and a second press waits on the same end', async () => {
      vi.useFakeTimers()
      const props = renderModal({ onEnd: never() })
      fireEvent.click(screen.getByRole('button', { name: 'End Session' }))
      await act(async () => vi.advanceTimersByTime(END_WAIT_MS))
      expect(screen.getByRole('alert')).toHaveTextContent(/could not end the class/i)
      expect(screen.getByRole('button', { name: 'End Session' })).toBeEnabled()
      fireEvent.click(screen.getByRole('button', { name: /End.*Go to Home/i }))
      expect(props.onEnd).toHaveBeenCalledOnce()
      expect(props.onEndAndGoHome).not.toHaveBeenCalled()
    })
  })
})

// TeacherView keeps one run, so it outlives the dialog closing and opening again.
describe('useEndRun', () => {
  it('runs one end at a time, a press after Cancel wants it again, and a finished run frees it', async () => {
    let finish
    const action = vi.fn(() => new Promise((resolve) => (finish = resolve)))
    const { result } = renderHook(() => useEndRun())
    const first = result.current.start(action)
    result.current.cancel()
    expect(action.mock.calls[0][0]()).toBe(false)
    expect(result.current.start(action)).toBe(first)
    expect(action).toHaveBeenCalledOnce()
    expect(action.mock.calls[0][0]()).toBe(true)
    finish()
    await first
    result.current.start(action)
    expect(action).toHaveBeenCalledTimes(2)
  })
})
