// Scratch work loss (tutor report, 1 Dec 2026), on the real workspace and real Blockly.
import React from 'react'
import { act, render, waitFor } from '@testing-library/react'
import * as Blockly from 'blockly'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace.jsx'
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
afterEach(() => localStorage.clear())

const task = {
  id: 't1',
  sprites: [{ id: 'a', name: 'a', type: 'cat', x: 0, y: 0 }],
  backdrops: [{ name: 'plain', color: '#fff' }],
  variables: [{ name: 'score' }],
}
const hat = (next) => ({
  blocks: { blocks: [{ type: 'event_whenflagclicked', x: 10, y: 10, next: { block: next } }] },
})
const goTo = (to) => ({ type: 'motion_goto', fields: { TO: to } })
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))
const ready = (c) =>
  waitFor(() => expect(c.textContent).not.toContain('Getting Scratch ready'), { timeout: 30000 })
const blocks = (type) =>
  Blockly.Workspace.getAll()
    .filter((ws) => !ws.isFlyout && ws.rendered)
    .flatMap((ws) => ws.getAllBlocks(false))
    .filter((b) => b.type === type)
const addBlock = (type) => {
  const ws = Blockly.Workspace.getAll().find((w) => !w.isFlyout && w.rendered)
  Blockly.serialization.blocks.append({ type, x: 200, y: 200 }, ws)
}
const types = (states) => JSON.stringify(states ?? null)

describe('dropdown values survive a reload', () => {
  it('keeps values that point at added sprites, backdrops, variables and costumes', async () => {
    const saved = {
      a: hat({
        ...goTo('added1'),
        next: {
          block: {
            type: 'looks_switchcostumeto',
            fields: { COSTUME: 'mine' },
            next: {
              block: {
                type: 'looks_switchbackdropto',
                fields: { BACKDROP: 'beach' },
                next: { block: { type: 'data_showvariable', fields: { VARIABLE: 'lives' } } },
              },
            },
          },
        },
      }),
      added1: hat(goTo('a')),
      __meta__: {
        addedSprites: [{ id: 'added1', name: 'Dog', type: 'cat', studentAdded: true }],
        addedBackdrops: [{ name: 'beach', color: '#000', studentAdded: true }],
        createdVariables: [{ name: 'lives' }],
        addedCostumes: { a: [{ name: 'mine', emoji: '*', studentAdded: true }] },
        addedSounds: {},
      },
    }
    const onStateChange = vi.fn()
    const r = render(
      <ScratchWorkspace task={task} initialState={saved} onStateChange={onStateChange} />
    )
    await ready(r.container)
    await waitFor(() => expect(blocks('motion_goto')).toHaveLength(2))
    expect(
      blocks('motion_goto')
        .map((b) => b.getFieldValue('TO'))
        .sort()
    ).toEqual(['a', 'added1'])
    expect(blocks('looks_switchcostumeto')[0].getFieldValue('COSTUME')).toBe('mine')
    expect(blocks('looks_switchbackdropto')[0].getFieldValue('BACKDROP')).toBe('beach')
    expect(blocks('data_showvariable')[0].getFieldValue('VARIABLE')).toBe('lives')
    r.unmount()
  }, 60000)
})

describe('the last second of edits is saved', () => {
  const mount = async (props) => {
    const onStateChange = vi.fn()
    const all = { task, initialState: { a: hat(goTo('_random_')) }, onStateChange, ...props }
    const r = render(<ScratchWorkspace {...all} />)
    await ready(r.container)
    await wait(1300) // the load's own events and their debounced save
    onStateChange.mockClear()
    act(() => blocks('motion_goto')[0].setFieldValue('_mouse_', 'TO'))
    await wait(100)
    expect(onStateChange).not.toHaveBeenCalled()
    return { r, all, onStateChange }
  }

  it.each(['pagehide', 'visibilitychange'])(
    'on %s',
    async (name) => {
      const { r, onStateChange } = await mount()
      const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      act(() => {
        ;(name === 'pagehide' ? window : document).dispatchEvent(new Event(name))
      })
      expect(types(onStateChange.mock.calls.at(-1)?.[0])).toContain('_mouse_')
      hidden.mockRestore()
      r.unmount()
    },
    60000
  )

  it('when Go Live starts, before the broadcast replaces the blocks', async () => {
    const { r, all, onStateChange } = await mount()
    r.rerender(
      <ScratchWorkspace
        {...all}
        readOnly
        onStateChange={undefined}
        externalState={{ a: hat({ type: 'motion_ifonedge_bounce' }) }}
      />
    )
    expect(onStateChange).toHaveBeenCalledTimes(1)
    expect(types(onStateChange.mock.calls[0][0])).toContain('_mouse_')
    expect(types(onStateChange.mock.calls[0][0])).not.toContain('motion_ifonedge_bounce')
    r.unmount()
  }, 60000)
})

