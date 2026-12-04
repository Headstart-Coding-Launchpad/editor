import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TeacherEndSessionModal from '../TeacherEndSessionModal'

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
})
