// The variables the child made with "Make a Variable" (`__meta__.createdVariables`, saved and
// carried with their blocks). A made variable is a state, not an event: a name can only be made
// once, so one carried from an earlier task counts here too. Pure: no Blockly, no DOM.
import { getStarterStage } from '../../shared/taskStages.js'

const key = (name) =>
  String(name ?? '')
    .trim()
    .toLowerCase()
const listed = (list, name) => (list ?? []).some((v) => key(v?.name) === key(name))

/** Whether two variable names are the same to a child: case and outer spaces ignored. */
export const sameVariable = (a, b) => key(a) !== '' && key(a) === key(b)

/** Made variables as childActions.js entries, for childDidAction. */
export const variablesMade = (created) =>
  (created ?? []).map(({ name }) => ({ type: 'variable_made', variableName: name }))

/** As in Scratch, a made variable shows on the stage until `hide variable` hides it. */
export const isMadeShown = (v) => v.showOnStage !== false

/** Every variable the task has: the authored ones as they are, then the child's. */
export const allVariables = (authored, created = []) => [
  ...(authored ?? []),
  ...created
    .filter((v) => !authored?.some((a) => a?.name === v.name))
    .map((v) => ({ ...v, showOnStage: isMadeShown(v) })),
]

/** `created` after `show variable` / `hide variable` blocks ran ({ name: shown }). */
export function showMadeVariables(created, shown) {
  const next = created.map((v) =>
    (shown[v.name] ?? isMadeShown(v)) === isMadeShown(v) ? v : { ...v, showOnStage: shown[v.name] }
  )
  return next.some((v, i) => v !== created[i]) ? next : created
}

/** `created` with the ones loaded work brings, as it has them. A mirror has only those. */
export function mergeMadeVariables(created, loaded = [], mirror = false) {
  const next = [
    ...created.flatMap((v) => loaded.find((l) => l.name === v.name) ?? (mirror ? [] : v)),
    ...loaded.filter((l) => !created.some((v) => v.name === l.name)),
  ]
  return JSON.stringify(next) === JSON.stringify(created) ? created : next
}

/** A run's value for `name`: the exact name, else the one the child typed in another case. */
export function readRunVariable(variables, name) {
  if (!variables || Object.hasOwn(variables, name)) return variables?.[name]
  return variables[Object.keys(variables).find((other) => sameVariable(other, name))]
}

function parsed(blocks) {
  if (typeof blocks !== 'string') return blocks
  try {
    return JSON.parse(blocks)
  } catch {
    return null
  }
}

export const starterBlocksOf = (task) =>
  getStarterStage(task)?.stage?.blocks ?? task?.starterBlocks ?? null

/** Whether the child finds `name` there already: authored, or in the starter blocks' own list. */
export function taskHasVariable(task, name) {
  if (listed(task.variables, name)) return true
  if (task.carryBlocksFrom != null) return false // only the fallback for no saved work
  return listed(parsed(starterBlocksOf(task))?.__meta__?.createdVariables, name)
}

/** Whether the child can have made a variable by this task: here, or up its carry chain. */
export function canMakeVariable(task, lesson) {
  if (task.allowCreateVariable || task.carryBlocksFromLesson) return true
  const tasks = (lesson?.tasks ?? []).flatMap((t) =>
    t?.type === 'group' ? (t.subtasks ?? []) : [t]
  )
  const seen = new Set()
  for (let t = task; t && !seen.has(t); t = tasks.find((x) => x?.id === t.carryBlocksFrom)) {
    seen.add(t)
    if (t.allowCreateVariable) return true
    if (t.carryBlocksFrom == null) return false
  }
  return false
}

/**
 * The made variables left once the work is reset to `starter`: those it brings, and those its
 * blocks use, unless this task asks the child to make them. All of them when the child has no
 * button to make them again.
 */
export function variablesAfterReset(task, starter, created) {
  if (!task?.allowCreateVariable) return created
  const brought = starter?.__meta__?.createdVariables
  const asked = [task.check].flat().filter((c) => c?.type === 'variable_made')
  const used = new Set()
  JSON.stringify(starter ?? null, (field, value) => {
    if (field === 'VARIABLE') used.add(key(value?.name ?? value))
    return value
  })
  return created.filter(
    ({ name }) =>
      listed(brought, name) ||
      (used.has(key(name)) && !asked.some((c) => sameVariable(c.variableName, name)))
  )
}