// StudentWorkspace over the real ScratchWorkspace, with a stand-in for useStudentCodeState.
const makeCs = (extra = {}) => ({
  inPersonalSandbox: false,
  scratchExternalState: null,
  scratchSandboxProject: null,
  readSavedTaskCode: () => null,
  readTeacherSandboxWork: () => null,
  consumePushedWork: vi.fn(),
  handleScratchChange: vi.fn(),
  handleScratchActivity: vi.fn(),
  handleScratchSpriteState: vi.fn(),
  handleScratchCursor: vi.fn(),
  handleScratchBlockDrag: vi.fn(),
  handleScratchCheck: vi.fn(),
  ...extra,
})
const studentProps = (cs, extra = {}) => ({
  lesson: { tasks: [task], sandboxStarter: null, sandboxSprites: task.sprites },
  task,
  cs,
  lessonId: 'l1',
  identityId: 's1',
  activeStudentView: null,
  viewingTaskId: null,
  currentTaskId: 't1',
  isSandbox: false,
  isViewingPrev: false,
  isForcedTeacherLive: false,
  isTeacherEditing: false,
  teacherLiveCode: '',
  displayCode: '',
  ...extra,
})
const savedAs = (to) => () => ({ state: { a: hat(goTo(to)) } })
const targets = () => blocks('motion_goto').map((b) => b.getFieldValue('TO'))

describe('StudentWorkspace', () => {
  it('hands pushed blocks back as used, and saves them with the rest', async () => {
    const cs = makeCs({ scratchExternalState: { a: hat(goTo('_mouse_')) } })
    const r = render(<StudentWorkspace {...studentProps(cs)} />)
    await ready(r.container)
    await waitFor(() => expect(cs.consumePushedWork).toHaveBeenCalledWith(false))
    await waitFor(
      () => expect(types(cs.handleScratchChange.mock.calls.at(-1)?.[0])).toContain('_mouse_'),
      {
        timeout: 5000,
      }
    )
    r.unmount()
  }, 60000)

  it('opens the tutor sandbox from the saved sandbox work', async () => {
    const cs = makeCs({
      readSavedTaskCode: savedAs('_random_'),
      readTeacherSandboxWork: () => ({ a: hat(goTo('_mouse_')) }),
    })
    const r = render(<StudentWorkspace {...studentProps(cs, { isSandbox: true })} />)
    await ready(r.container)
    await waitFor(() => expect(targets()).toEqual(['_mouse_']))
    r.unmount()
  }, 60000)

  it('brings back added sprites on re-entering the personal sandbox', async () => {
    const state = {
      a: hat(goTo('added1')),
      added1: hat(goTo('a')),
      __meta__: {
        addedSprites: [{ id: 'added1', name: 'Dog', type: 'cat', studentAdded: true }],
        addedBackdrops: [],
        createdVariables: [],
      },
    }
    localStorage.setItem('headstart_l1_personalsandbox_s1', JSON.stringify({ state }))
    const cs = makeCs({ inPersonalSandbox: true })
    const r = render(<StudentWorkspace {...studentProps(cs)} />)
    await ready(r.container)
    await waitFor(() => expect(targets().sort()).toEqual(['a', 'added1']))
    r.unmount()
  }, 60000)

  it("drops a cancelled tutor edit's blocks without saving them", async () => {
    const cs = makeCs({ readSavedTaskCode: savedAs('_random_') })
    const r = render(<StudentWorkspace {...studentProps(cs)} />)
    await ready(r.container)
    await wait(1300)
    const editing = {
      isTeacherEditing: true,
      teacherLiveCode: JSON.stringify({ a: hat(goTo('_mouse_')) }),
    }
    r.rerender(<StudentWorkspace {...studentProps(cs, editing)} />)
    await waitFor(() => expect(targets()).toEqual(['_mouse_']))
    await wait(100)
    cs.handleScratchChange.mockClear()
    r.rerender(<StudentWorkspace {...studentProps(cs)} />)
    await ready(r.container)
    await waitFor(() => expect(targets()).toEqual(['_random_']))
    act(() => addBlock('motion_ifonedge_bounce'))
    await wait(1300)
    const last = types(cs.handleScratchChange.mock.calls.at(-1)?.[0])
    expect(last).toContain('motion_ifonedge_bounce')
    expect(last).not.toContain('_mouse_')
    r.unmount()
  }, 60000)
})
