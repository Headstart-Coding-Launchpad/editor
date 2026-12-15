import React, { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ActivityView } from '../../ActivityHost.jsx'
import { getActivityUi } from '../../registry.js'
import definition from '../definition.js'

// Fun moment (marked-line quizzes, sketch OK'd by Ryan 24 Nov 2026; one-answer change OK'd 15 Dec):
// a child reads a five-line program and taps the line they think is wrong. When one line is the
// answer the tap marks it at once: the right line green with "Yes!" and why, a wrong one amber with
// one line saying why, and no button at all (tapping another line just marks that one). Two-line
// questions take both picks, then Check, and Try again after a miss.
// The host below behaves like useActivityState: a pick is an in-progress change (mirrored to the
// tutor as currentAnswer), a final answer is graded by the definition.

const TASK = {
  id: 't2',
  title: 'Which line is wrong?',
  taskType: 'quiz',
  quizType: 'code_lines',
  explainer: 'This program should print `Hello, Ava!` but it crashes. Which line is wrong?',
  language: 'python',
  code: 'name = "Ava"\nprint("Hello, " + name)\nprint("Welcome" + 5)\nprint("Bye")\nprint("Done")',
  correctLines: [3],
  explanation: 'Line 3 tries to add a word and a number, and Python cannot.',
  lineFeedback: { 4: 'Line 4 is fine: it prints a word.' },
}

const TWO = {
  ...TASK,
  id: 't3',
  title: 'Which 2 lines are wrong?',
  code: 'name = "Ava"\nage = 10\nprint("Hello, " + name)\nprint("Age: " + age)\nprint("Bye"',
  correctLines: [4, 5],
  lineFeedback: {},
}

// `sent` gets every answer; `results` every final answer's pass or fail, as the host marks it.
function Host({ task, sent = [], results = [], saved = '' }) {
  const [state, setState] = useState(saved)
  const [result, setResult] = useState(null)
  return (
    <ActivityView
      task={task}
      state={state}
      result={result}
      onChange={(next) => {
        sent.push(next)
        setState(next)
      }}
      onSubmit={(next) => {
        const passed = definition.grade(task, next).passed
        sent.push(next)
        results.push(passed)
        setState(next)
        setResult({ submitted: true, passed })
      }}
    />
  )
}

const line = (n) => screen.getByRole('option', { name: new RegExp(`^Line ${n}:`) })
const check = () => screen.getByRole('button', { name: 'Check' })
const noButtons = () => expect(screen.queryByRole('button')).not.toBeInTheDocument()

