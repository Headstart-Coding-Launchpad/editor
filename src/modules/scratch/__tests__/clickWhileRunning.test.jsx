// Scripts run beside each other as in Scratch: a sprite clicked during a run starts its script,
// clicking again restarts it, and every script reads and writes the same variables and sprites.
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('emoji-picker-react', () => ({ default: () => null, EmojiStyle: { NATIVE: 'native' } }))
import ScratchWorkspace from '../ScratchWorkspace.jsx'

const signals = []
vi.mock('../scratch.js', async (importOriginal) => {
  const actual = await importOriginal()
  const createRunSignal = () => (signals.push(actual.createRunSignal()), signals.at(-1))
  return { ...actual, createRunSignal }
})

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
const broadcast = () => block('event_broadcast', undefined, { BROADCAST_INPUT: 'go' })
const onBroadcast = () =>
  block('event_whenbroadcastreceived', undefined, { BROADCAST_OPTION: 'go' })
const cloneMyself = () => block('control_create_clone_of', undefined, { CLONE_OPTION: '_myself_' })
const asClone = () => block('control_start_as_clone')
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

async function open(stacks, { check, backdrops, states } = {}) {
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
    backdrops,
  }
  const props = {
    task,
    initialStates: { a: scripts(...stacks), ...states },
    onStateChange,
    onCheckResult,
    onSpriteStatesChange: (states) => Object.assign(seen, structuredClone(states)),
  }
  const view = render(<ScratchWorkspace {...props} />)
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
    // A tutor's edit arriving, with the variable values it carries.
    tutorEdit: (variableValues) =>
      view.rerender(
        <ScratchWorkspace
          {...props}
          externalState={{ a: scripts(...stacks), __meta__: { variableValues } }}
        />
      ),
    question: () => view.container.querySelector('form label')?.textContent ?? null,
    answer: () => fireEvent.submit(view.container.querySelector('form')),
    value: (name) => {
      const label = [...view.container.querySelectorAll('span')].find((s) => s.textContent === name)
      return Number(label.nextSibling.textContent)
    },
    run: () => fireEvent.click(button('Run')),
    reset: () => fireEvent.click(view.container.querySelector('button[title^="Reset the stage"]')),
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

describe('questions', () => {
  it('are asked one at a time, in order, and none is answered for the child', async () => {
    const w = await open([
      [flag(), ask('One?'), change('score', 1)],
      [flag(), wait(0.1), ask('Two?'), change('score', 10)],
    ])
    w.run()
    await settle(300)
    expect(w.question()).toBe('One?')
    expect(w.value('score')).toBe(0)
    w.answer()
    await settle(100)
    expect(w.question()).toBe('Two?')
    expect(w.value('score')).toBe(1)
    w.answer()
    await settle(100)
    expect(w.question()).toBe(null)
    expect(w.value('score')).toBe(11)
  }, 60000)

  it('are cancelled only with the script that asked them', async () => {
    const w = await open([
      [flag(), ask('Flag?'), change('score', 1)],
      [clicked(), ask('Click?'), change('score', 10)],
    ])
    w.run()
    await settle(100)
    w.click()
    await settle(100)
    w.click()
    await settle(100)
    expect(w.question()).toBe('Flag?')
    w.answer()
    await settle(100)
    expect(w.question()).toBe('Click?')
    w.answer()
    await settle(100)
    expect(w.question()).toBe(null)
    expect(w.value('score')).toBe(11)
  }, 60000)

  it('go when the script that asked is restarted, with its bubble', async () => {
    const w = await open([[clicked(), wait(0.4), ask('Name?')]])
    w.click()
    await settle(600)
    expect(w.question()).toBe('Name?')
    w.click()
    await settle(100)
    expect(w.question()).toBe(null)
    expect(w.sprite().bubble).toBe('')
    w.stop()
  }, 60000)

  it('go on Stop and on Run', async () => {
    const w = await open([[clicked(), ask('Name?')]])
    w.click()
    await settle(100)
    w.stop()
    await settle(100)
    expect(w.question()).toBe(null)
    expect(w.sprite().bubble).toBe('')
    w.click()
    await settle(100)
    w.run()
    await settle(100)
    expect(w.question()).toBe(null)
    expect(w.sprite().bubble).toBe('')
  }, 60000)
})

