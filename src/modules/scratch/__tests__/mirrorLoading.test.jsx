import React from 'react'
import { render, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ScratchWorkspace from '../ScratchWorkspace.jsx'
import { loadWorkspace } from '../scratch.js'
import { preloadSoundUrl } from '../scratchSounds.js'

// The tutor's "watch one student" mirror: what it is sent when watching starts, and how it loads.
vi.mock('../scratch.js', async (original) => {
  const actual = await original()
  return { ...actual, loadWorkspace: vi.fn(actual.loadWorkspace) }
})
vi.mock('../scratchSounds.js', async (original) => ({
  ...(await original()),
  preloadSoundUrl: vi.fn(),
}))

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
beforeEach(() => vi.clearAllMocks())

const sprite = { id: 'a', name: 'a', type: 'cat', x: 10, y: 20 }
const task = {
  id: 't1',
  sprites: [{ ...sprite, sounds: [{ name: 'beep', audio: 'beep.mp3' }] }],
}
const blocks = () => ({ a: { blocks: { languageVersion: 0, blocks: [] } } })
const ready = (c) =>
  waitFor(() => expect(c.textContent).not.toContain('Getting Scratch ready'), { timeout: 30000 })

describe('Scratch watched by a tutor', () => {
  it('sends the sprites, backdrop and selected sprite as soon as watching starts', async () => {
    const spy = vi.fn()
    const props = { task, initialStates: {}, onSpriteStatesChange: spy }
    const r = render(<ScratchWorkspace {...props} />)
    await ready(r.container)
    expect(spy).not.toHaveBeenCalled()

    r.rerender(<ScratchWorkspace {...props} syncNowKey="s1" />)
    await waitFor(() => expect(spy).toHaveBeenCalled())
    const [states, clones, , selected, slowMo] = spy.mock.calls.at(-1)
    expect(states.a).toMatchObject({ x: 10, y: 20 })
    expect(clones).toEqual({})
    expect(selected).toBe('a')
    expect(slowMo ?? null).toBeNull()
  }, 60000)

  it('loads the blocks once into a read-only mirror, and again only when they change', async () => {
    const state = blocks()
    const props = { task, readOnly: true, initialState: state }
    const r = render(<ScratchWorkspace {...props} externalState={state} />)
    await ready(r.container)
    expect(loadWorkspace).toHaveBeenCalledTimes(1)
    r.rerender(<ScratchWorkspace {...props} externalState={blocks()} />)
    await waitFor(() => expect(loadWorkspace).toHaveBeenCalledTimes(2))
  }, 60000)

  it('shows sprites, backdrops and variables that arrive after the mirror opened', async () => {
    const props = { task, readOnly: true, watchView: true }
    const r = render(<ScratchWorkspace {...props} />)
    await ready(r.container)
    const added = { id: 'n1', name: 'Newbie', type: 'cat', x: 0, y: 0, studentAdded: true }
    const state = {
      ...blocks(),
      n1: { blocks: { languageVersion: 0, blocks: [{ type: 'event_whenflagclicked' }] } },
      __meta__: {
        addedSprites: [added],
        addedBackdrops: [{ name: 'Moon', colour: '#000', studentAdded: true }],
        createdVariables: [{ name: 'score', showOnStage: true }],
        variableValues: { score: 7 },
      },
    }
    const live = {
      spriteStates: { n1: { x: 55, y: 6, direction: 90, size: 100, visible: true } },
    }
    r.rerender(
      <ScratchWorkspace
        {...props}
        initialState={state}
        externalState={state}
        externalSpriteState={live}
        remoteSelectedSpriteId="n1"
      />
    )
    await waitFor(() => expect(r.container.textContent).toContain('Newbie'))
    expect(r.container.textContent).toContain('score')
    // The new sprite's workspace gets its blocks.
    await waitFor(() => expect(loadWorkspace.mock.calls.some((c) => c[2] === state.n1)).toBe(true))
    // The same save again adds nothing twice.
    r.rerender(
      <ScratchWorkspace {...props} externalState={{ ...state }} externalSpriteState={live} />
    )
    expect(r.container.textContent.split('Newbie').length).toBe(2)
  }, 60000)

  it('opens a tutor view on the first sprite that has blocks', async () => {
    const two = { id: 't2', sprites: [sprite, { ...sprite, id: 'b', name: 'b' }] }
    const state = {
      b: { blocks: { languageVersion: 0, blocks: [{ type: 'event_whenflagclicked' }] } },
    }
    const props = { task: two, readOnly: true, watchView: true }
    const r = render(<ScratchWorkspace {...props} />)
    await ready(r.container)
    // One editor per sprite, stacked; only the selected one is visible.
    const shown = () =>
      [...r.container.querySelectorAll('[data-testid="scratch-blocks"] div')]
        .filter((el) => el.style.position === 'absolute' && el.style.pointerEvents)
        .map((el) => el.style.visibility)
    expect(shown()).toEqual(['visible', 'hidden'])
    r.rerender(<ScratchWorkspace {...props} initialState={state} externalState={state} />)
    await waitFor(() => expect(shown()).toEqual(['hidden', 'visible']))
  }, 60000)

  it('does not reload its own edit in an editable tutor workspace', async () => {
    const reported = []
    function Host({ watched }) {
      const [state, setState] = React.useState(blocks)
      return (
        <ScratchWorkspace
          task={task}
          watchView
          initialState={state}
          externalState={state}
          syncNowKey={watched}
          onStateChange={(next) => {
            reported.push(next)
            setState(next)
          }}
        />
      )
    }
    const r = render(<Host />)
    await ready(r.container)
    const loads = loadWorkspace.mock.calls.length
    r.rerender(<Host watched="x" />)
    await waitFor(() => expect(reported.length).toBeGreaterThan(0))
    expect(loadWorkspace.mock.calls.length).toBe(loads)
  }, 60000)

  it('never blanks tutor work that arrives while the editor is still loading', async () => {
    const onStateChange = vi.fn()
    const state = {
      a: { blocks: { languageVersion: 0, blocks: [{ type: 'event_whenflagclicked' }] } },
    }
    const props = { task, watchView: true, onStateChange }
    const r = render(<ScratchWorkspace {...props} />)
    r.rerender(<ScratchWorkspace {...props} initialState={state} externalState={state} />)
    await ready(r.container)
    await waitFor(() => expect(loadWorkspace).toHaveBeenCalled())
    await new Promise((done) => setTimeout(done, 600))
    for (const [reported] of onStateChange.mock.calls) {
      expect(reported.a.blocks.blocks).toHaveLength(1)
    }
  }, 60000)

  it('does not preload sounds for a read-only mirror, but does once it can be edited', async () => {
    const props = { task, initialStates: {}, assetsPath: 'https://example.test' }
    const r = render(<ScratchWorkspace {...props} readOnly />)
    await ready(r.container)
    expect(preloadSoundUrl).not.toHaveBeenCalled()
    r.rerender(<ScratchWorkspace {...props} />)
    await waitFor(() => expect(preloadSoundUrl).toHaveBeenCalled())
  }, 60000)

  it('says what the empty blocks mirror is waiting for', async () => {
    const props = { task, readOnly: true }
    const r = render(<ScratchWorkspace {...props} waitingNote="Waiting for their blocks…" />)
    await ready(r.container)
    expect(r.container.textContent).toContain('Waiting for their blocks…')
    r.rerender(<ScratchWorkspace {...props} />)
    expect(r.container.textContent).not.toContain('Waiting for their blocks…')
  }, 60000)
})
