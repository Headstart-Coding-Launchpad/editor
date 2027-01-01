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

// A tutor's view gets the values two ways: live while watching, and in the saved work
// (`__meta__.shownVariables`). Both say which task's they are and when (the child's clock).
// NaN and Infinity are no database value, and JSON writes them as null.
const wire = (value) => (typeof value === 'number' && !isFinite(value) ? `${value}` : value)

/** `__meta__.shownVariables`. */
export const savedVariables = (task, at, values) => ({
  taskId: task?.id ?? null,
  at,
  values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, wire(value)])),
})

export const sentVariables = (task, created, values) => ({
  taskId: task?.id ?? null,
  // An array: a name like a.b is no database key, and NaN/Infinity no database value.
  list: allVariables(task?.variables, created).map(({ name }) => ({
    name,
    value: wire(values[name] ?? 0),
  })),
})

/**
 * A submission's text as attempts are compared and hashed: without what a Run changes (values,
 * where the sprites stand, the backdrop), so the same work is the same attempt. Added and removed
 * things stay. Never what is stored: that is the child's work, whole.
 */
export function comparableWork(text) {
  if (!text.includes('"__meta__"')) return text
  try {
    const states = JSON.parse(text)
    return states?.__meta__ ? JSON.stringify(withoutRunState(states)) : text
  } catch {
    return text // code that only mentions __meta__
  }
}

function withoutRunState(states) {
  const { __meta__, ...blocks } = states
  const meta = { ...__meta__ }
  delete meta.shownVariables
  delete meta.variableValues
  delete meta.stage
  const { taskId, removedSprites } = __meta__.stage ?? {}
  if (removedSprites?.length) meta.stage = { taskId, removedSprites }
  return Object.keys(meta).length ? { ...states, __meta__: meta } : blocks
}

/** The values a mirror shows: the newer of the live and saved ones that are this task's. */
export function shownValues(meta, live, taskId, anyTask = false) {
  // A child's personal sandbox has its own task id, or none: `anyTask` takes it.
  const mine = (v) => !!v && (anyTask || (v.taskId ?? null) === (taskId ?? null))
  const shown = meta?.shownVariables
  const saved = mine(shown) ? shown : { at: 0, values: meta?.variableValues }
  const sent = live?.variables
  if (mine(sent) && (live.updatedAt ?? 0) >= saved.at)
    return Object.fromEntries((sent.list ?? []).map((v) => [v.name, v.value]))
  return { ...saved.values }
}

/** A tutor's edit copy, with this task's last saved values where the work carries none. */
export function withShownValues(states, taskId) {
  const meta = states?.__meta__
  const shown = meta?.shownVariables
  if (!shown || shown.taskId !== taskId || meta.variableValues) return states
  return { ...states, __meta__: { ...meta, variableValues: shown.values } }
}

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

function usedIn(states) {
  const used = new Set()
  JSON.stringify(states ?? null, (field, value) => {
    if (field === 'VARIABLE') used.add(key(value?.name ?? value))
    return value
  })
  return used
}

/**
 * The made variables left once the work is reset to `starter`: those it brings, those its blocks
 * use (unless this task asks the child to make them), and those used by `kept`, the workspaces the
 * reset left alone. All of them when the child has no button to make them again.
 */
export function variablesAfterReset(task, starter, created, kept) {
  if (!task?.allowCreateVariable) return created
  const brought = starter?.__meta__?.createdVariables
  const asked = [task.check].flat().filter((c) => c?.type === 'variable_made')
  const used = usedIn(starter)
  const stillUsed = usedIn(kept)
  return created.filter(
    ({ name }) =>
      listed(brought, name) ||
      stillUsed.has(key(name)) ||
      (used.has(key(name)) && !asked.some((c) => sameVariable(c.variableName, name)))
  )
}
