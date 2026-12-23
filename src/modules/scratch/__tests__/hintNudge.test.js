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

  it('keeps the authored order when the blocks go on another sprite', () => {
    const other = {
      ...task,
      check: [placed('block_used', 'Dog'), { type: 'sprite_selected', spriteName: 'Cat' }],
    }
    expect(scratchHintNudge(other)).toBe('Place your blocks. Then tap Cat under the stage.')
  })

  it('puts the tap first when a block check names no sprite', () => {
    const any = { ...task, check: [placed('block_used'), task.check[1]] }
    expect(scratchHintNudge(any)).toBe('Tap Cat under the stage. Then place your blocks.')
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
  const done = (scripts) => ({ role: 'complete', blocks: starter({ crown: scripts }) })
  const cost = placed('block_used', 'Crown', { opcode: 'data_changevariableby' })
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
      'task 10: a block that is under the click only when finished',
      {
        ...clicker(script(CLICK, 'motion_gotoxy'), [cost, moved]),
        codeStages: [done([script(CLICK, 'data_changevariableby'), script(FLAG, 'motion_gotoxy')])],
      },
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

  const RUN = 'Have a go, then tap Run to see what happens.'
  const star = (check) => clicker(script(CLICK), check)

  it.each([
    ['a block under the flag', [placed('block_used', 'Star', { opcode: 'data_setvariableto' })]],
    ['the green flag block', [placed('block_count', 'Star', { opcode: FLAG })]],
    ['a run check that names no block', [run('sprite_property', 'Star')]],
  ])('keeps Run on a sprite with both scripts for %s', (_, check) => {
    expect(scratchHintNudge(star(check))).toBe(RUN)
  })

  describe('a named sprite with no click script of its own', () => {
    const task = (ball, check) => ({
      sprites: [
        { id: 'b', name: 'Button' },
        { id: 'o', name: 'Ball' },
      ],
      starterBlocks: starter({ b: [script(CLICK, 'event_broadcast')], o: ball }),
      check,
    })
    const ball = [script('event_whenbroadcastreceived', 'motion_movesteps')]

    it('is started by the click that starts the whole program', () => {
      expect(scratchHintNudge(task(ball, [run('sprite_property', 'Ball')]))).toBe(
        'Have a go, then click Button on the stage to see what happens.'
      )
    })

    it('keeps Run when the program has a green flag, or a check asks for one', () => {
      expect(scratchHintNudge(task([script(FLAG)], [run('sprite_property', 'Ball')]))).toBe(RUN)
      const asks = [placed('blocks_in_order', 'Ball', { sequence: [FLAG, 'motion_movesteps'] })]
      expect(scratchHintNudge(task(ball, asks))).toBe(RUN)
    })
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

// shivak7map task 15: the blocks are there already; the child adds a sound and picks it.
describe('a new sound for a block that is already there', () => {
  const noise = (sound) => ({
    sprite1: {
      blocks: {
        blocks: [
          {
            type: CLICK,
            next: {
              block: {
                type: 'looks_sayforsecs',
                next: { block: { type: 'sound_play', fields: { SOUND_MENU: sound } } },
              },
            },
          },
        ],
      },
    },
  })
  const notPop = { SOUND_MENU: { operator: 'not_equals', value: 'pop' } }
  const task = {
    id: 15,
    sprites: [{ id: 'sprite1', name: 'Rabbit' }],
    codeStages: [
      { role: 'starter', blocks: noise('pop') },
      { role: 'complete', blocks: noise('boing') },
    ],
    check: [
      { type: 'sound_added', spriteName: 'Rabbit' },
      placed('blocks_in_order', 'Rabbit', {
        sequence: ['looks_sayforsecs', { opcode: 'sound_play', fieldValues: notPop }],
      }),
      { ...run('block_run', 'Rabbit'), opcode: 'sound_play', fieldValues: notPop },
    ],
  }
  const added = {
    taskId: 15,
    actions: [{ type: 'sound_added', spriteName: 'Rabbit', value: 'boing' }],
  }
  const after = (sound) => ({ ...noise(sound), __meta__: { did: added } })
  const click = 'click Rabbit on the stage.'
  const pick = `pick your new sound on the sound block. Then ${click}`

  it.each([
    ['as it opens', undefined, `Open the Sounds tab and add a sound to Rabbit. Then ${pick}`],
    ['once the sound is added', after('pop'), `P${pick.slice(1)}`],
    ['once it is on the block', after('boing'), 'Click Rabbit on the stage.'],
  ])('names the real next step %s', (_, work, text) => {
    expect(scratchHintNudge(task, 'Rabbit', work)).toBe(text)
  })
})

describe('when the pick wording is not safe', () => {
  const chain = (...list) => ({
    ...list[0],
    ...(list.length > 1 && { next: { block: chain(...list.slice(1)) } }),
  })
  const work = (...list) => ({ r: { blocks: { blocks: [chain({ type: CLICK }, ...list)] } } })
  const sound = (name, type = 'sound_play') => ({ type, fields: { SOUND_MENU: name } })
  const say = { type: 'looks_say' }
  const notPop = { SOUND_MENU: { operator: 'not_equals', value: 'pop' } }
  const wants = (opcode = 'sound_play') =>
    placed('block_used', 'Rabbit', { opcode, fieldValues: notPop })
  const clicked = { type: 'sprite_clicked', spriteName: 'Rabbit' }
  const added = { type: 'sound_added', spriteName: 'Rabbit' }
  const task = (blocks, check) => ({
    sprites: [{ id: 'r', name: 'Rabbit' }],
    starterBlocks: blocks,
    check,
  })
  const hint = (blocks, check) => scratchHintNudge(task(blocks, check))
  const PLACE = 'Place your blocks. Then click Rabbit on the stage.'
  const PICK = 'Pick your sound on the sound block. Then click Rabbit on the stage.'

  it('keeps "place your blocks" while the sound block is missing', () => {
    expect(hint(work(say), [wants(), clicked])).toBe(PLACE)
  })

  it('keeps it while another field is wrong too', () => {
    const text = placed('block_used', 'Rabbit', {
      opcode: 'looks_say',
      fieldValues: { MESSAGE: 'Hi' },
    })
    expect(hint(work(say, sound('pop')), [wants(), text, clicked])).toBe(PLACE)
  })

  it('says "new" sound only when one is to be added', () => {
    expect(hint(work(sound('pop')), [wants(), clicked])).toBe(PICK)
  })

  it('puts the pick before the click, whatever the check order', () => {
    expect(hint(work(sound('pop')), [clicked, added, wants()])).toBe(
      'Open the Sounds tab and add a sound to Rabbit. Then pick your new sound on the sound block. Then click Rabbit on the stage.'
    )
  })

  it.each([
    ['blocks_in_order', { type: 'blocks_in_order', sequence: [CLICK, 'looks_say'] }],
    ['block_used', { type: 'block_used', opcode: 'looks_say', evaluation: 'after_run' }],
    ['block_run', { type: 'block_run', opcode: 'looks_say' }],
  ])('keeps "place your blocks" while a run-judged %s check is unmet', (_, check) => {
    const checks = [wants(), { ...check, spriteName: 'Rabbit' }, clicked]
    expect(hint(work(sound('boing')), checks)).toBe(PLACE)
  })

  it('matches "play sound until done" too', () => {
    const type = 'sound_playuntildone'
    expect(hint(work(sound('pop', type)), [wants(type), clicked])).toBe(PICK)
  })
})