describe('review fixes', () => {
  it.each([
    ['say', 'during a run', true],
    ['say', 'on its own', false],
  ])(
    'a restarted script drops its old %s bubble, %s',
    async (_, __, running) => {
      const w = await open([loop, [clicked(), wait(0.4), sayFor('Ouch', 5)]])
      if (running) w.run()
      await settle(100)
      w.click()
      await settle(600)
      expect(w.sprite().bubble).toBe('Ouch')
      w.click()
      await settle(100)
      expect(w.sprite().bubble).toBe('')
      w.stop()
    },
    60000
  )

  it('judges a key script that a click run outlasts', async () => {
    const w = await open(
      [
        [onKey('space'), wait(0.3), block('looks_say', { MESSAGE: text('hi') })],
        [clicked(), wait(0.8)],
      ],
      { check: { type: 'block_run', opcode: 'looks_say' } }
    )
    w.press(' ')
    await settle(100)
    w.click()
    await settle(1200)
    expect(w.onCheckResult.mock.calls.map(([ok]) => ok)).toEqual([true])
  }, 60000)

  it('keeps one set of variables when a tutor edit lands mid-run', async () => {
    const w = await open([loop, [clicked(), change('score', 1)]])
    w.run()
    await settle(200)
    w.tutorEdit({ score: 50, ticks: 0 })
    await settle(100)
    w.click()
    await settle(200)
    expect(w.value('score')).toBe(51)
    w.stop()
  }, 60000)

  it.each([
    [
      'a broadcast',
      [
        [flag(), broadcast()],
        [onBroadcast(), forever(wait(0.05), change('ticks', 1))],
      ],
    ],
    [
      'a clone',
      [
        [flag(), cloneMyself()],
        [asClone(), forever(wait(0.05), change('ticks', 1))],
      ],
    ],
  ])(
    'a click leaves a loop started by %s running',
    async (_, stacks) => {
      const w = await open([...stacks, [clicked(), change('score', 1)]])
      w.run()
      await settle(300)
      w.click()
      await settle(100)
      const ticks = w.value('ticks')
      await settle(300)
      expect(w.value('score')).toBe(1)
      expect(w.value('ticks')).toBeGreaterThan(ticks)
      w.stop()
      await settle(100)
      const stopped = w.value('ticks')
      await settle(300)
      expect(w.value('ticks')).toBe(stopped)
    },
    60000
  )
})

describe('restarting a script', () => {
  const tick = [onBroadcast(), forever(wait(0.3), change('ticks', 1))]
  const broadcastAndWait = () => block('event_broadcastandwait', { BROADCAST_INPUT: text('go') })
  const onceOnly = (...body) =>
    block('control_if', {
      CONDITION: {
        block: block('operator_equals', {
          OPERAND1: { block: block('data_variable', undefined, { VARIABLE: 'ticks' }) },
          OPERAND2: text('1'),
        }),
      },
      SUBSTACK: { block: chain(body) },
    })

  it('does not stack a second broadcast loop', async () => {
    const w = await open([[clicked(), broadcast()], tick])
    for (let i = 0; i < 3; i++) {
      w.click()
      await settle(50)
    }
    await settle(400)
    expect(w.value('ticks')).toBe(1)
    w.stop()
  }, 60000)

  it('stops the broadcast-and-wait receivers it was waiting for, and their question', async () => {
    const w = await open([
      [clicked(), change('ticks', 1), onceOnly(broadcastAndWait())],
      [onBroadcast(), ask('Q?'), change('score', 1)],
    ])
    w.click()
    await settle(150)
    expect(w.question()).toBe('Q?')
    w.click()
    await settle(150)
    expect(w.question()).toBe(null)
    expect(w.value('score')).toBe(0)
    w.stop()
  }, 60000)

  it('restarts a backdrop hat on the next switch', async () => {
    const onNight = block('event_whenbackdropswitchesto', undefined, { BACKDROP: 'Night' })
    const night = block('looks_switchbackdropto', undefined, { BACKDROP: 'Night' })
    const w = await open(
      [
        [clicked(), night],
        [onNight, wait(0.4), change('score', 1)],
      ],
      {
        backdrops: [
          { id: 'd', name: 'Day' },
          { id: 'n', name: 'Night' },
        ],
      }
    )
    w.click()
    await settle(100)
    w.click()
    await settle(700)
    expect(w.value('score')).toBe(1)
    w.stop()
  }, 60000)
})