describe('Click-the-line quiz: one answer, a tap marks it', () => {
  it('shows numbered, tappable lines and no button: the lines are the action', () => {
    render(<Host task={TASK} />)
    const list = screen.getByRole('listbox')
    expect(within(list).getAllByRole('option')).toHaveLength(5)
    expect(list).not.toHaveAttribute('aria-multiselectable')
    expect(line(3)).toHaveAccessibleName('Line 3: print("Welcome" + 5)')
    expect(screen.getByText('Tap a line to pick it.')).toBeInTheDocument()
    noButtons()
  })

  it('tapping the right line marks it green with "Yes!" and why, at once, and the lines lock', async () => {
    const user = userEvent.setup()
    const results = []
    render(<Host task={TASK} results={results} />)
    await user.click(line(3))
    expect(results).toEqual([true])
    expect(line(3)).toHaveAttribute('data-verdict', 'right')
    expect(within(line(3)).getByText('✓ Yes!')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Yes! Line 3 tries to add a word and a number, and Python cannot.'
    )
    noButtons()
    await user.click(line(1))
    expect(line(1)).toHaveAttribute('aria-selected', 'false')
    expect(results).toEqual([true])
  })

  it('a wrong tap goes amber with one line saying why, without giving the answer away', async () => {
    const user = userEvent.setup()
    render(<Host task={TASK} />)
    await user.click(line(4))
    expect(line(4)).toHaveAttribute('data-verdict', 'wrong')
    expect(within(line(4)).getByText('Your pick')).toBeInTheDocument()
    expect(line(3)).not.toHaveAttribute('data-verdict')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Not quite. Line 4 is fine: it prints a word.'
    )
    noButtons()
  })

  it('a wrong tap, then the right one: just tap again, and it passes', async () => {
    const user = userEvent.setup()
    const sent = []
    const results = []
    render(<Host task={TASK} sent={sent} results={results} />)
    await user.click(line(4))
    await user.click(line(2))
    expect(line(4)).not.toHaveAttribute('data-verdict')
    expect(line(2)).toHaveAttribute('data-verdict', 'wrong')
    await user.click(line(3))
    expect(line(2)).not.toHaveAttribute('data-verdict')
    expect(line(3)).toHaveAttribute('data-verdict', 'right')
    expect(screen.getByRole('status')).toHaveTextContent(/^Yes!/)
    expect(sent).toEqual(['4', '2', '3'])
    expect(results).toEqual([false, false, true])
  })

  it('a wrong tap with no words written for that line says try another, never the explanation', async () => {
    const user = userEvent.setup()
    render(<Host task={TASK} />)
    await user.click(line(2))
    expect(screen.getByRole('status')).toHaveTextContent('Not quite. Try another line.')
    expect(screen.getByRole('status')).not.toHaveTextContent(/Line 3/)
  })

  it('a pick saved with no mark (the old Check flow) asks for one more tap, which marks it', async () => {
    const user = userEvent.setup()
    const results = []
    render(<Host task={TASK} saved="4" results={results} />)
    expect(line(4)).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Tap your line again to check it.')
    await user.click(line(4))
    expect(results).toEqual([false])
    expect(line(4)).toHaveAttribute('data-verdict', 'wrong')
  })

  it('tapping the marked wrong line again sends nothing new', async () => {
    const user = userEvent.setup()
    const sent = []
    render(<Host task={TASK} sent={sent} />)
    await user.click(line(4))
    await user.click(line(4))
    expect(sent).toEqual(['4'])
    expect(line(4)).toHaveAttribute('data-verdict', 'wrong')
  })

  it('works from the keyboard: arrows move, Space or Enter marks the line', () => {
    render(<Host task={TASK} />)
    line(1).focus()
    fireEvent.keyDown(line(1), { key: 'ArrowDown' })
    expect(line(2)).toHaveFocus()
    fireEvent.keyDown(line(2), { key: ' ' })
    expect(line(2)).toHaveAttribute('data-verdict', 'wrong')
    fireEvent.keyDown(line(2), { key: 'ArrowDown' })
    expect(line(3)).toHaveFocus()
    fireEvent.keyDown(line(3), { key: 'Enter' })
    expect(line(3)).toHaveAttribute('data-verdict', 'right')
    expect(line(3)).toHaveAttribute('aria-selected', 'true')
    expect(line(2)).toHaveAttribute('aria-selected', 'false')
  })

  it('Home and End jump to the first and last line, and Tab lands on the row last focused', () => {
    render(<Host task={TASK} />)
    line(1).focus()
    fireEvent.keyDown(line(1), { key: 'End' })
    expect(line(5)).toHaveFocus()
    expect(line(5)).toHaveAttribute('tabindex', '0')
    expect(line(1)).toHaveAttribute('tabindex', '-1')
    fireEvent.keyDown(line(5), { key: 'Home' })
    expect(line(1)).toHaveFocus()
    fireEvent.keyDown(line(1), { key: 'ArrowDown' })
    expect(line(2)).toHaveAttribute('tabindex', '0')
  })
})

