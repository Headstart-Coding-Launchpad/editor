// The stage a child leaves is the stage they come back to: after a reload (or any remount from
// their saved work) the sprites stand where they were, in the costume and on the backdrop they
// had. Real workspace, real Blockly.
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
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
  sprites: [{ id: 'a', name: 'Ant', type: 'cat', x: 10, y: 20 }],
  backdrops: [
    { name: 'plain', color: '#fff' },
    { name: 'beach', color: '#fc0' },
  ],
}
const num = (n) => ({ shadow: { type: 'math_number', fields: { NUM: String(n) } } })
// when flag clicked → go to x: 55 y: -30 → switch backdrop to beach
const program = {
  a: {
    blocks: {
      blocks: [
        {
          type: 'event_whenflagclicked',
          x: 10,
          y: 10,
          next: {
            block: {
              type: 'motion_gotoxy',
              inputs: { X: num(55), Y: num(-30) },
              next: { block: { type: 'looks_switchbackdropto', fields: { BACKDROP: 'beach' } } },
            },
          },
        },
      ],
    },
  },
}
const numbers = (c) => [...c.querySelectorAll('input[type="number"]')].map((i) => i.value)
// Ready, and a frame on: the loaded blocks' own change events are ignored until then.
const ready = async (c) => {
  await waitFor(
    () => {
      expect(c.textContent).not.toContain('Getting Scratch ready')
      expect(numbers(c).length).toBeGreaterThan(1)
    },
    { timeout: 30000 }
  )
  await act(() => new Promise((r) => setTimeout(r, 50)))
}
const lastSave = (spy) => JSON.parse(JSON.stringify(spy.mock.calls.at(-1)?.[0] ?? null))

