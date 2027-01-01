// A tutor's Edit Blocks saves over the child's work, and the child's Run is what the tutor's copy
// and later lessons start from: neither may drop what `__meta__` holds. Real workspace.
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { hashSubmission } from '../../../badges/signals.js'
import scratch from '../definition.js'
import ScratchWorkspace from '../ScratchWorkspace.jsx'

const originalGetContext = HTMLCanvasElement.prototype.getContext
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function getContext(kind) {
    return kind === '2d'
      ? new Proxy(
          { canvas: this },
          {
            get: (t, p) => (p in t ? t[p] : p === 'measureText' ? () => ({ width: 0 }) : () => {}),
            set: (t, p, v) => ((t[p] = v), true),
          }
        )
      : null
  }
})
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext
})

const task = {
  id: 't1',
  allowRemoveSprite: true,
  allowRemoveStarterSprites: true,
  sprites: [
    { id: 'a', name: 'Ant', type: 'cat', x: 10, y: 20 },
    { id: 'b', name: 'Bee', type: 'cat', x: 0, y: 0 },
    { id: 'c', name: 'Cow', type: 'cat', x: 0, y: 0 },
  ],
}
const dog = { id: 'dog', name: 'Dog', type: 'cat', x: 1, y: 2, studentAdded: true }
const ready = async (c) => {
  await waitFor(() => expect(c.textContent).not.toContain('Getting Scratch ready'), {
    timeout: 30000,
  })
  await act(() => new Promise((r) => setTimeout(r, 50)))
}
const lastSave = (spy) => JSON.parse(JSON.stringify(spy.mock.calls.at(-1)?.[0] ?? null))
const childWork = {
  __meta__: {
    addedSprites: [dog],
    stage: {
      taskId: 't1',
      sprites: { a: { x: 55, y: -30 }, dog: { x: 7, y: 8 } },
      removedSprites: ['b'],
    },
  },
}
// The tutor's editor (StudentModal) has no runtimeKey.
const tutorEdit = async (work) => {
  const save = vi.fn()
  const r = render(
    <ScratchWorkspace task={task} initialState={work} onStateChange={save} keepStage />
  )
  await ready(r.container)
  await waitFor(() => expect(save).toHaveBeenCalled())
  return { r, save }
}

describe("a tutor's block edit keeps the child's stage", () => {
  it('keeps the saved sprite positions', async () => {
    const { save } = await tutorEdit(childWork)
    expect(lastSave(save).__meta__.stage.sprites).toEqual(childWork.__meta__.stage.sprites)
  }, 60000)

  it('keeps removed sprites removed', async () => {
    const { save } = await tutorEdit(childWork)
    expect(lastSave(save).__meta__.stage.removedSprites).toEqual(['b'])
  }, 60000)

  it("records a sprite the tutor removes, on top of the child's own", async () => {
    const { r, save } = await tutorEdit(childWork)
    const crosses = r.getAllByTitle('Remove sprite')
    fireEvent.click(crosses[crosses.length - 2]) // Cow
    fireEvent.click(r.getByText('Remove', { selector: 'button' }))
    await waitFor(() => expect(lastSave(save).__meta__.stage.removedSprites).toEqual(['b', 'c']))
    expect(lastSave(save).__meta__.stage.sprites.a).toEqual({ x: 55, y: -30 })
  }, 60000)
})

describe("a child's Run reports what they added", () => {
  it('sends an added sprite with the work, whatever the check asks', async () => {
    const report = vi.fn()
    const r = render(
      <ScratchWorkspace
        task={{ ...task, check: { type: 'run_attempted' } }}
        initialStates={childWork}
        onStateChange={vi.fn()}
        onCheckResult={report}
        runtimeKey="k"
      />
    )
    await ready(r.container)
    fireEvent.click(r.getAllByLabelText('Run')[0])
    await waitFor(() => expect(report).toHaveBeenCalled())
    const meta = report.mock.calls.at(-1)[1].workspaceStates.__meta__
    expect(meta?.addedSprites?.map((s) => s.id)).toEqual(['dog'])
  }, 60000)
})

describe('a Run report and the attempt it logs', () => {
  it('sends the current stage even when a save is still waiting', async () => {
    const report = vi.fn()
    const r = render(
      <ScratchWorkspace
        task={{ ...task, check: { type: 'run_attempted' } }}
        initialStates={childWork}
        onStateChange={vi.fn()}
        onCheckResult={report}
        runtimeKey="k2"
      />
    )
    await ready(r.container)
    const crosses = r.getAllByTitle('Remove sprite')
    fireEvent.click(crosses[crosses.length - 2]) // Cow
    fireEvent.click(r.getByText('Remove', { selector: 'button' }))
    fireEvent.click(r.getAllByLabelText('Run')[0])
    await waitFor(() => expect(report).toHaveBeenCalled())
    const meta = report.mock.calls.at(-1)[1].workspaceStates.__meta__
    expect(meta.stage.removedSprites).toEqual(['b', 'c'])
  }, 60000)

  it('keeps the full state as the attempt, and hashes only the work itself', () => {
    const work = (x, score) => ({
      a: { blocks: 1 },
      __meta__: {
        addedSprites: [dog],
        variableValues: { score },
        shownVariables: { taskId: 't1', at: x, values: { score } },
        stage: { taskId: 't1', sprites: { a: { x } }, backdropName: `${x}`, removedSprites: ['b'] },
      },
    })
    expect(scratch.wire.submission(work(1, 1))).toEqual(work(1, 1))
    expect(hashSubmission(work(1, 1))).toBe(hashSubmission(JSON.stringify(work(2, 2))))
    const more = work(1, 1)
    more.__meta__.stage.removedSprites = ['b', 'c']
    expect(hashSubmission(more)).not.toBe(hashSubmission(work(1, 1)))
    const moved = { a: {}, __meta__: { stage: { taskId: 't1', sprites: { a: { x: 5 } } } } }
    expect(hashSubmission(moved)).toBe(hashSubmission({ a: {} }))
    expect(hashSubmission(null)).toBeNull()
  })
})
