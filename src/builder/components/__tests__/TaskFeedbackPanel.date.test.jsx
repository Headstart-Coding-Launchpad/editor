import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TaskFeedbackPanel from '../TaskFeedbackPanel'

describe('TaskFeedbackPanel dates', () => {
  it('shows "No date", not "Invalid Date", when submittedAt is missing', () => {
    render(<TaskFeedbackPanel feedback={[{ teacherEmail: 't@example.com', text: 'Hi' }]} />)
    fireEvent.click(screen.getByRole('button', { name: /Teacher Feedback/ }))

    expect(screen.getByText('No date')).toBeInTheDocument()
    expect(screen.queryByText('Invalid Date')).not.toBeInTheDocument()
  })
})
