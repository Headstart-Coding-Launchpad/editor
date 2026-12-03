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
import { withCopyCodeOverride } from '../../../../shared/copyCodeOverrides'
import CopyCodePanel from '../../CopyCodePanel'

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
    const items = studentCanSee({ task: TASK, lessonType: 'python', supportsCopyCode: true })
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

  it("a tutor's own Type this out text, even an empty one, replaces the tabs", () => {
    const seen = (copyCode) => {
      const task = withCopyCodeOverride(TASK, null, { 4: copyCode })
      return studentCanSee({ task, lessonType: 'python', copyCode, supportsCopyCode: true })
    }
    expect(seen('print(1)')).toEqual([{ key: 'copy', on: true, ideas: 0 }])
    expect(seen('')).toEqual([{ key: 'copy', on: false, ideas: 0 }])
    expect(studentCanSee({ task: TASK, lessonType: 'turtle', supportsCopyCode: true })).toEqual([
      { key: 'copy', on: false, ideas: 0 },
    ])
  })

  it('each student opens on the first tab', async () => {
    const column = (anonymousId) => (
      <StudentModalLeftColumn
        key={anonymousId}
        ideasKey={`lesson-1:4:${anonymousId}`}
        task={TASK}
        lessonType="python"
        student={{ anonymousId }}
        session={{}}
        collapsed={false}
        onCollapsedChange={() => {}}
      />
    )
    const { rerender } = render(column('s7'))
    await userEvent.click(screen.getByRole('tab', { name: /Bigger/ }))
    rerender(column('s8'))
    expect(screen.getAllByRole('tab')[0]).toHaveAttribute('aria-selected', 'true')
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

  it('the preview keeps its own open tab, so the left column never goes stale', async () => {
    const left = () => (
      <StudentModalLeftColumn
        task={TASK}
        lessonType="python"
        student={{ anonymousId: 'a' }}
        session={{}}
        ideasKey="k"
      />
    )
    const { rerender } = render(left())
    const strip = (
      <CanSeeStrip
        items={[{ key: 'copy', on: true, ideas: 2 }]}
        studentName="Sam"
        task={TASK}
        lessonType="python"
        lessonTasks={[TASK]}
        ideasKey="k"
        openKey="copy"
        onOpenChange={() => {}}
      />
    )
    render(strip)
    await userEvent.click(within(screen.getByTestId('can-see-preview')).getAllByRole('tab')[1])
    rerender(left())
    const column = screen.getByTestId('student-modal-copy-code')
    expect(within(column).getByRole('tab', { selected: true })).toHaveTextContent(
      'Swap the background'
    )
  })

  it('the folded box shows "+" before an added line only, never before a Change', () => {
    const folded = (ideas) =>
      render(
        <CopyCodePanel calm folded ideas={ideas} starter={TASK.codeStages[0].code} rememberAs="f" />
      )
    folded([TASK.copyIdeas[1]])
    expect(screen.getByRole('button', { name: /Show what to change/ })).toHaveTextContent(
      /Show what to change\s*size = 40$/
    )
    folded([TASK.copyIdeas[0]])
    expect(screen.getAllByRole('button', { name: /Show what to change/ })[1]).toHaveTextContent(
      '+ background("navy")'
    )
  })
})
