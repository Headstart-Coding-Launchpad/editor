import { describe, expect, it } from 'vitest'
import definition from '../definition.js'
import { describeChildAction, logChildAction } from '../childActions.js'
import {
  isScratchRunAttemptedOnly,
  partialEvaluateScratchCheckForSprites,
} from '../checkDispatch.js'
import { evaluateScratchStage, evaluateScratchWorkWithoutRun } from '../checkVerification.js'
import { scratchHintNudge } from '../hintNudge.js'
import { formatCheckValue } from '../../../app/views/teacher/checkFormatting.js'

const dog = { type: 'sprite_added', id: 'sprite2', spriteName: 'Dog' }
const sprites = [
  { id: 'a', name: 'Cat' },
  { id: 'b', name: 'Bat', studentEditable: false },
]
function validate(task) {
  const out = { errors: [], warnings: [] }
  definition.validateTask({ id: 1, sprites, ...task }, { n: 1, ...out })
  return out
}

describe('child action checks', () => {
  it('match by type and name (any case, * wildcard), or any when no name is given', () => {
    const judge = (check, log) => partialEvaluateScratchCheckForSprites(check, [], log)
    expect(judge({ type: 'sprite_added' }, [dog])).toBe('pass')
    expect(judge({ type: 'sprite_added', spriteName: 'd*' }, [dog])).toBe('pass')
    expect(judge({ type: 'sprite_added', spriteName: 'Cat' }, [dog])).toBe('pending')
    expect(judge({ type: 'sprite_selected' }, [dog])).toBe('pending')
  })

  it('log each different action once', () => {
    const log = logChildAction([], dog)
    expect(logChildAction(log, { ...dog })).toBe(log)
    expect(logChildAction(log, { ...dog, id: 'sprite3' })).toHaveLength(2)
  })

  it('are judged from the saved log when the tutor moves the class on', () => {
    const task = { id: 't', sprites, check: { type: 'sprite_added', spriteName: 'Dog' } }
    const work = (taskId) => ({ a: {}, __meta__: { did: { taskId, actions: [dog] } } })
    expect(evaluateScratchWorkWithoutRun(task, work('t')).result).toBe('passed')
    expect(evaluateScratchWorkWithoutRun(task, work('earlier')).result).toBe('failed')
  })

  it('are skipped by test-checks, and settle with the green flag beside run_attempted', () => {
    const check = { type: 'sprite_selected' }
    expect(evaluateScratchStage({ id: 1, sprites, check }, {}).completion.result).toBe('incomplete')
    expect(isScratchRunAttemptedOnly([check, { type: 'run_attempted' }])).toBe(true)
  })

  it('never tell the child to click the same thing twice', () => {
    const blocks = { c: { blocks: { blocks: [{ type: 'event_whenthisspriteclicked' }] } } }
    const check = [{ type: 'sprite_clicked', spriteName: 'cat' }, { type: 'block_run' }]
    const task = { sprites: [{ id: 'c', name: 'Cat' }], starterBlocks: blocks, check }
    expect(scratchHintNudge(task)).toBe('Click Cat on the stage.')
  })

  it('read as a sentence for the tutor', () => {
    const check = { type: 'costume_added', value: 'Dog', spriteName: 'Cat' }
    expect(describeChildAction(check)).toBe('The child must add the costume "Dog" to Cat')
    expect(formatCheckValue({ type: 'backdrop_added' })).toBe('The child must add any backdrop')
  })
})

describe('validating child action checks', () => {
  it.each([
    ['sprite_added', ['allowAddSprite']],
    ['costume_added', ['showCostumesTab', 'allowAddCostume']],
    ['sound_added', ['showSoundsTab', 'allowAddSound']],
    ['backdrop_added', ['allowAddBackdrop']],
    ['sprite_selected', []],
    ['sprite_clicked', []],
  ])('%s warns about each missing switch, and is clean with them on', (type, flags) => {
    const off = validate({ check: { type } })
    expect(off.errors).toEqual([])
    expect(off.warnings.filter((w) => w.includes(`a ${type} check`))).toEqual(
      flags.map(
        (f) => `Task 1 has a ${type} check but not ${f}: true — the child has no way to do it`
      )
    )
    const on = Object.fromEntries(flags.map((f) => [f, true]))
    expect(validate({ check: { type }, ...on })).toEqual({ errors: [], warnings: [] })
  })

  it('rejects fields it would ignore, a feedback check, and warns about an impossible sprite', () => {
    const errors = (check) => validate({ check }).errors
    expect(errors({ type: 'sprite_added', value: 'Dog' })[0]).toContain('use only spriteName')
    expect(errors({ type: 'sprite_clicked', evaluation: 'after_block_placed' })).toHaveLength(1)
    expect(
      validate({
        check: { type: 'block_used', opcode: 'motion_movesteps' },
        feedbackChecks: [{ type: 'sprite_clicked', hint: 'x' }],
      }).errors
    ).toEqual(['Task 1 has a sprite_clicked feedback check — it can only be a completion check'])
    const warns = (type, spriteName) => validate({ check: { type, spriteName } }).warnings
    expect(warns('sprite_selected', 'Owl')[0]).toContain('no sprite has that name')
    expect(warns('sprite_selected', 'Bat')[0]).toContain("can't select it")
    expect(warns('sprite_clicked', 'Bat')).toEqual([])
  })
})
