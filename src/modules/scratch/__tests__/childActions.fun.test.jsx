// "Tap the Cat", "add a Dog", "give it a new costume": the task ticks when the CHILD does it, and
// only then. Real workspace, real Blockly.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as Blockly from 'blockly'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({
    defaultSprites: [
      { id: 'dog', name: 'Dog', emoji: '🐶' },
      { id: 'cat', name: 'Cat', emoji: '🐱' },
    ],
    defaultBackdrops: [{ id: 'beach', name: 'Beach', colour: '#fc0' }],
    defaultSounds: [],
  }),
}))
vi.mock('emoji-picker-react', () => ({ default: () => null, EmojiStyle: { NATIVE: 'native' } }))
import ScratchWorkspace from '../ScratchWorkspace.jsx'

const originalGetContext = HTMLCanvasElement.prototype.getContext
const originalCapture = HTMLElement.prototype.setPointerCapture
beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = () => {}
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
  HTMLElement.prototype.setPointerCapture = originalCapture
})

const makeTask = (check, over) => ({
  id: 't1',
  // The starter already has two sprites, a second costume and a backdrop: none of them count.
  sprites: [
    { id: 'a', name: 'Cat', type: 'cat', x: 0, y: 0 },
    { id: 'b', name: 'Bat', type: 'bat', x: 150, y: 100, costumes: [{ name: 'c1', emoji: '🦇' }] },
  ],
  backdrops: [{ name: 'plain', colour: '#fff' }],
  allowAddSprite: true,
  allowRemoveSprite: true,
  allowAddBackdrop: true,
  showCostumesTab: true,
  allowAddCostume: true,
  showSoundsTab: true,
  allowAddSound: true,
  check,
  ...over,
})
const settle = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))
async function open(check, { states = {}, save = vi.fn(), over, ...props } = {}) {
  const onCheckResult = vi.fn()
  const view = render(
    <ScratchWorkspace
      task={makeTask(check, over)}
      initialStates={states}
      onStateChange={save}
      onCheckResult={onCheckResult}
      runtimeKey="child"
      {...props}
    />
  )
  await waitFor(() => expect(view.container.textContent).not.toContain('Getting Scratch ready'), {
    timeout: 30000,
  })
  await settle(700)
  const passed = () => onCheckResult.mock.calls.some(([ok]) => ok)
  return { ...view, onCheckResult, passed, save }
}
const lastSave = (save) => JSON.parse(JSON.stringify(save.mock.calls.at(-1)?.[0] ?? null))
const tile = (name) => screen.getAllByText(name).at(-1).closest('[role="button"]')
// Not getByRole: on a slow machine its search of the whole Blockly page takes tens of seconds, and a
// test that times out blanks every test after it.
const press = (selector, name) =>
  fireEvent.click(
    [...document.querySelectorAll(selector)].find((el) =>
      name.test(el.getAttribute('aria-label') || el.textContent)
    )
  )
const pick = (name) => press('[role="option"]', new RegExp(name))
const addSprite = (name) => {
  press('button', /^Add sprite$/)
  pick(name)
}
// A press and release on the stage canvas (480x360) at a Scratch position.
function clickStage(container, x, y) {
  const canvas = [...container.querySelectorAll('canvas')].find((c) => c.width >= 480)
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 360 })
  const at = { clientX: 240 + x, clientY: 180 - y, pointerId: 1 }
  fireEvent.pointerDown(canvas, at)
  fireEvent.pointerUp(canvas, at)
}

