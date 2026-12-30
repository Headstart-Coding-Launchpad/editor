// A child types a short answer, the page reloads before they press Submit: their words are
// still in the box. The words come back from the draft the tutor already sees.
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ActivityHost from '../ActivityHost.jsx'

const task = { id: 't1', taskType: 'quiz', quizType: 'short_answer', question: 'Why?' }
const activity = (savedDraft) => ({
  task,
  state: null,
  onChange: vi.fn(),
  onSubmit: vi.fn(),
  onDraft: vi.fn(),
  savedDraft,
})
const host = (savedDraft) => <ActivityHost task={task} activity={activity(savedDraft)} />
const box = () => screen.getByRole('textbox')

describe('an unsent short answer after a reload', () => {
  it('is back in the box', () => {
    render(host('because loops repeat'))
    expect(box()).toHaveValue('because loops repeat')
  })

  it('is back when the class session arrives a moment after the page', () => {
    const { rerender } = render(host(null))
    rerender(host('because loops repeat'))
    expect(box()).toHaveValue('because loops repeat')
  })

  it('beats the answer already sent, when they were changing it', () => {
    const sent = { ...activity('a better reason'), state: 'first reason' }
    const { rerender } = render(<ActivityHost task={task} activity={{ ...sent, state: null }} />)
    rerender(<ActivityHost task={task} activity={sent} />)
    expect(box()).toHaveValue('a better reason')
  })

  it('is not shown to the child as if it had been received', () => {
    const sent = { ...activity('a new idea'), state: 'first reason' }
    render(<ActivityHost task={task} activity={sent} result={{ submitted: true }} />)
    expect(screen.getByRole('status')).toHaveTextContent('first reason')
  })

  it('never overwrites what the child is typing, or refills a box they emptied', () => {
    const { rerender } = render(host(null))
    fireEvent.change(box(), { target: { value: 'new' } })
    rerender(host('old words'))
    expect(box()).toHaveValue('new')
    fireEvent.change(box(), { target: { value: '' } })
    rerender(host('ne'))
    expect(box()).toHaveValue('')
  })
})
