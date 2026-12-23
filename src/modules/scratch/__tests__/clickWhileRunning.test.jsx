// Scripts run beside each other as in Scratch: a sprite clicked during a run starts its script,
// clicking again restarts it, and every script reads and writes the same variables and sprites.
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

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

// ── Blocks ──
const num = (NUM) => ({ shadow: { type: 'math_number', fields: { NUM: String(NUM) } } })
const text = (TEXT) => ({ shadow: { type: 'text', fields: { TEXT } } })
const block = (type, inputs, fields) => ({ type, inputs, fields })
const flag = () => block('event_whenflagclicked')
const clicked = () => block('event_whenthisspriteclicked')
const onKey = (key) => block('event_whenkeypressed', undefined, { KEY_OPTION: key })
const wait = (secs) => block('control_wait', { DURATION: num(secs) })
const change = (name, by) => block('data_changevariableby', { VALUE: num(by) }, { VARIABLE: name })
const dx = (by) => block('motion_changexby', { DX: num(by) })
const dy = (by) => block('motion_changeyby', { DY: num(by) })
const stopAllBlock = () => block('control_stop')
const sayFor = (words, secs) => block('looks_sayforsecs', { MESSAGE: text(words), SECS: num(secs) })
const ask = (q) => block('sensing_askandwait', { QUESTION: text(q) })
const chain = ([first, ...rest]) =>
  rest.length ? { ...first, next: { block: chain(rest) } } : { ...first }
const forever = (...body) => block('control_forever', { SUBSTACK: { block: chain(body) } })
const scripts = (...stacks) => ({
  blocks: {
    languageVersion: 0,
    blocks: stacks.map((s, i) => ({ ...chain(s), x: 20, y: 20 + i * 200 })),
  },
})

const settle = (ms) => act(() => new Promise((r) => setTimeout(r, ms)))

async function open(stacks, { check } = {}) {
  const onCheckResult = vi.fn()
  const onStateChange = vi.fn()
  const seen = { a: { x: 0, y: 0 } }
  const task = {
    id: 't1',
    sprites: [{ id: 'a', name: 'Cat', type: 'cat', x: 0, y: 0 }],
    variables: [
      { name: 'score', showOnStage: true },
      { name: 'ticks', showOnStage: true },
    ],
    check,
  }
  const view = render(
    <ScratchWorkspace
      task={task}
      initialStates={{ a: scripts(...stacks) }}
      onStateChange={onStateChange}
      onCheckResult={onCheckResult}
      onSpriteStatesChange={(states) => Object.assign(seen, structuredClone(states))}
    />
  )
  await waitFor(() => expect(view.container.textContent).not.toContain('Getting Scratch ready'), {
    timeout: 30000,
  })
  await settle(700)
  const canvas = view.container.querySelector('canvas')
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 360 })
  const button = (label) => view.container.querySelector(`button[aria-label="${label}"]`)
  return {
    ...view,
    onCheckResult,
    onStateChange,
    sprite: () => seen.a,
    value: (name) => {
      const label = [...view.container.querySelectorAll('span')].find((s) => s.textContent === name)
      return Number(label.nextSibling.textContent)
    },
    run: () => fireEvent.click(button('Run')),
    stop: () => fireEvent.click(button('Stop')),
    click: () => {
      const { x, y } = seen.a
      const at = { clientX: 240 + x, clientY: 180 - y, pointerId: 1 }
      fireEvent.pointerDown(canvas, at)
      fireEvent.pointerUp(canvas, at)
    },
    press: (key) => {
      fireEvent.keyDown(window, { key })
      fireEvent.keyUp(window, { key })
    },
  }
}

const loop = [flag(), forever(wait(0.05), change('ticks', 1))]

