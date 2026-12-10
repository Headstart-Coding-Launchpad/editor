// Fun moment (sketch "Idea tabs", Ryan "amazing" / "Yes fantastic" 3 Dec 2026): on a make it
// your own task a child sees the What to change box with a tab per idea, taps "🚀 Another
// picture" and sees that idea's own change, ready to try. Picking a tab never changes their code
// and nothing says they picked wrong. The tabs are one group, keyboard-accessible.
import React, { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace'

const lesson = { id: 'lesson-1', type: 'python' }
const STARTER = [
  'from stage import *',
  'pic = load_image("rocket", size=16)',
  'new = input("Pick a new colour: ")',
  'for colour in pic:',
  '    if colour == "red":',
  '        colour = "orange"',
  '    new_pic.append(colour)',
].join('\n')

const ideasTask = {
  id: 7,
  title: 'Make it your own',
  codeStages: [{ role: 'starter', label: 'Starter', code: STARTER }],
  copyIdeas: [
    {
      emoji: '🌌',
      title: 'Swap the background',
      copyCode: '    elif colour == "midnightblue":\n        colour = "pink"',
      copyAfter: 'colour = "orange"',
    },
    {
      emoji: '🚀',
      title: 'Another picture',
      copyCode: 'pic = load_image("spaceship", size=16)',
      copyAfter: 'from stage import *',
    },
    { emoji: '🎨', title: 'Add a third colour', copyCode: 'print("third")' },
  ],
}

function Harness({ task = ideasTask, folded = false }) {
  const [code, setCode] = useState(STARTER)
  const cs = {
    code,
    output: '',
    runStatus: null,
    checkPassed: false,
    running: false,
    runningTests: false,
    testResults: null,
    pyodideStatus: 'ready',
    inPersonalSandbox: false,
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleRunTests: vi.fn(),
    handleResetCode: vi.fn(),
    resetForTaskChange: vi.fn(),
    handleCodeChange: (next) => setCode(next),
    handleEditorSelection: vi.fn(),
    handleEditorActivity: vi.fn(),
    handleInputSubmit: vi.fn(),
    handleInputChange: vi.fn(),
    publishOutputCollapsed: vi.fn(),
    dismissHighlight: vi.fn(),
    readSavedTaskCode: vi.fn(),
  }
  return (
    <>
      <output data-testid="code">{code}</output>
      <StudentWorkspace
        lesson={lesson}
        task={task}
        cs={cs}
        lessonId={lesson.id}
        identityId="student-1"
        viewingTaskId={null}
        isSandbox={false}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isMobile={false}
        isTeacherEditing={false}
        teacherLiveCode=""
        whatToChange={{ folded, onToggle: () => {} }}
      />
    </>
  )
}

const box = () => screen.getByRole('region', { name: 'What to change' })
const rowLabels = () =>
  within(box())
    .getAllByRole('listitem')
    .map((row) => row.getAttribute('aria-label'))

describe('Fun moment: pick an idea tab and see its change', () => {
  it('shows a tab per idea in the What to change box, the first one open', () => {
    render(<Harness />)
    expect(box()).toHaveTextContent('Pick one idea (or try them all)')
    const tabs = within(box()).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      '🌌 Swap the background',
      '🚀 Another picture',
      '🎨 Add a third colour',
    ])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    // The first idea's own change: its place line, then its new lines with Add.
    expect(rowLabels()).toContain('unchanged anchor: colour = "orange"')
    expect(rowLabels()).toContain('added: elif colour == "midnightblue":')
    expect(within(box()).getByRole('tabpanel')).toHaveAccessibleName('🌌 Swap the background')
  })

  it('taps Another picture: its change shows, the code is untouched, nothing is wrong', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(within(box()).getByRole('tab', { name: /Another picture/ }))
    expect(within(box()).getByRole('tab', { name: /Another picture/ })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    const labels = rowLabels()
    expect(
      labels.some((label) => label.startsWith('changed:') && label.includes('spaceship'))
    ).toBe(true)
    expect(labels.some((label) => label.includes('midnightblue'))).toBe(false)
    // It replaces the rocket line, so the line past it places it: "before this line".
    expect(labels).toContain('unchanged anchor: new = input("Pick a new colour: ")')
    expect(screen.getByTestId('code').textContent).toBe(STARTER)
    expect(screen.queryByText(/wrong|not quite|try again/i)).toBeNull()
  })

  it('the picked idea stays open when the box is drawn again (a tablet turned round)', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    await user.click(within(box()).getByRole('tab', { name: /Another picture/ }))
    unmount()
    render(<Harness />)
    expect(within(box()).getByRole('tab', { name: /Another picture/ })).toHaveAttribute(
      'aria-selected',
      'true'
    )
  })

  it('another task with the same ideas opens on its first tab', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Harness />)
    await user.click(within(box()).getByRole('tab', { name: /Another picture/ }))
    rerender(<Harness task={{ ...ideasTask, id: 8 }} />)
    expect(within(box()).getAllByRole('tab')[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('folded, a swap idea still shows its line', async () => {
    const user = userEvent.setup()
    const task = { ...ideasTask, id: 9 }
    const { rerender } = render(<Harness task={task} />)
    await user.click(within(box()).getByRole('tab', { name: /Another picture/ }))
    rerender(<Harness task={task} folded />)
    expect(box()).toHaveTextContent('pic = load_image("spaceship", size=16)')
  })

  it('the arrow keys move between the tabs (one Tab stop for the group)', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const tabs = within(box()).getAllByRole('tab')
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toHaveLength(1)
    await user.click(tabs[0])
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(within(box()).getByRole('tab', { name: /third colour/ })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(within(box()).getByRole('tabpanel')).toHaveTextContent('print("third")')
  })

  it("the task's own copyCode (or a tutor's Type this out text) wins: no tabs", () => {
    render(<Harness task={{ ...ideasTask, copyCode: 'print("mine")' }} />)
    expect(within(box()).queryByRole('tablist')).toBeNull()
    expect(box()).toHaveTextContent('print("mine")')
  })
})