describe('runs, stops and resets', () => {
  const say = block('looks_say', { MESSAGE: text('hi') })
  const said = { type: 'block_run', opcode: 'looks_say' }
  const results = (w) => w.onCheckResult.mock.calls.map(([ok]) => ok)

  it('judges a click run once, after the key script it joined', async () => {
    const w = await open(
      [
        [onKey('space'), wait(0.6), say],
        [clicked(), wait(0.1)],
      ],
      { check: said }
    )
    w.press(' ')
    await settle(100)
    w.click()
    await settle(250)
    expect(results(w)).toEqual([])
    await settle(600)
    expect(results(w)).toEqual([true])
  }, 60000)

  it('does not let a loop left from the last run pass the next one', async () => {
    const w = await open(
      [
        [flag(), broadcast()],
        [onBroadcast(), wait(0.2), forever(wait(0.05), say)],
        [clicked(), wait(0.4)],
      ],
      { check: said }
    )
    w.run()
    await settle(500)
    w.onCheckResult.mockClear()
    w.click()
    await settle(800)
    expect(results(w)).toEqual([false])
    w.stop()
  }, 60000)

  it('starts a new run with no old answer', async () => {
    const answer = block('sensing_answer')
    const joined = {
      block: block('operator_join', { STRING1: { block: answer }, STRING2: text('7') }),
    }
    const w = await open([
      [flag(), ask('A?'), broadcast()],
      [onBroadcast(), forever(wait(0.05), change('ticks', 1))],
      [clicked(), block('data_setvariableto', { VALUE: joined }, { VARIABLE: 'score' })],
    ])
    w.run()
    await settle(100)
    fireEvent.change(w.container.querySelector('form input'), { target: { value: '3' } })
    w.answer()
    await settle(100)
    w.click()
    await settle(100)
    expect(w.value('score')).toBe(7)
    w.stop()
  }, 60000)

  it('Stop ends a broadcast loop started by a key script', async () => {
    const w = await open([
      [onKey('space'), broadcast()],
      [onBroadcast(), forever(wait(0.05), change('ticks', 1))],
    ])
    w.press(' ')
    await settle(300)
    w.stop()
    const ticks = w.value('ticks')
    await settle(300)
    expect(w.value('ticks')).toBe(ticks)
  }, 60000)

  it('Reset Stage empties the same variables object', async () => {
    signals.length = 0
    const w = await open([[flag(), change('score', 1)]])
    w.run()
    await settle(150)
    w.reset()
    w.run()
    await settle(150)
    expect(signals.at(-1).variables).toBe(signals[0].variables)
    expect(w.value('score')).toBe(1)
  }, 60000)
})

// A child's added sprite arrives after the key listener is set up.
it("a key press runs an added sprite's script", { timeout: 40000 }, async () => {
  const added = { id: 'b', name: 'Dog', type: 'cat', x: 0, y: 0, studentAdded: true }
  const s = await open([], {
    states: {
      b: scripts([onKey('space'), change('score', 5)]),
      __meta__: { addedSprites: [added] },
    },
  })
  s.press(' ')
  await waitFor(() => expect(s.value('score')).toBe(5))
})

describe('letter and number keys', () => {
  it('plays the keyboard band: D, S, P, 1 and key 3 pressed each do their own thing', async () => {
    const band = [
      [onKey('d'), change('score', 1)],
      [onKey('s'), change('score', 10)],
      [onKey('p'), change('score', 100)],
      [onKey('1'), change('score', 1000)],
      [
        flag(),
        block('control_forever', {
          SUBSTACK: {
            block: block('control_if', {
              CONDITION: { block: block('sensing_keypressed', undefined, { KEY_OPTION: '3' }) },
              SUBSTACK: { block: change('ticks', 1) },
            }),
          },
        }),
      ],
    ]
    const w = await open(band)
    // Caps Lock or Shift still plays the note.
    for (const key of ['D', 's', 'p', '1']) {
      w.press(key)
      await settle(100)
    }
    expect(w.value('score')).toBe(1111)
    w.run()
    await settle(100)
    expect(w.value('ticks')).toBe(0)
    fireEvent.keyDown(window, { key: '3' })
    await settle(200)
    fireEvent.keyUp(window, { key: '3' })
    expect(w.value('ticks')).toBeGreaterThan(0)
    w.stop()
  }, 60000)

  it('leaves browser shortcuts and typing alone', async () => {
    const w = await open([[onKey('s'), change('score', 1)]])
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    const field = document.body.appendChild(document.createElement('input'))
    fireEvent.keyDown(field, { key: 's' })
    field.remove()
    await settle(200)
    expect(w.value('score')).toBe(0)
  }, 60000)
})
