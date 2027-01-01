// "Make a variable called score": the task ticks when the CHILD makes it, and score is then theirs
// to use, on this task and the next, with no `score` authored anywhere. Real workspace and Blockly.
import { hashSubmission } from '../../../badges/signals.js'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import * as Blockly from 'blockly'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import ScratchWorkspace from '../ScratchWorkspace.jsx'
import ScratchTeacherLiveView from '../TeacherLiveView.jsx'
import definition from '../definition.js'
import { withShownValues } from '../madeVariables.js'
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
// The value in a variable's pill on the stage, or null when it isn't shown.
const pill = (name) =>
  [...document.querySelectorAll('span')].find(
    (el) => el.textContent === name && el.nextElementSibling?.tagName === 'SPAN'
  )?.nextElementSibling.textContent ?? null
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

describe('Reset Blocks with a sprite that has no starter', () => {
  it('keeps the variable its blocks, which stay, still use', async () => {
    const sprites = [...task.sprites, { id: 'dog', name: 'Dog', type: 'cat', x: 50, y: 0 }]
    const dog = flag({ type: 'data_changevariableby', fields: { VARIABLE: 'clicks' } }).cat
    const saved = { ...starter, dog, __meta__: { createdVariables: [{ name: 'clicks' }] } }
    const applied = vi.fn()
    const w = await open(saved, { sprites, check: null }, { onExternalStateApplied: applied })
    w.push({ externalState: starter, onExternalStateApplied: applied })
    await settle(1500)
    expect(w.lastSave().__meta__?.createdVariables).toEqual([{ name: 'clicks' }])
  }, 180000)
})

