import { describe, expect, it } from 'vitest'
import { scratchHintNudge } from '../hintNudge.js'

const CLICK = 'event_whenthisspriteclicked'
const FLAG = 'event_whenflagclicked'
const script = (...types) => ({
  type: types[0],
  ...(types.length > 1 && { next: { block: script(...types.slice(1)) } }),
})
const starter = (scripts) =>
  Object.fromEntries(
    Object.entries(scripts).map(([id, list]) => [id, { blocks: { blocks: list } }])
  )
const placed = (type, spriteName, rest) => ({
  type,
  spriteName,
  evaluation: 'after_block_placed',
  ...rest,
})
const run = (type, spriteName) => ({ type, spriteName, evaluation: 'after_run' })

describe('a sprite_selected check', () => {
  const task = {
    sprites: [
      { id: 'd', name: 'Dog' },
      { id: 'c', name: 'Cat' },
    ],
    check: [placed('block_used', 'Cat'), { type: 'sprite_selected', spriteName: 'Cat' }],
  }
  it('says to tap the sprite before the blocks while another is selected', () => {
    const first = 'Tap Cat under the stage. Then place your blocks.'
    expect(scratchHintNudge(task)).toBe(first)
    expect(scratchHintNudge(task, 'Dog')).toBe(first)
  })

  it('moves on to the blocks once the child has picked it', () => {
    expect(scratchHintNudge(task, 'Cat')).toBe('Place your blocks.')
  })

  it('still asks for the tap when the task opens on that sprite', () => {
    const opensOnCat = { ...task, sprites: [...task.sprites].reverse() }
    const text = 'Place your blocks. Then tap Cat under the stage.'
    expect(scratchHintNudge(opensOnCat)).toBe(text)
  })

  it('has a plain line when the tap was all there was', () => {
    const only = { ...task, check: [{ type: 'sprite_selected', spriteName: 'Cat' }] }
    expect(scratchHintNudge(only, 'Cat')).toBe('Have a go, then tap Run to see what happens.')
  })
})

// The check shapes of Clicker (1v39owlz16) and Chatty Animals (shivak7map).
describe('a sprite whose script starts with a click', () => {
  const clicker = (crown, check) => ({
    sprites: [
      { id: 'star', name: 'Star' },
      { id: 'crown', name: 'Crown' },
    ],
    starterBlocks: starter({
      star: [script(CLICK, 'data_changevariableby'), script(FLAG, 'data_setvariableto')],
      crown: [crown, script(FLAG, 'motion_gotoxy')],
    }),
    check,
  })
  const hasIf = placed('blocks_in_order', 'Crown', { sequence: [CLICK, 'control_if'] })
  const moved = run('sprite_property', 'Crown')
  const CROWN = 'Have a go, then click Crown on the stage to see what happens.'

  it.each([
    [
      'task 9: a clicked sequence and a property after it',
      clicker(script(CLICK), [
        placed('blocks_in_order', 'Crown', { sequence: [CLICK, { opcode: 'motion_gotoxy' }] }),
        moved,
      ]),
    ],
    [
      'task 10: a block check beside a clicked starter',
      clicker(script(CLICK, 'motion_gotoxy'), [placed('block_used', 'Crown'), moved]),
    ],
    [
      'task 13: blocks only',
      clicker(script(CLICK, 'motion_gotoxy'), [hasIf, placed('block_used', 'Crown')]),
    ],
    [
      'task 14: block_run',
      clicker(script(CLICK, 'control_if'), [hasIf, run('block_run', 'Crown')]),
    ],
  ])('%s', (_, task) => {
    expect(scratchHintNudge(task)).toBe(CROWN)
  })

  it('keeps Run for a green flag script on a sprite that also has a click one', () => {
    const task = clicker(script(CLICK), [
      placed('blocks_in_order', 'Star', { sequence: [FLAG, 'data_setvariableto'] }),
      run('block_run', 'Star'),
    ])
    expect(scratchHintNudge(task)).toBe('Have a go, then tap Run to see what happens.')
  })

  it.each([
    ['task 22', 'Cat'],
    ['task 26', 'Lion'],
  ])('%s: names the checked animal, not another with a click script', (_, name) => {
    const task = {
      sprites: ['Dog', 'Cat', 'Lion'].map((n) => ({ id: n, name: n })),
      starterBlocks: starter({ Dog: [script(CLICK, 'looks_sayforsecs', 'sound_play')] }),
      check: [
        placed('blocks_in_order', name, { sequence: [CLICK, { opcode: 'looks_sayforsecs' }] }),
        placed('blocks_in_order', name, { sequence: ['looks_sayforsecs', 'sound_play'] }),
        { type: 'sprite_clicked', spriteName: name },
        run('block_run', name),
      ],
    }
    expect(scratchHintNudge(task)).toBe(`Place your blocks. Then click ${name} on the stage.`)
  })
})
