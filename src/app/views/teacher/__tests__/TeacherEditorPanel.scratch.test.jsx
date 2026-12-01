import React, { useState } from 'react'
import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The tutor's main panel for a Scratch task: the real panel and the real ScratchTeacherLiveView,
// only the Blockly workspace mocked.
const seen = vi.hoisted(() => [])
vi.mock('../../../../modules/scratch/ScratchWorkspace.jsx', () => ({
  default: (props) => {
    seen.push(props)
    return <div data-testid="scratch-workspace" />
  },
  SPRITE_TYPES: [],
}))
vi.mock('../../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))

import TeacherEditorPanel from '../TeacherEditorPanel'
import { taskStarterWork } from '../../../teacherSandboxWork'
import { getModuleDefinition } from '../../../../modules/definitions.js'

const blocks = (type) => ({ a: { blocks: { blocks: [{ type }] } } })
const stack = (label) => ({ label, blocks: [] })
const task = {
  id: 1,
  title: 'Move',
  predefinedBlocks: [{ type: 'task_block' }],
  codeStages: [
    {
      label: 'Starter',
      role: 'starter',
      blocks: blocks('starter'),
      prebuiltStacks: [stack('starter stack')],
    },
    { label: 'Help', role: 'support', blocks: blocks('support'), prebuiltStacks: [stack('help')] },
  ],
  completeBlocks: blocks('complete'),
}
const lesson = { type: 'scratch', tasks: [task] }
const panel = (props = {}) => (
  <TeacherEditorPanel
    lesson={lesson}
    task={task}
    displayTaskId={1}
    taskCodeStages={task.codeStages}
    teacherCodeTab="starter"
    setTeacherCodeTab={() => {}}
    activeTeacherStage={null}
    liveState={blocks('starter')}
    onChange={() => {}}
    {...props}
  />
)
const last = () => seen.at(-1)

describe('TeacherEditorPanel with a Scratch task', () => {
  beforeEach(() => {
    seen.length = 0
  })

  it('shows the starter blocks, read-only, with the task and starter snippets', () => {
    render(panel())
    expect(last().initialState).toEqual(blocks('starter'))
    expect(last().externalState).toBe(last().initialState)
    expect(last().readOnly).toBe(true)
    expect(last().predefinedBlocks).toEqual([{ type: 'task_block' }])
    expect(last().prebuiltStacks).toEqual([stack('starter stack')])
  })

  it('shows the complete blocks on their tab', () => {
    render(panel({ teacherCodeTab: 'complete' }))
    expect(last().externalState).toEqual(blocks('complete'))
  })

  it.each([{ isInSandbox: true }, { liveDemo: true }])(
    'is editable and unrestricted for the tutor work (%o), handing edits straight back',
    (mode) => {
      function Host() {
        const [work, setWork] = useState(() => blocks('mine'))
        return panel({ ...mode, liveState: work, onChange: setWork })
      }
      render(<Host />)
      expect(last().readOnly).toBe(false)
      expect(last().unrestricted).toBe(true)
      expect(last().externalState).toEqual(blocks('mine'))
      const snippets = last().prebuiltStacks
      const edited = blocks('edited')
      act(() => last().onStateChange(edited))
      // The very object the workspace reported comes back, so it knows not to load it again.
      expect(last().externalState).toBe(edited)
      expect(last().prebuiltStacks).toBe(snippets)
    }
  )

  it('keeps the same snippet lists across renders', () => {
    const r = render(panel())
    const first = last()
    r.rerender(panel())
    expect(last().prebuiltStacks).toBe(first.prebuiltStacks)
    expect(last().predefinedBlocks).toBe(first.predefinedBlocks)
  })
})

describe('the Scratch teacher starter', () => {
  const definition = getModuleDefinition('scratch')

  it('falls back to the starter stage blocks, for the Starter tab and the sandbox', () => {
    expect(taskStarterWork(definition, task)).toEqual(blocks('starter'))
    expect(definition.lifecycle.sandboxStarter({}, task)).toEqual(blocks('starter'))
    expect(taskStarterWork(definition, { starterBlocks: blocks('own') })).toEqual(blocks('own'))
    expect(taskStarterWork(definition, {})).toBeNull()
  })
})
