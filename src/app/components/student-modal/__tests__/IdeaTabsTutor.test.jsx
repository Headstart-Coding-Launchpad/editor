// Idea tabs, tutor side (Ryan 3 Dec 2026): the tutor sees the same What to change box with its
// idea tabs as the child, in the StudentModal's left column and the "Student can see" preview.
// Which tab a child has open is the child's own (never synced), so the tutor can click through
// the tabs here without changing the child's screen.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CanSeeStrip from '../CanSeeStrip'
import StudentModalLeftColumn from '../StudentModalLeftColumn'
import { studentCanSee } from '../studentCanSee'

vi.mock('../StudentHintPanel', () => ({ default: () => null }))
vi.mock('../../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))

const TASK = {
  id: 4,
  title: 'Make it your own',
  explainer: 'Pick an idea',
  codeStages: [{ role: 'starter', code: 'from stage import *\nsize = 10' }],
  copyIdeas: [
    { emoji: '🌌', title: 'Swap the background', copyCode: 'background("navy")' },
    { emoji: '🚀', title: 'Bigger', copyCode: 'size = 40', copyAfter: 'from stage import *' },
  ],
}

describe('Idea tabs for the tutor', () => {
  it('"Student can see" lists the idea tabs and previews the same box', async () => {
    const items = studentCanSee({ task: TASK, supportsCopyCode: true })
    expect(items).toEqual([{ key: 'copy', on: true, ideas: 2 }])
    render(
      <CanSeeStrip
        items={items}
        studentName="Sam"
        task={TASK}
        lessonType="python"
        lessonTasks={[TASK]}
        openKey="copy"
        onOpenChange={() => {}}
      />
    )
    expect(screen.getByText('Idea tabs: 2')).toBeInTheDocument()
    const preview = screen.getByTestId('can-see-preview')
    const tabs = within(preview).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['🌌 Swap the background', '🚀 Bigger'])
    await userEvent.click(tabs[1])
    // A small swap of the starter's `size = 10`: one Change row, as the child sees it.
    expect(
      within(preview).getByRole('listitem', { name: /^changed: removed “10”, added “40”/ })
    ).toBeInTheDocument()
  })

  it("a tutor's own Type this out text replaces the tabs for that student", () => {
    expect(studentCanSee({ task: TASK, copyCode: 'print(1)', supportsCopyCode: true })).toEqual([
      { key: 'copy', on: true, ideas: 0 },
    ])
  })

  it('the left column shows the box with its tabs, tagged "student can open this"', async () => {
    render(
      <StudentModalLeftColumn
        task={TASK}
        lessonType="python"
        student={{ anonymousId: 's1' }}
        session={{}}
        isSessionSandbox={false}
        collapsed={false}
        onCollapsedChange={() => {}}
      />
    )
    const copy = screen.getByTestId('student-modal-copy-code')
    expect(copy).toHaveTextContent('student can open this')
    expect(within(copy).getAllByRole('tab')).toHaveLength(2)
    await userEvent.click(within(copy).getByRole('tab', { name: /Swap the background/ }))
    expect(within(copy).getByRole('tabpanel')).toHaveTextContent('background("navy")')
  })
})
