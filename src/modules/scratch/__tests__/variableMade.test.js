import { describe, expect, it } from 'vitest'
import definition from '../definition.js'
import { describeChildAction } from '../childActions.js'
import { evaluateScratchCheck, SCRATCH_CHECK_TYPES } from '../checks.js'
import { partialEvaluateScratchCheckForSprites } from '../checkDispatch.js'
import { evaluateScratchWorkWithoutRun, verifyScratchTask } from '../checkVerification.js'
import { scratchHintNudge } from '../hintNudge.js'
import { resolveScratchProject } from '../export/projectModel.js'
import { variablesAfterReset, variablesMade } from '../madeVariables.js'

const check = { type: 'variable_made', variableName: 'score' }
const base = { id: 2, sprites: [{ id: 'a', name: 'Cat' }], check, allowCreateVariable: true }
const made = (...names) => ({
  a: {},
  __meta__: { createdVariables: names.map((name) => ({ name })) },
})
const uses = (name) => ({
  a: { blocks: { blocks: [{ type: 'data_changevariableby', fields: { VARIABLE: name } }] } },
})

describe('variable_made', () => {
  it('matches the whole name, any case, spaces round it ignored', () => {
    const judge = (name, wanted = 'score') =>
      partialEvaluateScratchCheckForSprites(
        { type: 'variable_made', variableName: wanted },
        [],
        variablesMade([{ name }])
      )
    expect(SCRATCH_CHECK_TYPES).toContain('variable_made')
    expect(judge('score')).toBe('pass')
    expect(judge('SCORE', ' Score ')).toBe('pass')
    expect(judge('high score')).toBe('pending')
    expect(judge('score', null)).toBe('pending')
  })

  it('is graded from the saved work, carried or not, when the tutor moves the class on', () => {
    expect(evaluateScratchWorkWithoutRun(base, made('Score')).result).toBe('passed')
    expect(evaluateScratchWorkWithoutRun(base, made('lives')).result).toBe('failed')
  })

  it('never fails the solution: test-checks and lessons ready skip it', () => {
    const task = {
      ...base,
      completeBlocks: uses('score'),
      check: [check, { type: 'block_used', opcode: 'data_changevariableby' }],
    }
    const { stages, warnings } = verifyScratchTask(task)
    expect(stages[0].completion.result).toBe('incomplete')
    expect(stages[0].completion.checks[0].result).toBe('skipped')
    expect(warnings).toEqual([])
  })

  it('reads as a sentence, and the blue hint names one variable at a time', () => {
    expect(describeChildAction(check)).toBe('The child must make a variable called "score"')
    const task = { ...base, check: [check, { type: 'variable_made', variableName: 'clicks' }] }
    expect(scratchHintNudge(task)).toBe('In Variables, tap Make a Variable and call it score.')
    expect(scratchHintNudge(task, 'Cat', made('Score'))).toBe(
      'In Variables, tap Make a Variable and call it clicks.'
    )
    const used = { type: 'block_used', opcode: 'data_changevariableby' }
    const both = { ...base, check: [{ ...used, evaluation: 'after_block_placed' }, check] }
    expect(scratchHintNudge(both)).toBe(
      'In Variables, tap Make a Variable and call it score. Then place your blocks.'
    )
  })
})

describe('after Reset Blocks', () => {
  const created = [{ name: 'score' }, { name: 'clicks' }]
  it('only variables the starter brings or uses stay, never one this task asks for', () => {
    expect(variablesAfterReset(base, uses('clicks'), created)).toEqual([{ name: 'clicks' }])
    expect(variablesAfterReset(base, uses('score'), created)).toEqual([])
    expect(variablesAfterReset(base, made('score'), created)).toEqual([{ name: 'score' }])
  })
  it('all stay when the task has no Make a Variable button to make them again', () => {
    const task = { ...base, allowCreateVariable: undefined }
    expect(variablesAfterReset(task, {}, created)).toEqual(created)
  })
})

describe('variable checks read the variable the child made', () => {
  const judge = (variables, over) =>
    evaluateScratchCheck(
      { type: 'variable_compare', variableName: 'score', operator: 'equals', value: 3, ...over },
      null,
      null,
      { variables }
    )
  it('whatever case they typed it in, the exact name first', () => {
    expect(judge({ Score: 3 })).toBe(true)
    expect(judge({ Score: 3 }, { type: 'variable_equals' })).toBe(true)
    expect(judge({ Score: 3, score: 4 })).toBe(false)
    expect(judge({ lives: 3 })).toBe(false)
  })
})

describe('Save to Scratch', () => {
  it('shows a made variable on the stage unless the child hid it', () => {
    const shown = (list) =>
      resolveScratchProject(
        base,
        JSON.stringify({ __meta__: { createdVariables: list } })
      ).variables.map((v) => v.showOnStage)
    expect(shown([{ name: 'score' }, { name: 'clicks', showOnStage: false }])).toEqual([
      true,
      false,
    ])
  })
})

describe('validating variable_made', () => {
  function validate(task, earlier = []) {
    const out = { errors: [], warnings: [] }
    const tasks = [{ type: 'group', subtasks: earlier }, task]
    definition.validateTask(task, { n: 2, lesson: { tasks }, ...out })
    return out
  }
  it('is clean when the child can make it', () => {
    expect(validate(base)).toEqual({ errors: [], warnings: [] })
  })
  it('needs a name, and takes no other field', () => {
    expect(validate({ ...base, check: { type: 'variable_made' } }).errors).toEqual([
      'Task 2 has a variable_made check but no variableName — name the variable the child must make',
    ])
    expect(validate({ ...base, check: { ...check, value: 0 } }).errors[0]).toContain(
      'use only variableName'
    )
    expect(validate({ ...base, check: null, feedbackChecks: [check] }).errors[0]).toContain(
      'can only be a completion check'
    )
  })
  it('needs a way to make it: here, or on a task its blocks carry from', () => {
    const off = { ...base, allowCreateVariable: undefined }
    const error =
      'Task 2 has a variable_made check but the child has no way to make a variable — add allowCreateVariable: true, or carry blocks from a task that has it'
    expect(validate(off).errors).toEqual([error])
    const carries = { ...off, carryBlocksFrom: 1 }
    expect(validate(carries, [{ id: 1, allowCreateVariable: true }]).errors).toEqual([])
    expect(validate(carries, [{ id: 1 }]).errors).toEqual([error])
    const chain = [
      { id: 0, allowCreateVariable: true },
      { id: 1, carryBlocksFrom: 0 },
    ]
    expect(validate(carries, chain).errors).toEqual([])
  })
  it('rejects a variable the task already has', () => {
    const error =
      'Task 2 has a variable_made check for "score", but the task already has that variable — take it out of variables (or the starter blocks) so the child can make it'
    expect(validate({ ...base, variables: [{ name: 'Score' }] }).errors).toEqual([error])
    expect(validate({ ...base, starterBlocks: made('score') }).errors).toEqual([error])
    // A carried task's starter is only the fallback for a child with no saved work.
    const carried = { ...base, starterBlocks: made('score'), carryBlocksFrom: 1 }
    expect(validate(carried, [{ id: 1, allowCreateVariable: true }]).errors).toEqual([])
  })
})
