import React from 'react'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../modules/registry', () => ({
  getLessonModule: vi.fn(),
}))
vi.mock('../../../shared/useElementSize', () => ({
  useElementSize: vi.fn(),
}))
vi.mock('../../../shared/topicLibrary', async (importOriginal) => ({
  ...(await importOriginal()),
  useTopicLibrary: () => ({ topics: [], allTopics: [], loading: false, error: null }),
}))

import { getLessonModule } from '../../../modules/registry'
import { useElementSize } from '../../../shared/useElementSize'
import LessonTaskContent from '../LessonTaskContent'

// Fun moment (phone portrait, sketch 4, Ryan OK 11 Dec): a child taps Run, the check fails, and
// the amber hint is right there under their code, above the Output, scrolled into view. Before,
// it sat under the Output, off the bottom of the screen.

// The Python workspace on a phone: editor, then its hint slot, then the Output. On a wide screen
// (side by side) it places no slot, and the hint stays under the whole editor area as before.
let placesSlot = true
function WorkspaceStub({ hintSlot }) {
  return (
    <div>
      <div data-testid="stub-editor">{`print("Bye")`}</div>
      {placesSlot ? hintSlot : null}
      <div data-testid="stub-output">Bye</div>
    </div>
  )
}
const PYTHON_MODULE = {
  type: 'python',
  StudentWorkspace: WorkspaceStub,
  getLayoutStyles: () => ({}),
}
const task = {
  id: 2,
  title: 'Say hello',
  explainer: 'Print `Hello` to the screen.',
  check: { type: 'output', operator: 'contains', value: 'Hello', hint: 'Use print with Hello.' },
}
const props = {
  lesson: { type: 'python' },
  task,
  currentTaskId: 2,
  isSandbox: false,
  isViewingPrev: false,
  isForcedTeacherLive: false,
  isMobile: true,
  isQuizTask: false,
  isAutoEvaluatedQuiz: false,
  isInformationTask: false,
  isTeacherEditing: false,
  displayCode: 'print("Bye")',
}
const cs = (extra = {}) => ({
  inPersonalSandbox: false,
  checkPassed: false,
  runStatus: null,
  code: 'print("Bye")',
  ...extra,
})
const failed = (
  <LessonTaskContent
    {...props}
    cs={cs({ runStatus: 'success', checkFailCount: 1 })}
    displayCheckAttempted
    displayCheckPassed={false}
    displayCheckSuggestion="Use print with Hello."
  />
)

const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
let scrolled
beforeEach(() => {
  placesSlot = true
  getLessonModule.mockReturnValue(PYTHON_MODULE)
  useElementSize.mockReturnValue([{ current: null }, { width: 0, height: 0 }])
  scrolled = vi.fn()
  Element.prototype.scrollIntoView = scrolled
  localStorage.clear()
})
afterEach(() => {
  delete Element.prototype.scrollIntoView
})

describe('Phone portrait: the hint after a failed Run', () => {
  it('sits between the code and the Output, amber, and scrolls into view', () => {
    const { rerender } = render(<LessonTaskContent {...props} cs={cs()} />)
    rerender(<LessonTaskContent {...props} cs={cs({ running: true })} />)
    rerender(failed)

    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'fail')
    expect(hint).toHaveTextContent('Use print with Hello.')
    expect(before(screen.getByTestId('stub-editor'), hint)).toBe(true)
    expect(before(hint, screen.getByTestId('stub-output'))).toBe(true)
    expect(scrolled).toHaveBeenCalled()
    expect(screen.getAllByTestId('task-hint')).toHaveLength(1)
  })

  it('the nudge before any Run is in the same place, and nothing scrolls', () => {
    render(<LessonTaskContent {...props} cs={cs()} />)
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'nudge')
    expect(before(hint, screen.getByTestId('stub-output'))).toBe(true)
    expect(scrolled).not.toHaveBeenCalled()
  })

  it('side by side (no slot in the workspace) keeps the hint under the editor area, unscrolled', () => {
    placesSlot = false
    const { rerender } = render(<LessonTaskContent {...props} cs={cs()} />)
    rerender(failed)
    const hint = screen.getByTestId('task-hint')
    expect(hint).toHaveAttribute('data-tone', 'fail')
    expect(before(screen.getByTestId('stub-output'), hint)).toBe(true)
    expect(scrolled).not.toHaveBeenCalled()
  })
})
