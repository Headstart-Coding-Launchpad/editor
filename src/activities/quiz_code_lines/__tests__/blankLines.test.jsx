import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CodeLinesQuiz from '../../../app/components/quiz/CodeLinesQuiz.jsx'
import { CodeLinesBuilder } from '../ui.jsx'
import definition from '../definition.js'
import { parseLinePicks, validateCodeLinesTask } from '../lines.js'

// Blank lines (a YAML `code: |` block ends in one) are not rows. Answers are stored as line
// numbers of `code`, so the rows that stay keep their numbers.
const TASK = {
  id: 't1',
  taskType: 'quiz',
  quizType: 'code_lines',
  code: 'name = "Ava"\n\nprint("Hi " + name)\n   \nprint("Age: " + 10)\n\n',
  correctLines: [5],
  lineFeedback: { 3: 'Line 3 is fine.' },
}
const rowNumbers = () => screen.getAllByRole('option').map((row) => row.dataset.line)
const validate = (task) => {
  const errors = []
  const warnings = []
  validateCodeLinesTask(task, { n: 1, errors, warnings })
  return { errors, warnings }
}

describe('Click-the-line quiz: blank lines', () => {
  it('shows no row for a blank line, and the others keep their numbers', () => {
    const send = vi.fn()
    render(<CodeLinesQuiz task={TASK} selectedAnswer="" onSelectAnswer={send} />)
    expect(rowNumbers()).toEqual(['1', '3', '5'])
    fireEvent.click(screen.getByRole('option', { name: /^Line 5:/ }))
    expect(send).toHaveBeenCalledWith('5', true)
  })

  it('moves the arrow keys from shown row to shown row', () => {
    render(<CodeLinesQuiz task={TASK} selectedAnswer="3" onSelectAnswer={() => {}} />)
    const [first, second, third] = screen.getAllByRole('option')
    expect(second).toHaveAttribute('tabindex', '0')
    fireEvent.keyDown(second, { key: 'ArrowDown' })
    expect(third).toHaveFocus()
    fireEvent.keyDown(third, { key: 'Home' })
    expect(first).toHaveFocus()
  })

  it('grades saved answers as before, and reads a saved blank-line pick as no pick', () => {
    expect(definition.grade(TASK, '5').passed).toBe(true)
    expect(definition.grade(TASK, '3')).toEqual({ passed: false, suggestion: 'Line 3 is fine.' })
    expect(parseLinePicks('2', TASK)).toEqual([])
    expect(definition.grade(TASK, '2').passed).toBe(false)
  })

  it('leaves blank lines out of the print table', () => {
    const html = definition.printHtml(TASK, { esc: String })
    expect(html.match(/<tr>/g)).toHaveLength(4)
  })

  it('gives a blank line no Builder row, unless it is still ticked', () => {
    const boxes = () => screen.getAllByRole('checkbox').length
    const { rerender } = render(<CodeLinesBuilder task={TASK} onUpdate={() => {}} />)
    expect(boxes()).toBe(3)
    rerender(<CodeLinesBuilder task={{ ...TASK, correctLines: [2] }} onUpdate={() => {}} />)
    expect(boxes()).toBe(4)
  })

  it('refuses a blank correct line and does not count blank lines towards the limit', () => {
    expect(validate({ ...TASK, correctLines: [2] }).errors).toEqual([
      'Task 1 is a code-lines quiz but correctLines has 2, which is not a line of its code (it has 7 lines; a blank one cannot be an answer)',
    ])
    expect(validate({ ...TASK, lineFeedback: { 2: 'x' } }).warnings).toEqual([
      'Task 1 is a code-lines quiz but lineFeedback has line 2, which is not a line of its code',
    ])
    const twelve = { ...TASK, code: `${'x = 1\n'.repeat(12)}\n`, correctLines: [1] }
    expect(validate(twelve).warnings).toEqual([])
  })

  // A lesson published before blank lines were dropped may answer with one: it must stay passable.
  it('still shows a blank line that is listed as correct', () => {
    const task = { ...TASK, correctLines: [2] }
    const send = vi.fn()
    render(<CodeLinesQuiz task={task} selectedAnswer="" onSelectAnswer={send} />)
    expect(rowNumbers()).toEqual(['1', '2', '3', '5'])
    fireEvent.click(screen.getByRole('option', { name: /^Line 2:/ }))
    expect(send).toHaveBeenCalledWith('2', true)
    expect(definition.grade(task, '2').passed).toBe(true)
  })

  it('gives a blank line with its own words a Builder row, so they can be seen', () => {
    const task = { ...TASK, lineFeedback: { 2: 'Nothing here.' } }
    render(<CodeLinesBuilder task={task} onUpdate={() => {}} />)
    expect(screen.getByDisplayValue('Nothing here.')).toBeInTheDocument()
  })
})