describe('a variable the child made, on the stage', () => {
  const change = { type: 'data_changevariableby', fields: { VARIABLE: 'score' }, inputs: num(1) }
  const made = (states) => ({ ...states, __meta__: { createdVariables: [{ name: 'score' }] } })

  it('shows as soon as it is made, counts up, starts again on Reset Stage and is carried', async () => {
    const w = await open(starter, { check: null }, { calm: {} })
    expect(pill('score')).toBe(null)
    makeVariable('score')
    expect(pill('score')).toBe('0')
    act(() => {
      const block = Blockly.serialization.blocks.append(change, mainWorkspace())
      mainWorkspace()
        .getBlocksByType('motion_movesteps')[0]
        .nextConnection.connect(block.previousConnection)
    })
    run()
    await waitFor(() => expect(pill('score')).toBe('1'))
    await settle(300)
    run()
    await waitFor(() => expect(pill('score')).toBe('2'))
    await settle(1500)
    const saved = w.lastSave()
    fireEvent.click(
      [...document.querySelectorAll('button')].find((b) => /Reset Stage/.test(b.textContent))
    )
    expect(pill('score')).toBe('0')
    act(() => w.unmount())
    await open(saved, { id: 't2', allowCreateVariable: undefined, check: null })
    expect(pill('score')).toBe('2')
  }, 180000)

  it('hide variable hides it, still hidden after a reload, and show variable brings it back', async () => {
    const hide = flag({ type: 'data_hidevariable', fields: { VARIABLE: 'score' } })
    const w = await open(made(hide), { check: null })
    expect(pill('score')).toBe('0')
    run()
    await waitFor(() => expect(pill('score')).toBe(null))
    await settle(1500)
    const saved = w.lastSave()
    act(() => w.unmount())
    const again = await open(saved, { check: null })
    expect(pill('score')).toBe(null)
    act(() => {
      mainWorkspace().getBlocksByType('data_hidevariable')[0].dispose()
      const show = Blockly.serialization.blocks.append(
        { type: 'data_showvariable', fields: { VARIABLE: 'score' } },
        mainWorkspace()
      )
      mainWorkspace().getTopBlocks()[0].nextConnection.connect(show.previousConnection)
    })
    run()
    await waitFor(() => expect(pill('score')).toBe('0'))
    act(() => again.unmount())
  }, 180000)

  it('hidden by a key script that outlasts the run, the hiding is still saved', async () => {
    const wait = (secs, next) => ({
      type: 'control_wait',
      inputs: { DURATION: { shadow: { type: 'math_number', fields: { NUM: secs } } } },
      ...(next && { next: { block: next } }),
    })
    const hide = { type: 'data_hidevariable', fields: { VARIABLE: 'score' } }
    const scripts = {
      cat: {
        blocks: {
          blocks: [
            { type: 'event_whenflagclicked', x: 40, y: 40, next: { block: wait(0.5) } },
            {
              type: 'event_whenkeypressed',
              x: 40,
              y: 200,
              fields: { KEY_OPTION: 'space' },
              next: { block: wait(2, hide) },
            },
          ],
        },
      },
    }
    const w = await open(made(scripts), { check: null })
    run()
    await settle(100)
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    await waitFor(() => expect(pill('score')).toBe(null), { timeout: 5000 })
    await settle(1500)
    expect(w.lastSave().__meta__.createdVariables).toEqual([{ name: 'score', showOnStage: false }])
  }, 180000)

  it("the tutor's view follows: hidden, shown, and gone after Reset Blocks", async () => {
    const state = (createdVariables) => ({
      ...starter,
      ...(createdVariables && { __meta__: { createdVariables, variableValues: { score: 4 } } }),
    })
    const w = await open(state(), { check: null }, { readOnly: true, watchView: true })
    const show = async (list) => {
      w.push({ externalState: state(list) })
      await settle(100)
      return pill('score')
    }
    expect(await show([{ name: 'score' }])).toBe('4')
    expect(await show([{ name: 'score', showOnStage: false }])).toBe(null)
    expect(await show([{ name: 'score' }])).toBe('4')
    expect(await show(null)).toBe(null)
  }, 180000)

  it('authored variables stay as they were: showOnStage decides, hide variable does nothing', async () => {
    const hide = flag({ type: 'data_hidevariable', fields: { VARIABLE: 'lives' } })
    const variables = [{ name: 'lives', showOnStage: true }, { name: 'secret' }]
    await open(hide, { check: null, variables })
    run()
    await settle(500)
    expect([pill('lives'), pill('secret')]).toEqual(['0', null])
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

describe('a variable value, sent to the tutor', () => {
  const set = { type: 'data_setvariableto', fields: { VARIABLE: 'score' }, inputs: num(5) }
  const over = { check: null, variables: [{ name: 'score', showOnStage: true }] }

  it('is reported when a script sets it, and again as 0 after Reset Stage', async () => {
    const report = vi.fn()
    await open(flag(set), over, { onSpriteStatesChange: report, calm: {} })
    const sent = () => report.mock.calls.at(-1)?.[5]
    run()
    await waitFor(() => expect(sent()?.list).toEqual([{ name: 'score', value: 5 }]))
    await settle(300)
    fireEvent.click(
      [...document.querySelectorAll('button')].find((b) => /Reset Stage/.test(b.textContent))
    )
    expect(sent().list).toEqual([{ name: 'score', value: 0 }])
  }, 180000)

  it("shows in the tutor's mirror: the newer of the saved and live values, this task's only", async () => {
    const saved = (value, at, taskId = 't1') => ({
      ...starter,
      __meta__: { shownVariables: { taskId, at, values: { score: value } } },
    })
    const live = (value, updatedAt, taskId = 't1') => ({
      updatedAt,
      variables: { taskId, list: [{ name: 'score', value }] },
    })
    const w = await open(saved(1, 1), over, { readOnly: true, watchView: true })
    const show = async (externalState, externalSpriteState) => {
      w.push({ externalState, externalSpriteState })
      await settle(100)
      return pill('score')
    }
    expect(await show(saved(1, 1), live(9, 5))).toBe('9')
    expect(await show(saved(2, 1), live(9, 5))).toBe('9')
    expect(await show(saved(20, 8), live(9, 5))).toBe('20')
    expect(await show(saved(20, 8), live(7, 9, 't0'))).toBe('20')
    expect(await show(saved(3, 99, 't0'), null)).toBe('0') // another task's carried work
  }, 180000)

  it('is in the saved work after a Run, for a tutor who was not watching', async () => {
    const w = await open(flag(set), over, { calm: {} })
    expect(w.lastSave()?.__meta__?.shownVariables).toBeUndefined() // untouched work, as before
    run()
    await waitFor(() => expect(w.lastSave()?.__meta__?.shownVariables).toBeDefined(), {
      timeout: 8000,
    })
    const { shownVariables } = w.lastSave().__meta__
    expect(shownVariables).toMatchObject({ taskId: 't1', values: { score: 5 } })
    const saved = w.lastSave()
    act(() => w.unmount())
    await open(saved, over, { readOnly: true, watchView: true })
    expect(pill('score')).toBe('5')
  }, 180000)

  it('is reported when pushed work brings it, with no script run', async () => {
    const report = vi.fn()
    const applied = vi.fn()
    const props = { onSpriteStatesChange: report, onExternalStateApplied: applied }
    const w = await open(starter, over, props)
    const meta = { createdVariables: [{ name: 'lives' }], variableValues: { score: 3, lives: 2 } }
    w.push({ externalState: { ...starter, __meta__: meta }, onExternalStateApplied: applied })
    await settle(300)
    expect(report.mock.calls.at(-1)?.[5].list).toEqual([
      { name: 'score', value: 3 },
      { name: 'lives', value: 2 },
    ])
  }, 180000)

  it('goes with the sprite selected now, not the one picked when the run was set up', async () => {
    const report = vi.fn()
    const sprites = [...task.sprites, { id: 'dog', name: 'Dog', type: 'cat', x: 50, y: 0 }]
    const props = { onSpriteStatesChange: report, selectedSpriteId: 'cat', calm: {} }
    const w = await open(flag(set), { ...over, sprites }, props)
    w.push({ selectedSpriteId: 'dog' })
    await settle(100)
    run()
    await waitFor(() => expect(report.mock.calls.at(-1)?.[5].list[0].value).toBe(5))
    expect(
      report.mock.calls.filter((c) => c[5].list[0].value === 5).map((c) => c[3])
    ).not.toContain('cat')
  }, 180000)

  it('is in the run report of an after-run check, for a tutor who was not watching', async () => {
    const check = { type: 'variable_equals', variableName: 'score', value: 5 }
    const w = await open(flag(set), { ...over, check }, { calm: {} })
    run()
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 8000 })
    const [, snapshot] = w.onCheckResult.mock.calls.at(-1)
    expect(snapshot.workspaceStates.__meta__?.shownVariables?.values).toEqual({ score: 5 })
  }, 180000)

  it("shows a child's personal sandbox values, though the tutor's task is the class one", async () => {
    const saved = {
      ...starter,
      __meta__: { shownVariables: { taskId: null, at: 1, values: { score: 4 } } },
    }
    const props = { task: { ...task, ...over }, scratchState: saved, inPersonalSandbox: true }
    const view = render(<ScratchTeacherLiveView {...props} />)
    await waitFor(() => expect(pill('score')).toBe('4'), { timeout: 30000 })
    const list = [{ name: 'score', value: 6 }]
    view.rerender(
      <ScratchTeacherLiveView
        {...props}
        spriteState={{ updatedAt: 2, variables: { taskId: 'scratch-sandbox', list } }}
      />
    )
    await waitFor(() => expect(pill('score')).toBe('6'))
  }, 180000)

  it('saves Infinity as the live path sends it, not as null', async () => {
    const big = { ...set, inputs: num('Infinity') }
    const w = await open(flag(big), over, { calm: {} })
    run()
    await waitFor(() => expect(w.lastSave()?.__meta__?.shownVariables).toBeDefined(), {
      timeout: 8000,
    })
    expect(w.lastSave().__meta__.shownVariables.values.score).toBe('Infinity')
  }, 180000)

  it('logs the same blocks as the same attempt, run again after Reset Stage', async () => {
    const check = { type: 'variable_equals', variableName: 'score', value: 6 }
    const w = await open(flag(set), { ...over, check }, { calm: {} })
    const logged = () =>
      w.onCheckResult.mock.calls.map(([, s]) =>
        hashSubmission(definition.wire.submission(s.workspaceStates))
      )
    run()
    await waitFor(() => expect(logged()).toHaveLength(1), { timeout: 8000 })
    await settle(300)
    fireEvent.click(
      [...document.querySelectorAll('button')].find((b) => /Reset Stage/.test(b.textContent))
    )
    run()
    await waitFor(() => expect(logged()).toHaveLength(2), { timeout: 8000 })
    expect(logged()[1]).toBe(logged()[0]) // logAttempt counts an identical one as a retry
  }, 180000)

  it("keeps the child's boxes when a tutor's edit carries no values", async () => {
    const w = await open(flag(set), over, { calm: {} })
    run()
    await waitFor(() => expect(pill('score')).toBe('5'))
    await settle(1500)
    w.push({ readOnly: true, externalState: starter })
    await settle(300)
    expect(pill('score')).toBe('5')
  }, 180000)

  it("seeds a tutor's edit with this task's saved values, never over the work's own", () => {
    const meta = { shownVariables: { taskId: 't1', at: 1, values: { score: 5 } } }
    const work = { ...starter, __meta__: meta }
    expect(withShownValues(work, 't1').__meta__.variableValues).toEqual({ score: 5 })
    expect(withShownValues(work, 't2')).toBe(work)
    const own = { ...starter, __meta__: { ...meta, variableValues: { score: 1 } } }
    expect(withShownValues(own, 't1')).toBe(own)
    expect(withShownValues(null, 't1')).toBe(null)
  })
})
