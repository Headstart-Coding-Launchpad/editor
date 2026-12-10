import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CheckEditor from '../CheckEditor.jsx'
import { normalizeTasksForExport } from '../../../builder/lessonUtils'

describe('Turtle CheckEditor', () => {
  it('adds a default segment-count check', () => {
    const onUpdate = vi.fn()
    render(<CheckEditor task={{ check: null }} onUpdate={onUpdate} />)
    fireEvent.click(screen.getByText('+ Add turtle check'))
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        check: [{ type: 'turtle_segment_count', operator: 'greater_than_or_equal', value: '1' }],
      })
    )
  })

  it('switching the check type resets to that type’s fields', () => {
    const onUpdate = vi.fn()
    const task = { check: [{ type: 'turtle_segment_count', operator: 'equals', value: '4' }] }
    render(<CheckEditor task={task} onUpdate={onUpdate} />)
    fireEvent.change(screen.getByDisplayValue('Number of lines drawn'), {
      target: { value: 'turtle_color_used' },
    })
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ check: [{ type: 'turtle_color_used', kind: 'pen', color: 'red' }] })
    )
  })

  it('adds a code check alongside turtle checks', () => {
    const onUpdate = vi.fn()
    const task = { check: [{ type: 'turtle_path_closed', tolerance: '2' }] }
    render(<CheckEditor task={task} onUpdate={onUpdate} />)
    fireEvent.click(screen.getByText('+ Add code check'))
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        check: [
          { type: 'turtle_path_closed', tolerance: '2' },
          { type: 'code', operator: 'contains', value: '' },
        ],
      })
    )
  })

  it('switches a check between the Turtle and Code subjects, keeping its hint', () => {
    const onUpdate = vi.fn()
    const task = { check: [{ type: 'turtle_segment_count', value: '4', hint: 'Draw 4 sides' }] }
    render(<CheckEditor task={task} onUpdate={onUpdate} />)
    fireEvent.change(screen.getByLabelText('Check subject'), { target: { value: 'code' } })
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        check: [{ type: 'code', operator: 'contains', value: '4', hint: 'Draw 4 sides' }],
      })
    )
  })

  it('edits a code check operator and value with the shared code-check fields', () => {
    const onUpdate = vi.fn()
    const task = { check: [{ type: 'code', operator: 'contains', value: 'for' }] }
    render(<CheckEditor task={task} onUpdate={onUpdate} />)
    expect(screen.queryByLabelText('Turtle check')).toBeNull()
    fireEvent.change(screen.getByLabelText('Code comparison'), {
      target: { value: 'matches_regex' },
    })
    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        check: [{ type: 'code', operator: 'matches_regex', value: 'for' }],
      })
    )
    fireEvent.change(screen.getByDisplayValue('for'), { target: { value: 'while' } })
    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        check: [expect.objectContaining({ type: 'code', value: 'while' })],
      })
    )
  })

  it('removes a check', () => {
    const onUpdate = vi.fn()
    const task = { check: [{ type: 'turtle_position', x: '0', y: '0', tolerance: '2' }] }
    render(<CheckEditor task={task} onUpdate={onUpdate} />)
    fireEvent.click(screen.getByTitle('Remove check'))
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ check: null }))
  })

  it('uses the onChange/checks prop pair when embedded in a feedback editor', () => {
    const onChange = vi.fn()
    render(
      <CheckEditor
        task={{}}
        checks={[{ type: 'turtle_command_used', command: 'forward', minCount: '1' }]}
        onChange={onChange}
        feedbackEditor
      />
    )
    fireEvent.click(screen.getByTitle('Remove check'))
    expect(onChange).toHaveBeenCalledWith(null)
  })
})