describe('checks on what the child does', () => {
  it('sprite_selected: ticks on the named sprite only, never on the one already selected', async () => {
    const w = await open({ type: 'sprite_selected', spriteName: 'Bat' })
    fireEvent.click(tile('Cat'))
    await settle(700)
    expect(w.onCheckResult).not.toHaveBeenCalled() // no tick, and no "not quite" either
    fireEvent.click(tile('Bat'))
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
    // The tutor's copy of the pass already has the action that made it.
    const [, snapshot] = w.onCheckResult.mock.calls.at(-1)
    expect(snapshot.workspaceStates.__meta__?.did.actions).toHaveLength(2) // Cat, then Bat
  }, 180000)

  it('tells the calm hint the Stage is picked, not the sprite it opened on', async () => {
    const onPicked = vi.fn()
    await open(
      { type: 'sprite_selected', spriteName: 'Bat' },
      { over: { enableStageCode: true }, calm: { onPicked } }
    )
    expect(onPicked).toHaveBeenLastCalledWith('Cat')
    fireEvent.click(screen.getAllByText('Stage').at(-1))
    await waitFor(() => expect(onPicked).toHaveBeenLastCalledWith('__stage__'))
  }, 180000)

  it('sprite_clicked: a click on the stage, not on the tile, a drag or empty space', async () => {
    const w = await open({ type: 'sprite_clicked', spriteName: 'Cat' })
    fireEvent.click(tile('Cat'))
    clickStage(w.container, -200, -150)
    clickStage(w.container, 150, 100)
    await settle(700)
    expect(w.passed()).toBe(false)
    clickStage(w.container, 0, 0)
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
  }, 180000)

  it('sprite_added: a second Cat counts by its library name; taking it away undoes it', async () => {
    const check = [{ type: 'sprite_added', spriteName: 'cat' }, { type: 'sprite_clicked' }]
    const w = await open(check)
    addSprite('Cat')
    await settle(100)
    fireEvent.click(tile('Cat 2').querySelector('.te-sprite-remove-circle'))
    press('button', /^Remove$/)
    clickStage(w.container, 150, 100)
    await settle(700)
    expect(w.passed()).toBe(false)
    addSprite('Cat')
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
  }, 180000)

  it('costume, sound and backdrop: each needs its own thing added', async () => {
    const w = await open([
      { type: 'costume_added', spriteName: 'Cat', value: 'Dog' },
      { type: 'sound_added' },
      { type: 'backdrop_added', value: 'Beach' },
    ])
    press('[role="tab"]', /Costumes/)
    press('button', /Add costume/)
    pick('Dog')
    press('[role="tab"]', /Sounds/)
    press('button', /Add sound/)
    press('button', /^Add boing$/)
    await settle(700)
    expect(w.passed()).toBe(false)
    fireEvent.click(screen.getByTitle('Add backdrop'))
    pick('Beach')
    await waitFor(() => expect(w.passed()).toBe(true), { timeout: 3000 })
    // The tutor's copy of the passing work has what the child added.
    const [, snapshot] = w.onCheckResult.mock.calls.at(-1)
    expect(snapshot.workspaceStates.__meta__.addedBackdrops).toHaveLength(1)
  }, 180000)

  it('half-done work survives a reload, on its own task only', async () => {
    const check = [{ type: 'sprite_selected', spriteName: 'Bat' }, { type: 'sprite_added' }]
    const first = await open(check)
    addSprite('Dog')
    await settle(200)
    act(() => first.unmount())
    const states = lastSave(first.save)

    const again = await open(check, { states })
    expect(again.passed()).toBe(false)
    fireEvent.click(tile('Bat'))
    await waitFor(() => expect(again.passed()).toBe(true), { timeout: 3000 })
    act(() => again.unmount())

    // Carried into the next task, the Dog was already there.
    const next = await open(check, { states: lastSave(again.save), over: { id: 't2' } })
    expect(screen.getAllByText('Dog').length).toBeGreaterThan(0)
    fireEvent.click(tile('Bat'))
    await settle(700)
    expect(next.passed()).toBe(false)
  }, 180000)

  it('Run alone never fails the task, and a mixed list needs both', async () => {
    const w = await open({ type: 'sprite_selected', spriteName: 'Bat' })
    press('button', /^Run$/)
    await settle(300)
    expect(w.onCheckResult).not.toHaveBeenCalled()
    act(() => w.unmount())

    const both = await open([
      { type: 'sprite_selected', spriteName: 'Bat' },
      { type: 'run_attempted' },
    ])
    fireEvent.click(tile('Bat'))
    await settle(700)
    expect(both.passed()).toBe(false)
    press('button', /^Run$/)
    await waitFor(() => expect(both.passed()).toBe(true), { timeout: 3000 })
  }, 180000)

  it('an idle nudge never passes a task that still needs a Run', async () => {
    const nudge = { type: 'block_used', opcode: 'motion_movesteps', show: 'on_idle', hint: 'x' }
    const w = await open([{ type: 'sprite_selected' }, { type: 'run_attempted' }], {
      over: { feedbackChecks: [{ ...nudge, mode: 'non_blocking' }] },
    })
    fireEvent.click(tile('Bat'))
    const ws = Blockly.Workspace.getAll().find((each) => !each.isFlyout && each.rendered)
    act(() => {
      Blockly.serialization.blocks.append({ type: 'motion_movesteps' }, ws)
    })
    await settle(1500)
    expect(w.passed()).toBe(false)
  }, 180000)

  it("a tutor's edit records nothing of theirs and keeps the child's; the Builder saves nothing", async () => {
    const check = [{ type: 'sprite_selected', spriteName: 'Bat' }, { type: 'sprite_clicked' }]
    const child = await open(check)
    fireEvent.click(tile('Bat'))
    addSprite('Dog')
    await settle(200)
    act(() => child.unmount())
    const states = lastSave(child.save)
    expect(states.__meta__.did.actions).toHaveLength(2)

    const tutor = await open(check, { states, runtimeKey: null, onCheckResult: undefined })
    // The tutor takes the child's Dog away: it was not added after all.
    fireEvent.click(tile('Dog').querySelector('.te-sprite-remove-circle'))
    press('button', /^Remove$/)
    await settle(200)
    const did = { ...states.__meta__.did, actions: states.__meta__.did.actions.slice(0, 1) }
    expect(lastSave(tutor.save).__meta__.did).toEqual(did)
    fireEvent.click(tile('Cat'))
    clickStage(tutor.container, 0, 0)
    addSprite('Dog')
    await settle(200)
    expect(lastSave(tutor.save).__meta__.did).toEqual(did)
    act(() => tutor.unmount())

    const builder = await open(check, { runtimeKey: null })
    fireEvent.click(tile('Bat'))
    clickStage(builder.container, 0, 0)
    await waitFor(() => expect(builder.passed()).toBe(true), { timeout: 3000 })
    act(() => builder.unmount())
    expect(lastSave(builder.save).__meta__?.did).toBeUndefined()
  }, 180000)
})
