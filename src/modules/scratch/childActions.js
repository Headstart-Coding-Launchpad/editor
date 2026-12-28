// Checks on what the child does outside the blocks: picks a sprite, clicks one on the stage, adds a
// sprite, costume, sound or backdrop. The workspace logs each action as it happens, so what the
// starter or an earlier task already had never counts. The log is saved with their work as
// `__meta__.did`, { taskId, actions: [{ type, id?, spriteName?, value? }] }, one entry per
// different action, only on tasks with such a check. A variable they made is read from their saved
// variables instead (madeVariables.js). Pure: no Blockly, no DOM.
import { compareText } from '../../shared/checkHelpers.js'
import { canMakeVariable, sameVariable, taskHasVariable, variablesMade } from './madeVariables.js'

// `flags`: what the task must switch on for a child to be able to do it.
export const CHILD_ACTIONS = {
  sprite_selected: { label: 'Sprite selected', verb: 'select', fields: ['spriteName'], flags: [] },
  sprite_clicked: {
    label: 'Sprite clicked on the stage',
    verb: 'click on the stage:',
    fields: ['spriteName'],
    flags: [],
  },
  sprite_added: {
    label: 'Sprite added',
    verb: 'add a sprite:',
    fields: ['spriteName'],
    flags: ['allowAddSprite'],
  },
  costume_added: {
    label: 'Costume added',
    item: 'costume',
    fields: ['value', 'spriteName'],
    flags: ['showCostumesTab', 'allowAddCostume'],
  },
  sound_added: {
    label: 'Sound added',
    item: 'sound',
    fields: ['value', 'spriteName'],
    flags: ['showSoundsTab', 'allowAddSound'],
  },
  backdrop_added: {
    label: 'Backdrop added',
    item: 'backdrop',
    fields: ['value'],
    flags: ['allowAddBackdrop'],
  },
  // Its flag, allowCreateVariable, may be on an earlier task (validateVariableMade).
  variable_made: { label: 'Variable made', item: 'variable', fields: ['variableName'], flags: [] },
}

export const isChildActionCheck = (check) => Object.hasOwn(CHILD_ACTIONS, check?.type ?? '')

// Names compare as in every other check: case ignored, `*` matches anything. No name: any.
const named = (actual, wanted) =>
  String(wanted ?? '').trim() === '' || compareText(actual, 'equals', wanted)

export function childDidAction(check, actions) {
  return (actions ?? []).some(
    (did) =>
      did.type === check.type &&
      named(did.spriteName, check.spriteName) &&
      named(did.value, check.value) &&
      (did.type !== 'variable_made' || sameVariable(did.variableName, check.variableName))
  )
}

/** The log with `action` in it: the same array when it is there already. */
export function logChildAction(actions, action) {
  const same = (did) => ['type', 'id', 'spriteName', 'value'].every((k) => did[k] === action[k])
  return actions.some(same) ? actions : [...actions, action]
}

/** A sprite taken away again was not added, nor was anything on it. */
export const forgetAddedTo = (actions, id) =>
  actions.filter((did) => did.id !== id || !did.type.endsWith('_added'))

/** The log saved for this task; [] for none, or another task's (carried work). */
export function readChildActions(meta, taskId) {
  const did = meta?.did
  if (!Array.isArray(did?.actions) || (did.taskId ?? null) !== (taskId ?? null)) return []
  return did.actions.filter(isChildActionCheck)
}

/** All a saved state shows the child has done for this task's checks: the log, and variables. */
export const readChildDone = (meta, taskId) => [
  ...readChildActions(meta, taskId),
  ...variablesMade(meta?.createdVariables),
]

/** Work brought from another lesson, where task ids repeat: nothing done there counts here. */
export function dropChildActions(state) {
  if (!state?.__meta__?.did) return state
  const meta = { ...state.__meta__ }
  delete meta.did
  return { ...state, __meta__: meta }
}

// In words, for the Builder and the tutor: `The child must add the costume "Dog" to Cat`.
export function describeChildAction({ type, spriteName, value, variableName }) {
  if (type === 'variable_made')
    return `The child must make a variable called "${variableName ?? ''}"`
  const { verb, item, fields } = CHILD_ACTIONS[type]
  const sprite = spriteName || 'any sprite'
  if (!item) return `The child must ${verb} ${sprite}`
  const what = value ? `the ${item} "${value}"` : `any ${item}`
  return `The child must add ${what}${fields.includes('spriteName') ? ` to ${sprite}` : ''}`
}

const COMMON_KEYS = ['type', 'id', 'hint', 'mode', 'show']

function validateVariableMade(task, { variableName }, lesson, n, errors) {
  if (typeof variableName !== 'string' || !variableName.trim()) {
    errors.push(
      `Task ${n} has a variable_made check but no variableName — name the variable the child must make`
    )
  } else if (taskHasVariable(task, variableName)) {
    errors.push(
      `Task ${n} has a variable_made check for "${variableName}", but the task already has that variable — take it out of variables (or the starter blocks) so the child can make it`
    )
  } else if (!canMakeVariable(task, lesson)) {
    errors.push(
      `Task ${n} has a variable_made check but the child has no way to make a variable — add allowCreateVariable: true, or carry blocks from a task that has it`
    )
  }
}

export function validateChildActionChecks(task, checks, kind, n, errors, warnings, lesson) {
  for (const check of [checks].flat().filter(isChildActionCheck)) {
    const { type, spriteName } = check
    const { fields, flags } = CHILD_ACTIONS[type]
    if (kind === 'feedback') {
      errors.push(`Task ${n} has a ${type} feedback check — it can only be a completion check`)
      continue
    }
    for (const key of Object.keys(check)) {
      if (check[key] == null || fields.includes(key) || COMMON_KEYS.includes(key)) continue
      errors.push(
        `Task ${n} has a ${type} check with ${key}, which it does not take — use only ${fields.join(' and ')} (it is judged as the child does it)`
      )
    }
    if (type === 'variable_made') validateVariableMade(task, check, lesson, n, errors)
    for (const flag of flags.filter((name) => task[name] !== true)) {
      warnings.push(
        `Task ${n} has a ${type} check but not ${flag}: true — the child has no way to do it`
      )
    }
    if (!spriteName || type === 'sprite_added' || task.allowAddSprite || !task.sprites?.length)
      continue
    const matches = task.sprites.filter((sprite) => named(sprite.name, spriteName))
    if (matches.length === 0) {
      warnings.push(
        `Task ${n} has a ${type} check for "${spriteName}", but no sprite has that name`
      )
    } else if (type !== 'sprite_clicked' && matches.every((sp) => sp.studentEditable === false)) {
      warnings.push(
        `Task ${n} has a ${type} check for "${spriteName}", but the child can't select it (studentEditable: false)`
      )
    }
  }
}
