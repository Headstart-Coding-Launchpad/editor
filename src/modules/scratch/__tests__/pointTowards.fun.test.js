import { describe, it, expect, beforeAll, afterEach } from 'vitest'
import {
  createRunSignal,
  DEFAULT_TOOLBOX,
  loadBlocklyModules,
  runAllSprites,
  setSpriteContext,
} from '../scratch'
import { directionTowards, spriteRotation } from '../motionTargets'

// Fun moment (Ryan OK 3 Dec 2026, "point towards"): a child drops "point towards
// (mouse-pointer)" under the green flag and the cat turns to face the mouse; switch the menu to
// the dog and it turns to face the dog. With "left-right" it flips to face left instead of
// spinning upside down, as in Scratch (90 = right, 0 = up).

function block(type, fields = {}, next = null) {
  return {
    type,
    getFieldValue: (name) => fields[name] ?? null,
    getInputTargetBlock: () => null,
    getNextBlock: () => next,
  }
}

function sprite(id, x, y, body = null) {
  const hat = block('event_whenflagclicked', {}, body)
  return {
    id,
    workspace: {
      getBlocksByType: (type) => (type === 'event_whenflagclicked' && body ? [hat] : []),
    },
    state: { x, y, direction: 90, size: 100, visible: true, rotationStyle: 'all around' },
    onUpdate: () => {},
    costumes: [],
  }
}

async function pointCatTowards(towards, { mouse = [0, 0], dog = [100, 0], style } = {}) {
  const cat = sprite('cat', 0, 0, block('motion_pointtowards', { TOWARDS: towards }))
  if (style) cat.state.rotationStyle = style
  const signal = { ...createRunSignal(), mouseX: mouse[0], mouseY: mouse[1] }
  await runAllSprites([cat, sprite('dog', dog[0], dog[1])], signal)
  return cat.state
}

describe('Point towards: the fun moment', () => {
  it('the cat turns to face the mouse pointer wherever it is', async () => {
    expect((await pointCatTowards('_mouse_', { mouse: [0, 100] })).direction).toBe(0)
    expect((await pointCatTowards('_mouse_', { mouse: [100, 0] })).direction).toBe(90)
    expect((await pointCatTowards('_mouse_', { mouse: [0, -100] })).direction).toBe(180)
    expect((await pointCatTowards('_mouse_', { mouse: [50, 50] })).direction).toBeCloseTo(45, 6)
  })

  it('switch the menu to the dog and the cat turns to face the dog', async () => {
    // Scratch's range: left is -90, down-left -135.
    expect((await pointCatTowards('dog', { dog: [-100, 0] })).direction).toBe(-90)
    expect((await pointCatTowards('dog', { dog: [-50, -50] })).direction).toBeCloseTo(-135, 6)
  })

  it('with left-right the cat flips to face a dog on its left, never upside down', async () => {
    const cat = await pointCatTowards('dog', { dog: [-80, 60], style: 'left-right' })
    expect(spriteRotation(cat.direction, cat.rotationStyle)).toEqual({ rot: 0, flipH: true })
    const right = await pointCatTowards('dog', { dog: [80, -60], style: 'left-right' })
    expect(spriteRotation(right.direction, right.rotationStyle)).toEqual({ rot: 0, flipH: false })
  })
})

describe('motion_pointtowards details', () => {
  it('leaves the direction alone when the chosen sprite is not on the stage', async () => {
    expect((await pointCatTowards('ghost')).direction).toBe(90)
  })

  it("random direction picks a whole-number direction in Scratch's -179 to 180", async () => {
    for (let i = 0; i < 20; i++) {
      const { direction } = await pointCatTowards('_random_')
      expect(Number.isInteger(direction)).toBe(true)
      expect(direction).toBeGreaterThanOrEqual(-179)
      expect(direction).toBeLessThanOrEqual(180)
    }
  })

  it('pointing at its own spot faces right, as Scratch does', () => {
    expect(directionTowards({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(90)
  })

  it('sits in the default Motion palette straight after point in direction', () => {
    const motion = DEFAULT_TOOLBOX.contents.find((c) => c.name === 'Motion').contents
    const types = motion.map((b) => b.type)
    expect(types.indexOf('motion_pointtowards')).toBe(types.indexOf('motion_pointindirection') + 1)
  })
})

describe('spriteRotation matches Scratch rotation styles', () => {
  it.each([
    [270, true],
    [-90, true],
    [300, true],
    [181, true],
    [90, false],
    [0, false],
    [180, false],
    [135, false],
    [360, false],
  ])('left-right at direction %s faces left: %s', (direction, left) => {
    expect(spriteRotation(direction, 'left-right')).toEqual({ rot: 0, flipH: left })
  })

  it("all around turns the costume; don't rotate keeps it upright", () => {
    expect(spriteRotation(180, 'all around').rot).toBeCloseTo(Math.PI / 2, 6)
    expect(spriteRotation(180, "don't rotate")).toEqual({ rot: 0, flipH: false })
    expect(spriteRotation(undefined, undefined)).toEqual({ rot: 0, flipH: false })
  })
})

describe('the point towards block', () => {
  let Blockly
  let workspace
  beforeAll(async () => {
    ;({ Blockly } = await loadBlocklyModules())
  })
  afterEach(() => {
    workspace?.dispose()
    setSpriteContext([])
  })

  it('offers mouse-pointer, random direction and the sprites, mouse-pointer first', () => {
    setSpriteContext([{ id: 'dog', name: 'Dog' }])
    workspace = new Blockly.Workspace()
    const field = workspace.newBlock('motion_pointtowards').getField('TOWARDS')
    expect(field.getOptions(false).map(([, value]) => value)).toEqual([
      '_mouse_',
      '_random_',
      'dog',
    ])
    expect(field.getText()).toBe('mouse-pointer')
  })
})
