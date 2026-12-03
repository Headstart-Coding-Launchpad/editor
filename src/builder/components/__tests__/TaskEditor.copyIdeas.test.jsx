// Idea tabs in the Builder (Ryan 3 Dec 2026): `copyIdeas` is written in the lesson file; the
// Builder names the tabs on the Settings tab and keeps the field through edits and the export.
import React, { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TaskEditor from '../TaskEditor'
import { forgetTaskEditorTab } from '../task-editor/taskEditorTabs'
import { normalizeTasksForExport } from '../../lessonUtils'

vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({ storageAssets: [], loading: false, error: null }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({ typeStorageAssets: [], loading: false, error: null }),
}))

afterEach(() => forgetTaskEditorTab())

const ideas = [
  { emoji: '🌌', title: 'Swap the background', copyCode: 'background("navy")' },
  { emoji: '🚀', title: 'Bigger', copyCode: 'size = 40', copyAfter: 'size = 10' },
]
const task = { id: 2, title: 'Make it your own', starterCode: 'size = 10\n', copyIdeas: ideas }

function Editor({ onUpdate }) {
  const [current, setCurrent] = useState(task)
  return (
    <TaskEditor
      task={current}
      lesson={{ id: 'demo', title: 'Demo', type: 'python', tasks: [current] }}
      onUpdate={(next) => {
        onUpdate(next)
        setCurrent(next)
      }}
    />
  )
}

describe('copyIdeas in the Builder', () => {
  it('names the idea tabs on Settings and keeps them through an edit', async () => {
    const user = userEvent.setup()
    const onUpdate = vi.fn()
    render(<Editor onUpdate={onUpdate} />)
    await user.type(screen.getByDisplayValue('Make it your own'), '!')
    expect(onUpdate.mock.lastCall[0].copyIdeas).toEqual(ideas)
    await user.click(screen.getByRole('tab', { name: /^Settings/ }))
    expect(screen.getByTestId('task-editor-copy-ideas')).toHaveTextContent(
      'Idea tabs: 🌌 Swap the background · 🚀 Bigger.'
    )
  })

  it('the export keeps copyIdeas as written', () => {
    expect(normalizeTasksForExport([task])[0].copyIdeas).toEqual(ideas)
  })
})