describe('the stage survives a reload', () => {
  it('after a Run and a reload the sprite is where the program left it, on its backdrop', async () => {
    const save = vi.fn()
    const first = render(
      <ScratchWorkspace task={task} initialStates={program} onStateChange={save} runtimeKey="r1" />
    )
    await ready(first.container)
    fireEvent.click(first.getAllByLabelText('Run')[0])
    await waitFor(() => expect(numbers(first.container).slice(0, 2)).toEqual(['55', '-30']))
    // Saved on the usual debounce once the run ends: no save per step of the run.
    await waitFor(() => expect(lastSave(save)?.__meta__?.stage?.sprites?.a?.x).toBe(55), {
      timeout: 5000,
    })
    act(() => first.unmount())
    const saved = lastSave(save)
    expect(saved.__meta__.stage).toMatchObject({
      taskId: 't1',
      backdropName: 'beach',
      sprites: { a: { x: 55, y: -30 } },
    })

    // The reload: a new workspace from the saved work. Its next save still has the beach.
    const again = vi.fn()
    const r = render(
      <ScratchWorkspace task={task} initialStates={saved} onStateChange={again} runtimeKey="r2" />
    )
    await ready(r.container)
    await waitFor(() => expect(numbers(r.container).slice(0, 2)).toEqual(['55', '-30']))
    fireEvent.change(r.container.querySelector('input[type="number"]'), {
      target: { value: '0' },
    })
    act(() => r.unmount())
    expect(lastSave(again).__meta__.stage).toMatchObject({
      backdropName: 'beach',
      sprites: { a: { x: 0, y: -30 } },
    })
  }, 60000)

  it('keeps a sprite moved by hand, saved as the workspace closes', async () => {
    const save = vi.fn()
    const first = render(
      <ScratchWorkspace task={task} initialStates={{}} onStateChange={save} runtimeKey="r3" />
    )
    await ready(first.container)
    fireEvent.change(first.container.querySelector('input[type="number"]'), {
      target: { value: '-120' },
    })
    act(() => first.unmount())
    const saved = lastSave(save)
    expect(saved.__meta__.stage.sprites.a).toMatchObject({ x: -120, y: 20 })
    // A stage alone carries no variable values to another task.
    expect(saved.__meta__.variableValues).toBeUndefined()

    const r = render(<ScratchWorkspace task={task} initialStates={saved} />)
    await ready(r.container)
    await waitFor(() => expect(numbers(r.container).slice(0, 2)).toEqual(['-120', '20']))
  }, 60000)

  it('an old save with no stage loads as before, and an untouched stage saves nothing new', async () => {
    const save = vi.fn()
    const r = render(
      <ScratchWorkspace task={task} initialStates={program} onStateChange={save} runtimeKey="r4" />
    )
    await ready(r.container)
    expect(numbers(r.container).slice(0, 2)).toEqual(['10', '20'])
    // Pressing Stop with nothing moved saves no stage.
    fireEvent.click(r.getAllByLabelText('Stop')[0])
    act(() => r.unmount())
    expect(save).toHaveBeenCalled()
    expect(save.mock.calls.every(([states]) => !states.__meta__)).toBe(true)
  }, 60000)

  it('ignores a stage saved on another task (work carried from an earlier task)', async () => {
    const carried = {
      ...program,
      __meta__: { stage: { taskId: 'earlier', sprites: { a: { x: 99, y: 99 } } } },
    }
    const r = render(<ScratchWorkspace task={task} initialStates={carried} />)
    await ready(r.container)
    expect(numbers(r.container).slice(0, 2)).toEqual(['10', '20'])
  }, 60000)

  it('a removed starter sprite stays removed after a reload', async () => {
    const twoSprites = {
      ...task,
      allowRemoveSprite: true,
      allowRemoveStarterSprites: true,
      sprites: [...task.sprites, { id: 'b', name: 'Bumblebee', type: 'cat', x: 0, y: 0 }],
    }
    const saved = { __meta__: { stage: { taskId: 't1', removedSprites: ['b'] } } }
    const save = vi.fn()
    const r = render(
      <ScratchWorkspace
        task={twoSprites}
        initialStates={saved}
        onStateChange={save}
        runtimeKey="r5"
      />
    )
    await ready(r.container)
    expect(r.container.textContent).toContain('Ant')
    expect(r.container.textContent).not.toContain('Bumblebee')
    await waitFor(() => expect(lastSave(save)?.__meta__?.stage?.removedSprites).toEqual(['b']))
  }, 60000)

  it('a tutor watching sees the saved positions, and the live ones once they arrive', async () => {
    const saved = {
      ...program,
      __meta__: { stage: { taskId: 't1', sprites: { a: { x: -70, y: 40 } } } },
    }
    const props = { task, readOnly: true, watchView: true, initialState: saved }
    const r = render(<ScratchWorkspace {...props} externalState={saved} />)
    await ready(r.container)
    await waitFor(() => expect(numbers(r.container).slice(0, 2)).toEqual(['-70', '40']))
    // Newer saved work with the sprite somewhere else, still no live positions.
    const newer = { ...saved, __meta__: { stage: { taskId: 't1', sprites: { a: { x: -20 } } } } }
    r.rerender(<ScratchWorkspace {...props} externalState={newer} />)
    await waitFor(() => expect(numbers(r.container).slice(0, 2)).toEqual(['-20', '20']))
    const live = { spriteStates: { a: { x: 5, y: 6, direction: 90, size: 100, visible: true } } }
    r.rerender(<ScratchWorkspace {...props} externalState={saved} externalSpriteState={live} />)
    await waitFor(() => expect(numbers(r.container).slice(0, 2)).toEqual(['5', '6']))
  }, 60000)

  it('a Builder editor (no runtimeKey) never saves a stage into authored blocks', async () => {
    const save = vi.fn()
    const r = render(<ScratchWorkspace task={task} initialStates={{}} onStateChange={save} />)
    await ready(r.container)
    fireEvent.change(r.container.querySelector('input[type="number"]'), {
      target: { value: '-120' },
    })
    act(() => r.unmount())
    expect(save.mock.calls.every(([states]) => !states.__meta__?.stage)).toBe(true)
  }, 60000)
})