describe('Click-the-line quiz: several lines keep Check', () => {
  it('a two-line question needs both picks before Check, and only both right passes', async () => {
    const user = userEvent.setup()
    render(<Host task={TWO} />)
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true')
    await user.click(line(4))
    expect(line(4)).toHaveAttribute('aria-selected', 'true')
    expect(within(line(4)).getByText(/picked/)).toBeInTheDocument()
    expect(line(4)).not.toHaveAttribute('data-verdict')
    expect(screen.getByText('1 of 2 lines picked')).toBeInTheDocument()
    expect(check()).toBeDisabled()
    await user.click(line(5))
    expect(screen.getByText('2 of 2 lines picked')).toBeInTheDocument()
    await user.click(check())
    expect(line(4)).toHaveAttribute('data-verdict', 'right')
    expect(line(5)).toHaveAttribute('data-verdict', 'right')
    expect(screen.getByRole('status')).toHaveTextContent(/^Yes!/)
  })

  it('a wrong pair is marked, shows the right lines, and Try again clears it', async () => {
    const user = userEvent.setup()
    render(<Host task={TWO} />)
    await user.click(line(1))
    await user.click(line(4))
    await user.click(check())
    expect(line(1)).toHaveAttribute('data-verdict', 'wrong')
    expect(within(line(5)).getByText(/This is the one/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(line(5)).not.toHaveAttribute('data-verdict')
    expect(line(1)).toHaveAttribute('aria-selected', 'false')
    expect(check()).toBeDisabled()
  })

  it('every pick reaches the tutor as the answer payload ("3", or "[4,5]" for two lines)', async () => {
    const user = userEvent.setup()
    const sent = []
    const { unmount } = render(<Host task={TASK} sent={sent} />)
    await user.click(line(3))
    expect(sent).toEqual(['3'])
    unmount()
    const sentTwo = []
    render(<Host task={TWO} sent={sentTwo} />)
    await user.click(line(4))
    await user.click(line(5))
    expect(sentTwo.at(-1)).toBe('[4,5]')
  })
})

describe('Click-the-line quiz: what the tutor sees', () => {
  it("the tutor's live view shows the student's picked line before they press Check", () => {
    render(<ActivityView task={TASK} state="3" readOnly teacher result={null} />)
    expect(line(3)).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('button', { name: 'Check' })).not.toBeInTheDocument()
  })

  it('the tutor sees the answer line marked and the pick as "not checked yet"', () => {
    render(<ActivityView task={TASK} state="4" readOnly teacher result={null} />)
    expect(line(3)).toHaveAttribute('data-answer')
    expect(within(line(3)).getByText('answer')).toBeInTheDocument()
    expect(line(4)).not.toHaveAttribute('data-verdict')
    expect(screen.getByRole('status')).toHaveTextContent('Picked line 4 (not checked yet)')
  })

  it('after Try again the host clears submitted, so a new pick is a draft on the tutor screen', () => {
    // A wrong Check of line 4, then Try again and line 2: useActivityState (retryClearsCheck)
    // clears the run status, so the mirrored result is no longer submitted.
    const { rerender } = render(
      <ActivityView
        task={TASK}
        state="4"
        readOnly
        teacher
        result={{ submitted: true, passed: false }}
      />
    )
    expect(line(4)).toHaveAttribute('data-verdict', 'wrong')
    rerender(<ActivityView task={TASK} state="2" readOnly teacher result={null} />)
    expect(line(2)).not.toHaveAttribute('data-verdict')
    expect(line(3)).not.toHaveAttribute('data-verdict')
    expect(screen.getByRole('status')).toHaveTextContent('Picked line 2 (not checked yet)')
  })

  it('the tutor view marks a checked answer right or wrong', () => {
    render(
      <ActivityView
        task={TASK}
        state="4"
        readOnly
        teacher
        result={{ submitted: true, passed: false }}
      />
    )
    expect(line(4)).toHaveAttribute('data-verdict', 'wrong')
    expect(line(3)).toHaveAttribute('data-verdict', 'right')
  })

  it('the student card names the picked line', () => {
    const { CardSummary } = getActivityUi('quiz_code_lines')
    const { rerender } = render(<CardSummary task={TASK} raw="3" state="3" />)
    expect(screen.getByText(/Line 3/)).toBeInTheDocument()
    rerender(<CardSummary task={TWO} raw="[4,5]" state="[4,5]" />)
    expect(screen.getByText(/Lines 4 and 5/)).toBeInTheDocument()
  })

  it('the Builder preview gets a pass or fail with the answer (QuizTask interface)', async () => {
    const { default: QuizTask } = await import('../../../app/components/QuizTask.jsx')
    const onSelectAnswer = vi.fn()
    render(<QuizTask task={TASK} showQuestion selectedAnswer="" onSelectAnswer={onSelectAnswer} />)
    fireEvent.click(line(3))
    expect(onSelectAnswer).toHaveBeenCalledWith('3', true)
    fireEvent.click(line(4))
    expect(onSelectAnswer).toHaveBeenLastCalledWith('4', false)
  })
})
