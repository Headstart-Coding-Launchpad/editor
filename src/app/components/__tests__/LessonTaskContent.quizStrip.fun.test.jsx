import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../modules/registry', () => ({
  getLessonModule: vi.fn(),
}))
vi.mock('../../../shared/useElementSize', () => ({
  useElementSize: vi.fn(),
}))

import { getLessonModule } from '../../../modules/registry'
import { useElementSize } from '../../../shared/useElementSize'
import LessonTaskContent from '../LessonTaskContent'

// Fun moment (phone, sketch 6, Ryan OK 11 Dec): a child taps a wrong picture, reads "Not quite
// right, try again." in a strip above the pictures, and every picture is still there to tap
// (before, the popup sat on top of picture C). The strip is in the page flow, above the answers;
// on a wide screen the same box keeps its corner popup look (index.css, .quiz-feedback-slot).

const task = {
  id: 9,
  taskType: 'quiz',
  title: 'Which animal?',
  explainer: 'This code prints `fox`. Which picture matches?',
  options: [
    { id: 'a', emoji: '🦊', alt: 'A fox', text: 'Fox' },
    { id: 'b', emoji: '🐸', alt: 'A frog', text: 'Frog' },
    { id: 'c', emoji: '🐱', alt: 'A cat', text: 'Cat' },
    { id: 'd', emoji: '🐶', alt: 'A dog', text: 'Dog' },
  ],
  check: { type: 'answer_equals', value: 'a' },
}
const props = {
  lesson: { type: 'composed' },
  task,
  currentTaskId: 9,
  isSandbox: false,
  isViewingPrev: false,
  isForcedTeacherLive: false,
  isMobile: true,
  isQuizTask: true,
  isActivityTask: true,
  isAutoEvaluatedQuiz: true,
  isInformationTask: false,
  isTeacherEditing: false,
  cs: { inPersonalSandbox: false, activity: null, checkFailCount: 1 },
  displayCheckAttempted: true,
  displayCheckPassed: false,
  displayAnswer: 'b',
}

beforeEach(() => {
  getLessonModule.mockReturnValue({
    type: 'python',
    StudentWorkspace: () => null,
    getLayoutStyles: () => ({}),
  })
  useElementSize.mockReturnValue([{ current: null }, { width: 0, height: 0 }])
})

describe('Quiz feedback on a phone', () => {
  it('a wrong pick shows the Not quite strip above the answers, in the answers box', () => {
    render(<LessonTaskContent {...props} />)
    const workspace = screen.getByTestId('task-workspace')
    const note = within(workspace).getByText('Not quite right, try again.')
    const slot = note.closest('.quiz-feedback-slot')
    expect(slot).not.toBeNull()
    const firstCard = within(workspace).getAllByRole('radio')[0]
    expect(!!(slot.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(
      true
    )
  })
})