describe('clicking a sprite while scripts run', () => {
  it('starts its click script beside a forever loop', async () => {
    const w = await open([loop, [clicked(), change('score', 1)]])
    w.run()
    await settle(200)
    w.click()
    await settle(100)
    w.click()
    await settle(200)
    expect(w.value('score')).toBe(2)
    const ticks = w.value('ticks')
    await settle(300)
    expect(w.value('ticks')).toBeGreaterThan(ticks)
    w.stop()
  }, 60000)

  it.each([
    ['during a run', true],
    ['on its own', false],
  ])(
    'restarts a waiting click script when clicked again, %s',
    async (_, running) => {
      const w = await open([loop, [clicked(), change('score', 1), wait(0.5), change('score', 100)]])
      if (running) w.run()
      await settle(100)
      w.click()
      await settle(150)
      w.click()
      await settle(1000)
      expect(w.value('score')).toBe(102)
      w.stop()
    },
    60000
  )

  it('keeps a move made by the click while the loop moves the same sprite', async () => {
    const w = await open([
      [flag(), forever(wait(0.05), dy(1))],
      [clicked(), dx(30)],
    ])
    w.run()
    await settle(200)
    w.click()
    await settle(300)
    expect(w.sprite().x).toBe(30)
    expect(w.sprite().y).toBeGreaterThan(2)
    w.stop()
  }, 60000)

  it('keeps a variable changed by a key script while the loop runs', async () => {
    const w = await open([loop, [onKey('space'), change('score', 1)]])
    w.run()
    await settle(150)
    for (let i = 0; i < 3; i++) {
      w.press(' ')
      await settle(100)
    }
    await settle(200)
    expect(w.value('score')).toBe(3)
    w.stop()
  }, 60000)

  it('does not wipe the restarted script’s speech bubble', async () => {
    const w = await open([loop, [clicked(), sayFor('Ouch', 0.4)]])
    w.run()
    await settle(100)
    w.click()
    await settle(200)
    w.click()
    await settle(200)
    expect(w.sprite().bubble).toBe('Ouch')
    await settle(500)
    expect(w.sprite().bubble).toBe('')
    w.stop()
  }, 60000)
})

describe('Stop, Run and "stop all"', () => {
  it('Stop stops the loop and a clicked script', async () => {
    const w = await open([loop, [clicked(), wait(0.4), change('score', 1)]])
    w.run()
    await settle(100)
    w.click()
    await settle(100)
    w.stop()
    const ticks = w.value('ticks')
    await settle(600)
    expect(w.value('score')).toBe(0)
    expect(w.value('ticks')).toBe(ticks)
  }, 60000)

  it('Run ends a clicked script from before it', async () => {
    const w = await open([loop, [clicked(), wait(0.4), change('score', 1)]])
    w.click()
    await settle(100)
    w.run()
    await settle(700)
    expect(w.value('score')).toBe(0)
    w.stop()
  }, 60000)

  it('"stop all" in a clicked script stops the loop too', async () => {
    const w = await open([loop, [clicked(), stopAllBlock()]])
    w.run()
    await settle(200)
    w.click()
    await settle(100)
    const ticks = w.value('ticks')
    await settle(300)
    expect(w.value('ticks')).toBe(ticks)
  }, 60000)
})

describe('checks and saving', () => {
  const said = { type: 'block_run', opcode: 'looks_say' }
  const say = block('looks_say', { MESSAGE: text('hi') })

  it('judges a run once, when it ends: a click during it neither judges nor re-snapshots', async () => {
    const moved = { type: 'sprite_property_delta', property: 'x', operator: 'equals', value: 10 }
    const w = await open(
      [
        [flag(), wait(0.6)],
        [clicked(), dx(10)],
      ],
      { check: moved }
    )
    w.run()
    await settle(100)
    w.click()
    await settle(150)
    expect(w.onCheckResult).not.toHaveBeenCalled()
    await settle(700)
    expect(w.onCheckResult.mock.calls.map(([ok]) => ok)).toEqual([true])
  }, 60000)

  it('counts blocks a clicked script ran, and waits for it before judging', async () => {
    const w = await open(
      [
        [flag(), wait(0.2)],
        [clicked(), wait(0.4), say],
      ],
      { check: said }
    )
    w.run()
    await settle(100)
    w.click()
    await settle(250)
    expect(w.onCheckResult).not.toHaveBeenCalled()
    await settle(500)
    expect(w.onCheckResult.mock.calls.map(([ok]) => ok)).toEqual([true])
  }, 60000)

  it('judges a click run once however often it is restarted', async () => {
    const w = await open([[clicked(), wait(0.3), say]], { check: said })
    w.click()
    await settle(100)
    w.click()
    await settle(100)
    w.click()
    await settle(800)
    expect(w.onCheckResult.mock.calls.map(([ok]) => ok)).toEqual([true])
  }, 60000)

  it('still ends the run after a script waiting on a question is restarted', async () => {
    const w = await open([[clicked(), ask('Name?'), say]], { check: said })
    w.click()
    await settle(100)
    w.click()
    await settle(100)
    fireEvent.submit(w.container.querySelector('form'))
    await settle(400)
    expect(w.onCheckResult.mock.calls.map(([ok]) => ok)).toEqual([true])
  }, 60000)

  it('saves nothing for clicks during a run', async () => {
    const w = await open([loop, [clicked(), dx(5)]])
    w.run()
    await settle(1500)
    w.onStateChange.mockClear()
    w.click()
    await settle(100)
    w.click()
    await settle(1500)
    expect(w.onStateChange).not.toHaveBeenCalled()
    w.stop()
  }, 60000)
})