// Checks a Turtle task accepts that this editor doesn't edit (output, run status, variables, and
// any type it doesn't know) show as a read-only summary with an editable hint and a remove button.
describe('Turtle CheckEditor: checks set in the lesson file', () => {
  it('Fun moment: a tutor sees what an output check really asks, adds a hint, and saving keeps the check', () => {
    const onUpdate = vi.fn()
    const check = { type: 'output', operator: 'contains', value: 'done', caseSensitive: true }
    const task = { id: 't1', title: 'Square', check: [check] }
    render(<CheckEditor task={task} onUpdate={onUpdate} />)
    expect(screen.getByText('Output contains "done"')).toBeTruthy()
    expect(screen.getByText('· set in the lesson file')).toBeTruthy()
    expect(screen.queryByDisplayValue('Number of lines drawn')).toBeNull()
    expect(screen.queryByLabelText('Check subject')).toBeNull()

    fireEvent.change(screen.getByPlaceholderText('Hint'), {
      target: { value: 'Print done when your square is finished.' },
    })
    const saved = onUpdate.mock.lastCall[0]
    expect(saved.check).toEqual([{ ...check, hint: 'Print done when your square is finished.' }])
    const [exported] = normalizeTasksForExport([saved], { preserveIds: true })
    expect(exported.check).toEqual([{ ...check, hint: 'Print done when your square is finished.' }])
  })

  it.each([
    [{ type: 'output', operator: 'contains', value: 'done' }, 'Output contains "done"'],
    [{ type: 'output_contains', value: 'done' }, 'Output contains "done"'],
    [{ type: 'output_not_contains', value: 'oops' }, 'Output does not contain "oops"'],
    [{ type: 'output_equals', value: 'hi' }, 'Output equals "hi"'],
    [{ type: 'output', operator: 'not_equals', value: 'x' }, 'Output does not equal "x"'],
    [{ type: 'output_matches_regex', value: '^d' }, 'Output matches /^d/'],
    [{ type: 'output_not_matches_regex', value: '^d' }, 'Output does not match /^d/'],
    [{ type: 'output_line_count', operator: 'equals', value: '3' }, 'Output has exactly 3 lines'],
    [{ type: 'output_line_count', value: 1 }, 'Output has exactly 1 line'],
    [{ type: 'output_line_count_at_least', value: '2' }, 'Output has at least 2 lines'],
    [{ type: 'output_not_empty' }, 'Output is not empty'],
    [{ type: 'output_empty' }, 'Output is empty'],
    [{ type: 'code_no_error' }, 'Code runs with no error'],
    [{ type: 'variable_exists', name: 'sides' }, 'Variable "sides" exists'],
    [{ type: 'variable_type', name: 'sides', value: 'int' }, 'Variable "sides" is of type int'],
    [{ type: 'variable_equals', name: 'sides', value: '4' }, 'Variable "sides" equals 4'],
    [{ type: 'variable_not_equals', name: 'sides', value: 0 }, 'Variable "sides" does not equal 0'],
    [{ type: 'variable_dict_contains', name: 'pet', value: 'cat' }, 'Variable "pet" contains cat'],
    [
      { type: 'variable_dict_equals', name: 'pet', value: { a: 1 } },
      'Variable "pet" equals {"a":1}',
    ],
    [
      { type: 'variable_dict_key_value', name: 'pet', key: 'name', value: 'Rex' },
      'Variable "pet"["name"] equals Rex',
    ],
    [
      { type: 'variable_array_contains', name: 'cols', value: 'red' },
      'Variable "cols" contains red',
    ],
    [
      { type: 'variable_array_equals', name: 'cols', value: '[1, 2]' },
      'Variable "cols" equals [1, 2]',
    ],
    [
      { type: 'variable_array_nth_item', name: 'cols', index: 0, value: 'red' },
      'Variable "cols"[0] equals red',
    ],
    [{ type: 'mystery_check', value: 3 }, 'Check "mystery_check"'],
    [{ value: 3 }, 'Check "(no type)"'],
  ])('shows %o as "%s", read-only, never as a lines-drawn check', (check, summary) => {
    render(<CheckEditor task={{ check: [check] }} onUpdate={vi.fn()} />)
    expect(screen.getByText(summary)).toBeTruthy()
    expect(screen.getByText('· set in the lesson file')).toBeTruthy()
    expect(screen.queryByLabelText('Turtle check')).toBeNull()
    expect(screen.queryByLabelText('Check subject')).toBeNull()
    expect(screen.queryByDisplayValue('Number of lines drawn')).toBeNull()
  })

  it('an output check with no operator reads as contains and is saved that way', () => {
    const onUpdate = vi.fn()
    const check = { type: 'output', value: 'done' }
    render(<CheckEditor task={{ check: [check] }} onUpdate={onUpdate} />)
    expect(screen.getByText('Output contains "done"')).toBeTruthy()
    expect(onUpdate.mock.lastCall[0].check).toEqual([{ ...check, operator: 'contains' }])
  })

  it('editing or clearing the hint changes only the hint', () => {
    const onUpdate = vi.fn()
    const check = { type: 'variable_equals', name: 'sides', value: '4', hint: 'Old', id: 'v1' }
    render(<CheckEditor task={{ check: [check] }} onUpdate={onUpdate} />)
    fireEvent.change(screen.getByDisplayValue('Old'), { target: { value: 'New' } })
    expect(onUpdate.mock.lastCall[0].check).toEqual([{ ...check, hint: 'New' }])
    fireEvent.change(screen.getByDisplayValue('Old'), { target: { value: '' } })
    const { hint: _hint, ...withoutHint } = check
    expect(onUpdate.mock.lastCall[0].check).toEqual([withoutHint])
  })

  it('keeps a legacy alias type as written and removes only that check with ×', () => {
    const onUpdate = vi.fn()
    const turtle = { type: 'turtle_segment_count', operator: 'equals', value: '4' }
    const output = { type: 'output_contains', value: 'done' }
    render(<CheckEditor task={{ check: [turtle, output] }} onUpdate={onUpdate} />)
    expect(screen.getByDisplayValue('Number of lines drawn')).toBeTruthy()
    fireEvent.change(screen.getAllByPlaceholderText('Hint')[1], { target: { value: 'Say done' } })
    expect(onUpdate.mock.lastCall[0].check).toEqual([turtle, { ...output, hint: 'Say done' }])
    fireEvent.click(screen.getAllByTitle('Remove check')[1])
    expect(onUpdate.mock.lastCall[0].check).toEqual([turtle])
  })

  it('a feedback check keeps its fields when its behaviour changes', () => {
    const onChange = vi.fn()
    const check = { type: 'code_no_error', mode: 'blocking', show: 'after_attempt', hint: 'Fix it' }
    render(<CheckEditor task={{}} checks={[check]} onChange={onChange} feedbackEditor />)
    expect(screen.getByText('Code runs with no error')).toBeTruthy()
    fireEvent.change(screen.getByTitle('Feedback behaviour'), { target: { value: 'nudge' } })
    expect(onChange).toHaveBeenLastCalledWith([{ ...check, mode: 'nudge' }])
  })
})
