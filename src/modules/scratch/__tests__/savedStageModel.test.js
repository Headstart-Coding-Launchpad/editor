// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { applySavedSprites, collectSavedStage, readSavedStage } from '../savedStage.js'

const start = {
  x: 10,
  y: 20,
  size: 100,
  direction: 90,
  visible: true,
  bubble: '',
  bubbleType: 'say',
  rotationStyle: 'all around',
  costume: 'c1',
}

describe('collectSavedStage', () => {
  const base = {
    taskId: 't1',
    authoredSpriteIds: ['a'],
    defaults: { a: start },
    spriteStates: { a: start },
    backdropName: 'plain',
    startingBackdropName: 'plain',
  }

  it('saves nothing for a stage as the task starts it (a speech bubble is not kept)', () => {
    expect(collectSavedStage(base)).toBeNull()
    expect(collectSavedStage({ ...base, spriteStates: { a: { ...start, bubble: 'Hi' } } })).toBe(
      null
    )
  })

  it('keeps a moved sprite whole, its costume and the backdrop', () => {
    const moved = { ...start, x: -50, costume: 'c2', bubble: 'Hi' }
    expect(
      collectSavedStage({ ...base, spriteStates: { a: moved }, backdropName: 'beach' })
    ).toEqual({
      taskId: 't1',
      sprites: {
        a: {
          x: -50,
          y: 20,
          direction: 90,
          size: 100,
          visible: true,
          costume: 'c2',
          rotationStyle: 'all around',
        },
      },
      backdropName: 'beach',
    })
  })

  it('lists starter sprites that are gone', () => {
    expect(collectSavedStage({ ...base, authoredSpriteIds: ['a', 'b'] })).toEqual({
      taskId: 't1',
      removedSprites: ['b'],
    })
  })
})

describe('readSavedStage', () => {
  it('reads nothing from an old save, another task, or junk', () => {
    expect(readSavedStage(null, 't1')).toBeNull()
    expect(readSavedStage({ addedSprites: [] }, 't1')).toBeNull()
    expect(readSavedStage({ stage: { taskId: 'other', sprites: { a: { x: 1 } } } }, 't1')).toBe(
      null
    )
    expect(readSavedStage({ stage: 'x' }, 't1')).toBeNull()
  })

  it('keeps only well-formed fields', () => {
    const stage = {
      taskId: 't1',
      sprites: { a: { x: 5, y: 'no', visible: false, bubble: 'Hi' }, b: { y: NaN } },
      backdropName: 7,
      removedSprites: ['c', 3],
    }
    expect(readSavedStage({ stage }, 't1')).toEqual({
      sprites: { a: { x: 5, visible: false } },
      backdropName: null,
      removedSprites: ['c'],
    })
  })

  it('round-trips what collectSavedStage wrote', () => {
    const stage = collectSavedStage({
      taskId: 't1',
      authoredSpriteIds: ['a'],
      defaults: { a: start },
      spriteStates: { a: { ...start, y: -9 } },
    })
    const read = readSavedStage({ stage }, 't1')
    expect(applySavedSprites({ a: start }, read.sprites).a).toEqual({ ...start, y: -9 })
  })
})

describe('applySavedSprites', () => {
  it('lays saved fields over sprites that exist, ignoring unknown ones', () => {
    expect(applySavedSprites({ a: start }, { a: { x: 1 }, zz: { x: 2 } })).toEqual({
      a: { ...start, x: 1 },
    })
  })
})
