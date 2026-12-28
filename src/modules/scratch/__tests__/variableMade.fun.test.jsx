// "Make a variable called score": the task ticks when the CHILD makes it, and score is then theirs
// to use, on this task and the next, with no `score` authored anywhere. Real workspace and Blockly.
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import * as Blockly from 'blockly'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import ScratchWorkspace from '../ScratchWorkspace.jsx'
import { ScratchCheckEditor } from '../scratchEditors.jsx'
import { selectScratchInitialProject } from '../../../app/studentTaskContent.js'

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

const flag = (next) => ({
  cat: {
    blocks: { blocks: [{ type: 'event_whenflagclicked', x: 40, y: 40, next: { block: next } }] },
  },
})
const num = (n) => ({ VALUE: { shadow: { type: 'math_number', fields: { NUM: n } } } })
const starter = flag({ type: 'motion_movesteps' })
const task = {
  id: 't1',
  sprites: [{ id: 'cat', name: 'Cat', type: 'cat', x: 0, y: 0 }],
  starterBlocks: starter,
  allowCreateVariable: true,
  check: { type: 'variable_made', variableName: 'score' },
}
const settle = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))
const mainWorkspace = () => Blockly.Workspace.getAll().find((ws) => !ws.isFlyout && ws.rendered)
const paletteBlock = (type) =>
  mainWorkspace()
    .getFlyout()
    .getWorkspace()
    .getAllBlocks(false)
    .find((b) => b.type === type)
const names = (block) =>
  block
    .getField('VARIABLE')
    .getOptions(false)
    .map(([, value]) => value)

let opened = 0
async function open(states, over = {}, props = {}) {
  const onCheckResult = vi.fn()
  const save = vi.fn()
  const all = {
    task: { ...task, ...over },
    initialStates: states,
    onStateChange: save,
    onCheckResult,
    runtimeKey: `child ${(opened += 1)}`, // a fresh page each time: nothing remembered
    ...props,
  }
  const view = render(<ScratchWorkspace {...all} />)
  await waitFor(() => expect(view.container.textContent).not.toContain('Getting Scratch ready'), {
    timeout: 30000,
  })
  await settle(700)
  return {
    ...view,
    onCheckResult,
    push: (more) => view.rerender(<ScratchWorkspace {...all} {...more} />),
    passed: () => onCheckResult.mock.calls.some(([ok]) => ok),
    lastSave: () => JSON.parse(JSON.stringify(save.mock.calls.at(-1)?.[0] ?? null)),
  }
}
function makeVariable(name) {
  act(() => mainWorkspace().getButtonCallback('CREATE_VARIABLE')())
  const input = document.querySelector('#scratch-new-variable-name')
  fireEvent.change(input, { target: { value: name } })
  fireEvent.submit(input.closest('form'))
}
const run = () =>
  fireEvent.click(
    [...document.querySelectorAll('button')].find((b) =>
      /^Run$/.test(b.getAttribute('aria-label') || b.textContent)
    )
  )

describe('the variable_made check', () => {
  it('ticks as soon as score is made, whatever the case, and not for another name', async () => {
    const w = await open(starter)
    makeVariable('lives')
    await settle(900)
    expect(w.onCheckResult).not.toHaveBeenCalled() // no tick, and no "not quite" either
    makeVariable('  Score ')
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
    // The tutor's copy of the pass has the variable in it.
    const [, snapshot] = w.onCheckResult.mock.calls.at(-1)
    expect(snapshot.workspaceStates.__meta__.createdVariables).toEqual([
      { name: 'lives' },
      { name: 'Score' },
    ])
  }, 180000)

  it('still counts after a reload, and when carried into a task that asks for it', async () => {
    const first = await open(starter)
    makeVariable('score')
    await settle(100)
    act(() => first.unmount())
    const saved = first.lastSave()
    const again = await open(saved)
    expect(again.passed()).toBe(true)
    act(() => again.unmount())
    const next = await open(saved, { id: 't2', allowCreateVariable: undefined })
    expect(next.passed()).toBe(true)
  }, 180000)

  it('waits for its Run beside a run check', async () => {
    const w = await open(starter, {
      check: [{ type: 'variable_made', variableName: 'score' }, { type: 'run_attempted' }],
    })
    makeVariable('score')
    await settle(900)
    expect(w.passed()).toBe(false)
    run()
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 5000 })
  }, 180000)

  it('Reset Blocks takes the variable away again, and it can be made again', async () => {
    const w = await open(starter, {}, { onExternalStateApplied: vi.fn() })
    makeVariable('score')
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
    w.push({ externalState: starter, onExternalStateApplied: vi.fn() })
    await settle(1500)
    expect(w.lastSave().__meta__?.createdVariables ?? []).toEqual([])
    expect(w.container.textContent).not.toContain('That name is already used.')
    w.onCheckResult.mockClear()
    makeVariable('score')
    expect(document.querySelector('#scratch-new-variable-name')).toBeNull()
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
  }, 180000)

  it("a tutor's edit or a revealed stage never takes the child's variable away", async () => {
    const w = await open(starter, {}, { onExternalStateApplied: vi.fn() })
    makeVariable('score')
    await settle(100)
    const stage = flag({ type: 'data_changevariableby', fields: { VARIABLE: 'score' } })
    w.push({ externalState: stage, onExternalStateApplied: vi.fn() })
    await settle(1500)
    expect(w.lastSave().__meta__.createdVariables).toEqual([{ name: 'score' }])
  }, 180000)
})

