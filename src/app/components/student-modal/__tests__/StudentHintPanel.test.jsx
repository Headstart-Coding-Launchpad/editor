import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetFirstSeen } from '../../../mirroredRun'
import { buildStudentHintState } from '../../../studentHints.js'
import StudentHintPanel from '../StudentHintPanel'

const session = { state: 'active', currentTaskId: 1 }
const task = { id: 1, check: { type: 'output', value: 'Hi' } }
const lesson = { type: 'python' }
const hint = { text: 'Use **quotes**', source: 'check', failStreak: 3, taskId: '1', at: 1 }
const offer = { kind: 'support', stageIndex: 1, label: 'Loop', taskId: '1', at: 1 }
const sent = { text: 'Look at line 2', taskId: '1', at: 100 }

function panelFor(student, props = {}) {
  return (
    <StudentHintPanel
      student={{ anonymousId: 's1', displayName: 'Amy', ...student }}
      session={session}
      task={task}
      lesson={lesson}
      {...props}
    />
  )
}
const panel = () => screen.queryByTestId('student-hint-panel')

describe('StudentHintPanel', () => {
  beforeEach(resetFirstSeen)

  // No check: nothing replaces the child's published hint at their next Run unless they clear it.
  it('drops the sent hint after a Run on a task with no check, whatever the clocks say', () => {
    const open = { id: 1 }
    const published = (teacherHint) =>
      buildStudentHintState({ task: open, taskId: 1, teacherHint }).studentHint
    const skewed = { teacherHint: sent, lastRunAt: -300_000 }
    const { rerender } = render(
      panelFor({ ...skewed, studentHint: published(sent) }, { task: open })
    )
    expect(panel()).toHaveAttribute('data-tone', 'tutor')
    expect(published(null)).toBeNull()
    rerender(panelFor({ ...skewed, studentHint: published(null), lastRunAt: 1 }, { task: open }))
    expect(panel()).toBeNull()
  })

  it('shows the child’s own failed-check card, greyed, and an unopened offer', () => {
    render(panelFor({ studentHint: hint, hintOffer: offer }))
    expect(panel()).toHaveTextContent('Amy sees')
    expect(panel()).toHaveTextContent('Use quotes')
    expect(panel()).toHaveAttribute('data-tone', 'fail')
    expect(within(panel()).getByRole('button', { name: /Ask for help/ })).toBeDisabled()
    expect(panel()).toHaveTextContent('Offered “Loop” as a hint — not opened yet')
    // The "Only you see" chip already counts the fails.
    expect(panel()).not.toHaveTextContent('in a row')
  })

  it('shows the tutor’s sent hint as the child’s blue card with a greyed Got it', () => {
    render(
      panelFor({
        teacherHint: sent,
        studentHint: { ...hint, text: sent.text, source: 'override' },
      })
    )
    expect(panel()).toHaveAttribute('data-tone', 'tutor')
    expect(panel()).toHaveTextContent('Hint from your tutor')
    expect(within(panel()).getByRole('button', { name: 'Got it' })).toBeDisabled()
    expect(within(panel()).queryByRole('button', { name: /Ask for help/ })).toBeNull()
  })

  it('a sent hint shows over a pass, and goes after the next Run', () => {
    const { rerender } = render(panelFor({ teacherHint: sent, checkPassed: true, lastRunAt: 50 }))
    expect(panel()).toHaveAttribute('data-tone', 'tutor')
    rerender(panelFor({ teacherHint: sent, checkPassed: true, lastRunAt: 150 }))
    expect(panel()).toHaveAttribute('data-tone', 'pass')
  })

  it('a Mark Fail shows amber, with its words or the plain ones, until a passing Run', () => {
    const failed = { checkOverridePushedAt: 5, checkOverridePassed: false }
    const { rerender } = render(panelFor(failed))
    expect(panel()).toHaveTextContent('Not quite, try again!')
    rerender(panelFor({ ...failed, checkOverrideHint: 'Add a colon' }))
    expect(panel()).toHaveTextContent('Add a colon')
    expect(panel()).toHaveAttribute('data-tone', 'fail')
    rerender(panelFor({ ...failed, checkPassed: true, lastRunAt: 9 }))
    expect(panel()).toHaveTextContent('Correct!')
  })

  it('a Run after Mark Fail replaces it even on a slow clock', () => {
    const failed = { checkOverridePushedAt: 1000, checkOverridePassed: false, lastRunAt: 1 }
    const { rerender } = render(panelFor(failed))
    expect(panel()).toHaveAttribute('data-tone', 'fail')
    rerender(panelFor({ ...failed, checkPassed: true, lastRunAt: 2 }))
    expect(panel()).toHaveAttribute('data-tone', 'pass')
  })

  it('goes gentle once the child changes the code they ran, as on their screen', () => {
    const ran = { studentHint: hint, currentCode: 'a', lastRuns: { 1: { code: 'a', at: 1 } } }
    const { rerender } = render(panelFor(ran))
    expect(within(panel()).getByText('!')).toBeInTheDocument()
    rerender(panelFor({ ...ran, currentCode: 'ab' }))
    expect(within(panel()).queryByText('!')).toBeNull()
    expect(panel()).toHaveTextContent('Use quotes')
  })

  it('says the child has already asked for help', () => {
    render(panelFor({ studentHint: hint, needsHelp: true }))
    expect(within(panel()).queryByRole('button', { name: /Ask for help/ })).toBeNull()
  })

  it('renders nothing with no hint, on another task, in a sandbox, or on a pass with no check', () => {
    const { container, rerender } = render(panelFor({}))
    expect(container).toBeEmptyDOMElement()
    rerender(panelFor({ studentHint: { ...hint, taskId: '2' } }))
    expect(container).toBeEmptyDOMElement()
    rerender(panelFor({ studentHint: hint }, { isSessionSandbox: true }))
    expect(container).toBeEmptyDOMElement()
    rerender(panelFor({ checkPassed: true }, { task: { id: 1 } }))
    expect(container).toBeEmptyDOMElement()
    rerender(panelFor({ checkPassed: true }, { task: { ...task, taskType: 'quiz' } }))
    expect(container).toBeEmptyDOMElement()
  })
})
