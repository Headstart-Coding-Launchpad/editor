import React from 'react'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buildSessionReport } from '../../../shared/lessonReport'
import TeacherReportModal from '../TeacherReportModal'

const code = (id, title, extra) => ({ id, title, check: { type: 'run_success' }, ...extra })
const lesson = {
  id: 'made-up',
  title: 'Made up',
  tasks: [
    code(10, 'Say hello'),
    code(20, 'Ask a name'),
    { id: 30, taskType: 'information', title: 'How loops work' },
    code(40, 'Count to ten', { priority: 'optional' }),
  ],
}
const SECOND = 1000
const recordingOf = (marks, extra) => ({
  files: [{ startedAt: 0, stoppedAt: 600 * SECOND, pauses: [], marks, ...extra }],
})
// Say hello is explained for a minute, Ask a name for five seconds; the rest is never reached.
const PARTLY = recordingOf([
  { at: 0, taskId: 10, is: 'explain' },
  { at: 60 * SECOND, taskId: 20, is: 'explain' },
  { at: 65 * SECOND, taskId: 20, is: 'theirGo' },
])
const reportWith = (recording) =>
  buildSessionReport({ session: { startedAt: 1, students: {} }, lesson, recording })

function open(recording, props = { lesson }) {
  render(<TeacherReportModal report={reportWith(recording)} onClose={vi.fn()} {...props} />)
  const row = (title) => within(screen.getByRole('cell', { name: new RegExp(title) }))
  return { line: screen.queryByTestId('filmed-line'), row }
}

describe('the session report of a class recorded with OBS', () => {
  it('says first what was not filmed, and marks each task', () => {
    const { line, row } = open(PARTLY, { lesson, onSaveFeedback: vi.fn() })
    expect(line).toHaveTextContent(
      'Not filmed: task 2, 4 Ask a name · Count to ten | slide 3 How loops work'
    )
    const feedback = screen.getByRole('heading', { name: 'Add Feedback' })
    expect(line.compareDocumentPosition(feedback)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(row('Say hello').getByText('Filmed')).toBeInTheDocument()
    expect(row('Ask a name').getByText('Not filmed')).toBeInTheDocument()
    expect(row('Count to ten').getByText('Not filmed')).toBeInTheDocument()
  })

  it('says so calmly when every task was filmed', () => {
    const all = [10, 20, 30, 40].map((taskId, i) => ({
      at: i * 60 * SECOND,
      taskId,
      is: 'explain',
    }))
    const { line } = open(recordingOf(all))
    expect(line).toHaveTextContent('Every task was filmed')
    expect(screen.queryByText(/Not filmed/)).toBeNull()
  })

  it('gives names with no numbers when the lesson is not loaded', () => {
    const { line } = open(PARTLY, {})
    expect(line).toHaveTextContent('Not filmed: Ask a name')
    expect(line).not.toHaveTextContent(/task|Count to ten/) // never reached: it may be solo only
  })

  it('puts each number by its own name when a task has none', () => {
    const tasks = lesson.tasks.filter((task) => task.id !== 20) // taken out since
    const { line } = open(PARTLY, { lesson: { ...lesson, tasks } })
    expect(line).toHaveTextContent('Not filmed: Ask a name · task 3 Count to ten | slide 2')
  })

  it('only speaks for the tasks it knows of when the lesson is not loaded', () => {
    const { line } = open(recordingOf([{ at: 0, taskId: 10, is: 'explain' }]), {})
    expect(line).toHaveTextContent('Every task the class went to was filmed')
  })

  it('warns that it may be wrong when the link to OBS dropped', () => {
    const { line } = open({ files: [{ ...PARTLY.files[0], unsure: true }] })
    expect(line).toHaveTextContent(/The link to OBS dropped, so check the video/)
  })

  it('adds nothing for a class that was not recorded', () => {
    expect(open(null).line).toBeNull()
    expect(screen.queryByText(/filmed/i)).toBeNull()
  })
})