describe('the Builder', () => {
  it('offers Variable made, with the name to fill in and no timing', () => {
    const onChange = vi.fn()
    const view = render(<ScratchCheckEditor check={{ type: 'block_used' }} onChange={onChange} />)
    fireEvent.change(view.container.querySelector('select'), { target: { value: 'variable_made' } })
    expect(onChange).toHaveBeenLastCalledWith({ type: 'variable_made', variableName: 'score' })
    view.rerender(<ScratchCheckEditor check={onChange.mock.calls[0][0]} onChange={onChange} />)
    expect(view.container.querySelectorAll('select')).toHaveLength(1)
    fireEvent.change(view.getByLabelText('Variable name'), { target: { value: 'clicks' } })
    expect(onChange).toHaveBeenLastCalledWith({ type: 'variable_made', variableName: 'clicks' })
  })
})

describe('a variable the child made, with none authored', () => {
  it('is what the blocks in the palette and their menus offer straight away', async () => {
    await open(starter)
    makeVariable('clicks')
    await settle(200)
    // Dragged out as it is, the block must change clicks, not a `score` nobody made.
    expect(paletteBlock('data_changevariableby').getFieldValue('VARIABLE')).toBe('clicks')
    makeVariable('score')
    await settle(200)
    expect(names(paletteBlock('data_setvariableto'))).toEqual(['clicks', 'score'])
  }, 180000)

  it.each([['score'], ['Score']])(
    'made as %s: used and checked after Run here, then on the next task',
    async (typed) => {
      const saves = {}
      const first = await open(starter, {
        check: { type: 'variable_equals', variableName: 'score', value: 5 },
      })
      makeVariable(typed)
      await settle(100)
      act(() => {
        const [hat] = mainWorkspace().getTopBlocks()
        const set = Blockly.serialization.blocks.append(
          { type: 'data_setvariableto', fields: { VARIABLE: typed }, inputs: num(5) },
          mainWorkspace()
        )
        hat.getNextBlock().nextConnection.connect(set.previousConnection)
      })
      await settle(100)
      run()
      await waitFor(() => expect(first.passed()).toBe(true), { timeout: 5000 })
      await settle(1200)
      act(() => first.unmount())
      saves.t1 = { state: first.lastSave() }

      const t2 = {
        ...task,
        id: 't2',
        carryBlocksFrom: 't1',
        allowCreateVariable: undefined,
        starterBlocks: null,
        check: {
          type: 'variable_compare',
          variableName: 'score',
          operator: 'greater_than',
          value: 5,
        },
      }
      const carried = selectScratchInitialProject({
        tasks: [task, t2],
        task: t2,
        taskId: 't2',
        readSavedCode: (id) => saves[id] ?? null,
      })
      const next = await open(carried, t2)
      const set = mainWorkspace()
        .getAllBlocks(false)
        .find((b) => b.type === 'data_setvariableto')
      expect(set.getFieldValue('VARIABLE')).toBe(typed)
      expect(names(set)).toEqual([typed])
      act(() => {
        const change = Blockly.serialization.blocks.append(
          { type: 'data_changevariableby', fields: { VARIABLE: typed }, inputs: num(1) },
          mainWorkspace()
        )
        set.nextConnection.connect(change.previousConnection)
      })
      expect(next.passed()).toBe(false)
      run()
      await waitFor(() => expect(next.passed()).toBe(true), { timeout: 5000 })
    },
    180000
  )
})
