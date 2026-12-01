// Scratch work loss, code review follow-up, on the real workspace and real Blockly.
import React, { useState } from 'react'
import { act, render, waitFor } from '@testing-library/react'
import * as Blockly from 'blockly'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace.jsx'
import ScratchWorkspace from '../ScratchWorkspace.jsx'
import ScratchTeacherLiveView from '../TeacherLiveView.jsx'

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

const sprite = (id) => ({ id, name: id, type: 'cat', x: 0, y: 0 })
const task = {
  id: 't1',
  sprites: [sprite('a'), sprite('b')],
  backdrops: [{ name: 'plain', color: '#fff' }],
}
const one = (type, extra = {}) => ({ blocks: { blocks: [{ type, x: 10, y: 10, ...extra }] } })
const wait = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))
const ready = (c) =>
  waitFor(() => expect(c.textContent).not.toContain('Getting Scratch ready'), { timeout: 30000 })
const workspaces = () => Blockly.Workspace.getAll().filter((ws) => !ws.isFlyout && ws.rendered)
const all = () => workspaces().flatMap((ws) => ws.getAllBlocks(false))
const count = (type) => all().filter((b) => b.type === type).length
const addBlock = (type) =>
  Blockly.serialization.blocks.append({ type, x: 200, y: 200 }, workspaces()[0])

// TeacherView's main panel: its work comes back to it, and is replaced from outside.
const panel = {}
function Panel({ initial }) {
  const [work, setWork] = useState(initial)
  panel.work = work
  panel.replace = setWork
  return (
    <ScratchTeacherLiveView
      task={task}
      lesson={{}}
      displayState={work}
      readOnly={false}
      isInSandbox
      onChange={setWork}
    />
  )
}

describe('the tutor main panel shows only the work it was given', () => {
  const old = { a: one('motion_movesteps'), b: one('motion_turnright') }

  it.each([
    ['no starter', null, 0],
    ['a starter for one sprite', { a: one('looks_show') }, 1],
  ])(
    'replaced by %s while Blockly was still loading',
    async (_, next, shown) => {
      const r = render(<Panel initial={old} />)
      act(() => panel.replace(next))
      await ready(r.container)
      await wait(100)
      expect(count('motion_movesteps') + count('motion_turnright')).toBe(0)
      expect(count('looks_show')).toBe(shown)
    },
    60000
  )

  it('Reset starter clears what was there, and a waiting edit does not bring it back', async () => {
    const r = render(<Panel initial={old} />)
    await ready(r.container)
    await waitFor(() => expect(count('motion_movesteps')).toBe(1))
    await wait(100)
    addBlock('looks_hide')
    await wait(50)
    act(() => panel.replace({ a: one('looks_show') }))
    await ready(r.container)
    await wait(1300)
    expect(count('motion_turnright') + count('motion_movesteps') + count('looks_hide')).toBe(0)
    expect(JSON.stringify(panel.work)).not.toMatch(/motion_|looks_hide/)
    addBlock('looks_think')
    await wait(1300)
    expect(JSON.stringify(panel.work)).toContain('looks_think')
    expect(JSON.stringify(panel.work)).not.toContain('motion_')
    // Its own edit coming back does not rebuild the workspace.
    expect(count('looks_think')).toBe(1)
  }, 60000)
})

describe('work loaded after the workspace opened', () => {
  const incoming = {
    a: one('motion_goto', { fields: { TO: 'added1' } }),
    b: one('looks_switchbackdropto', {
      fields: { BACKDROP: 'beach' },
      next: { block: { type: 'data_showvariable', fields: { VARIABLE: 'lives' } } },
    }),
    added1: one('motion_goto', { fields: { TO: 'a' } }),
    __meta__: {
      addedSprites: [{ id: 'added1', name: 'Dog', type: 'cat', studentAdded: true }],
      addedBackdrops: [{ name: 'beach', color: '#000', studentAdded: true }],
      createdVariables: [{ name: 'lives' }],
    },
  }

  it('keeps its added sprites, backdrops and variables, and saves them', async () => {
    const onStateChange = vi.fn()
    const applied = vi.fn()
    const props = { task, onStateChange, onExternalStateApplied: applied }
    const r = render(<ScratchWorkspace {...props} />)
    await ready(r.container)
    r.rerender(<ScratchWorkspace {...props} externalState={incoming} />)
    await waitFor(() => expect(applied).toHaveBeenCalled())
    await wait(1300)
    const saved = onStateChange.mock.calls.at(-1)[0]
    expect(saved.__meta__?.addedSprites.map((s) => s.id)).toEqual(['added1'])
    expect(saved.__meta__.addedBackdrops.map((b) => b.name)).toEqual(['beach'])
    expect(saved.__meta__.createdVariables).toEqual([{ name: 'lives' }])
    const text = JSON.stringify(saved)
    expect(saved.added1.blocks.blocks[0].fields.TO).toBe('a')
    expect(saved.a.blocks.blocks[0].fields.TO).toBe('added1')
    expect(text).toContain('"BACKDROP":"beach"')
    expect(text).toContain('"VARIABLE":"lives"')
  }, 60000)
})

describe('a bare (not sprite-keyed) starter', () => {
  it('is not loaded again on a re-render, so edits stay', async () => {
    const bare = one('motion_movesteps')
    const view = () => <ScratchWorkspace task={task} initialState={bare} externalState={bare} />
    const r = render(view())
    await ready(r.container)
    await wait(100)
    addBlock('looks_show')
    r.rerender(view())
    await wait(100)
    expect(count('looks_show')).toBe(1)
    expect(count('motion_movesteps')).toBe(1)
  }, 60000)
})

describe('personal sandbox in a composed lesson', () => {
  const key = (name) => `headstart_l1_${name}_s1`
  const moduleLesson = { tasks: [], lessonModule: { id: 'm1' }, sandboxStarter: null }

  it.each([
    ['the module save', { module_m1_sandbox: 'looks_show' }, 'looks_show'],
    [
      'the module save over an older one',
      { module_m1_sandbox: 'looks_show', personalsandbox: 'looks_hide' },
      'looks_show',
    ],
    ['an older save without a module id', { personalsandbox: 'looks_hide' }, 'looks_hide'],
  ])(
    'comes back with %s',
    async (_, records, shown) => {
      for (const [name, type] of Object.entries(records))
        localStorage.setItem(key(name), JSON.stringify({ state: { sprite1: one(type) } }))
      const before = Object.keys(records).map((name) => localStorage.getItem(key(name)))
      const r = render(
        <StudentWorkspace
          lesson={moduleLesson}
          task={{ id: 't1' }}
          cs={{ inPersonalSandbox: true }}
          lessonId="l1"
          identityId="s1"
          currentTaskId="t1"
        />
      )
      await ready(r.container)
      await waitFor(() => expect(count(shown)).toBeGreaterThan(0))
      expect(Object.keys(records).map((name) => localStorage.getItem(key(name)))).toEqual(before)
    },
    60000
  )
})
