// What a Roblox task's `check` can look at in the child's place. Every type is one row here: its
// fields, what is wrong with it, and `build`, which turns it into one of the four plain things the
// Studio panel can look for (docs/architecture/roblox-panel.md, section 8):
//   line      a line in a script          syntax    a script with no typo
//   object    a thing in the place        property  a property of a thing
// So a new type made of those needs no new panel. The website cannot see Roblox Studio: nothing
// here passes on it. Authoring: docs/authoring/roblox.md. Pure and Node-safe.
import { hasLine, isOneLine } from '../../shared/roblox/luaLines.js'
import { STARTER_CLASSES } from '../../shared/roblox/starter.js'

const isFilled = (value) => typeof value === 'string' && value.trim() !== ''
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const AXES = ['x', 'y', 'z']
const AXIS_NUMBERS = { Vector3: 3 }

// What Studio gives a new part, for a check on one the starter does not have.
const NEW_PART = {
  Size: [
    [4, 1, 2],
    [4, 1.2, 2],
  ],
  Color: [[163, 162, 165]],
  Material: ['Plastic'],
  Transparency: [0],
  Anchored: [false],
  CanCollide: [true],
}
// How far off still counts as the same, when a value is asked for and when it must have changed.
const SAME = { Vector3: 2, Color3: 5 }
const CHANGED = { Vector3: 0.05, Color3: 1 }
const TINY = 0.01

const TEXT = [isFilled, 'text']
const LINE = [isOneLine, 'one line of Lua']
const NUMBER = [isNumber, 'a number']
const COUNT = [(value) => Number.isInteger(value) && value > 0, 'a whole number, 1 or more']
const AXIS = [(value) => AXES.includes(value), 'x, y or z']
const CLASS = [(value) => /^[A-Za-z]\w*$/.test(value ?? ''), 'a Roblox class such as Part']
const ANYTHING = [() => true]

const thing = { object: TEXT, in: TEXT, class: CLASS }
const limits = { axis: AXIS, atLeast: NUMBER, atMost: NUMBER }

/** The starter as a flat list, [{ class, name, parent, source?, props }] (from buildPanelStarter). */
export function starterThings(nodes, parent) {
  return (nodes ?? []).flatMap((node) => [
    {
      class: node.class,
      name: node.name,
      parent,
      source: node.source,
      props: Object.fromEntries((node.props ?? []).map(({ name, value }) => [name, value])),
    },
    ...starterThings(node.children, node.name),
  ])
}

const isThing = (wanted) => (node) =>
  ['class', 'name', 'parent'].every((key) => wanted[key] == null || node[key] === wanted[key])

const named = (check, name) => ({ name, ...(check.in ? { parent: check.in } : {}) })

function buildObject(check, starter, known) {
  const wanted = {
    ...(check.class ? { class: check.class } : {}),
    ...(check.object ? { name: check.object } : {}),
    ...(check.in ? { parent: check.in } : {}),
  }
  // A new place has its own spawn pad, which stays unless the starter brings one.
  const spare =
    known &&
    check.class === 'SpawnLocation' &&
    isThing(wanted)({ class: 'SpawnLocation', name: 'SpawnLocation', parent: 'Workspace' }) &&
    !starter.some((node) => node.class === 'SpawnLocation')
  const more = known
    ? starter.filter(isThing(wanted)).length + (check.count ?? 1) - 1 + (spare ? 1 : 0)
    : 0
  return { kind: 'object', ...wanted, more }
}

const classOf = (check, starter) =>
  check.class ?? starter.find(isThing(named(check, check.object)))?.class ?? 'Part'
const propertyKind = (check, starter) =>
  Object.hasOwn(STARTER_CLASSES, classOf(check, starter))
    ? STARTER_CLASSES[classOf(check, starter)][check.property]
    : null

function buildProperty(check, starter) {
  const cls = classOf(check, starter)
  const [property, { type, enum: enumName }] = propertyKind(check, starter)
  const wanted = { class: cls, ...named(check, check.object) }
  const hasValue = check.value !== undefined
  const compares = check.atLeast != null || check.atMost != null
  const before = starter.filter(isThing(wanted)).map((node) => node.props[property])
  const from = before.length ? before.filter((value) => value !== undefined) : []
  const not = from.length ? from : (NEW_PART[property] ?? [])
  return {
    kind: 'property',
    ...wanted,
    property,
    type,
    ...(enumName ? { enum: enumName } : {}),
    ...(check.axis ? { axis: AXES.indexOf(check.axis) + 1 } : {}),
    ...(hasValue ? { is: check.value } : compares ? {} : { not }),
    ...(compares ? { atLeast: check.atLeast, atMost: check.atMost } : {}),
    within: check.within ?? (hasValue ? SAME : CHANGED)[type] ?? TINY,
  }
}

function propertyProblem(check, starter) {
  const kind = propertyKind(check, starter)
  const cls = classOf(check, starter)
  if (!kind) {
    const names = Object.keys(STARTER_CLASSES[cls] ?? {}).join(', ') || 'none'
    return `looks at "${check.property}", which cannot be checked on a ${cls} (what can: ${names})`
  }
  const [, { type, ok, says }] = kind
  if (check.value !== undefined && !ok(check.value)) return `value must be ${says}`
  if (check.axis && !AXIS_NUMBERS[type]) return `has an axis, but ${check.property} has none`
  const compares = check.atLeast != null || check.atMost != null
  if (compares && type !== 'number' && !check.axis)
    return 'needs axis (x, y or z) with atLeast or atMost'
  if (check.value === undefined && !compares && !buildProperty(check, starter).not.length) {
    return `asks for a change, but the starter does not say what ${check.property} was — add the object and its ${check.property} to studio.starter, or give a value`
  }
  return null
}

const property = (fields, needs, change = (check) => check) => ({
  subject: 'Object property',
  fields,
  needs,
  problem: (check, starter) => propertyProblem(change(check), starter),
  build: (check, starter) => buildProperty(change(check), starter),
})

export const ROBLOX_CHECK_TYPES = {
  script_line: {
    subject: 'Line in a script',
    fields: { script: TEXT, in: TEXT, line: LINE, inside: LINE, after: LINE, before: LINE },
    needs: ['script', 'line'],
    build: ({ script, line, inside, after, before, ...check }) => ({
      kind: 'line',
      ...named(check, script),
      line,
      ...(inside ? { inside } : {}),
      ...(after ? { after } : {}),
      ...(before ? { before } : {}),
    }),
  },
  script_no_error: {
    subject: 'Script with no typo',
    fields: { script: TEXT, in: TEXT },
    needs: ['script'],
    build: (check) => ({ kind: 'syntax', ...named(check, check.script) }),
  },
  object_exists: {
    subject: 'Object in the place',
    fields: thing,
    needs: ['object'],
    build: (check, starter) => buildObject(check, starter, false),
  },
  object_created: {
    subject: 'New object',
    fields: { ...thing, count: COUNT },
    needs: ['class'],
    build: (check, starter) => buildObject(check, starter, true),
  },
  object_resized: property({ ...thing, ...limits }, ['object'], (check) => ({
    ...check,
    property: 'size',
  })),
  object_moved: property({ ...thing, axis: AXIS, by: NUMBER }, ['object'], ({ by, ...check }) => ({
    ...check,
    property: 'position',
    within: by ?? 2,
  })),
  object_property: property(
    { ...thing, ...limits, property: TEXT, value: ANYTHING, within: NUMBER },
    ['object', 'property']
  ),
}

const typeOf = (check) =>
  Object.hasOwn(ROBLOX_CHECK_TYPES, check?.type ?? '') ? ROBLOX_CHECK_TYPES[check.type] : null
const listOf = (check) => (check == null ? [] : Array.isArray(check) ? check : [check])
const COMMON = ['type', 'hint']

/** What is wrong with the shape of a task's checks, as whole messages. */
export function validateRobloxChecks(task, n, errors, warnings) {
  const before = errors.length
  if (Array.isArray(task.check) && !task.check.length) {
    errors.push(`Task ${n} check is an empty list — add a check, or remove it`)
  }
  listOf(task.check).forEach((check, index) => {
    const where = `Task ${n} check ${index + 1}`
    const type = typeOf(check)
    if (!type) {
      const types = Object.keys(ROBLOX_CHECK_TYPES).join(', ')
      errors.push(`${where} has type "${check?.type ?? ''}", which is not one of: ${types}`)
      return
    }
    for (const field of type.needs) {
      if (check[field] == null) errors.push(`${where} (${check.type}) needs ${field}`)
    }
    for (const [field, value] of Object.entries(check)) {
      if (COMMON.includes(field)) continue
      const rule = type.fields[field]
      if (!rule) {
        const names = Object.keys(type.fields).join(', ')
        errors.push(
          `${where} (${check.type}) has ${field}, which it does not take (it takes: ${names}, hint)`
        )
      } else if (value == null || !rule[0](value)) {
        errors.push(`${where} (${check.type}) ${field} must be ${rule[1]}`)
      }
    }
    if (!isFilled(check.hint)) {
      warnings.push(`${where} has no hint — the child is only told “Not quite, try again!”`)
    }
  })
  return errors.length === before
}

function near(a, b, within) {
  if (Array.isArray(a)) return a.every((part, index) => Math.abs(part - b?.[index]) <= within)
  return isNumber(a) && isNumber(b) ? Math.abs(a - b) <= within : a === b
}

// The panel's own judging (core.checkOne), on the starter: only to find a check that is already
// right before the child does anything.
function holds(spec, starter) {
  const found = starter.filter(isThing(spec))
  if (spec.kind === 'object') return found.length > spec.more
  if (spec.kind === 'line') return found.some(({ source }) => source && hasLine(source, spec))
  if (spec.kind === 'syntax') return found.length > 0
  const at = (value) => (spec.axis ? value[spec.axis - 1] : value)
  return found.some(({ props }) => {
    const value = props[spec.property]
    if (value === undefined) return false
    return (
      (spec.is === undefined || near(at(value), at(spec.is), spec.within)) &&
      (spec.not ?? []).every((old) => !near(at(value), at(old), spec.within)) &&
      (spec.atLeast == null || at(value) >= spec.atLeast) &&
      (spec.atMost == null || at(value) <= spec.atMost)
    )
  })
}

/** What only shows beside the lesson's starter (`starter` is starterThings). */
export function validateChecksOnStarter(task, n, starter, errors, warnings) {
  const checks = listOf(task.check)
  if (!checks.length) return
  const problems = checks.map((check, index) => {
    const where = `Task ${n} check ${index + 1}`
    if (check.script && !starter.length) {
      errors.push(`${where} looks in a script, but the lesson has no studio.starter to put it in`)
      return true
    }
    const problem = typeOf(check).problem?.(check, starter)
    if (problem) errors.push(`${where} ${problem}`)
    const name = check.script ?? (check.type === 'object_created' ? null : check.object)
    if (name && !starter.some(isThing(named(check, name)))) {
      const parent = check.in ? `in "${check.in}" ` : ''
      warnings.push(
        `${where} looks for "${name}", which is not ${parent}in the starter — fine if a step has the child make it`
      )
    }
    return !!problem
  })
  if (problems.some(Boolean)) return
  // Only the panel reads typos, so a starter with one to fix may look right here.
  if (checks.some(({ type }) => type === 'script_no_error')) return
  if (checks.every((check) => holds(typeOf(check).build(check, starter), starter))) {
    errors.push(`Task ${n} check already passes on the starter, before the child does anything`)
  }
}

/** The checks as the Studio panel gets them: [{ kind, …, hint? }]. Broken ones are left out. */
export function buildRobloxChecks(task, starter) {
  return listOf(task?.check).flatMap((check) => {
    try {
      return [
        {
          ...typeOf(check).build(check, starter),
          ...(isFilled(check.hint) ? { hint: check.hint.trim() } : {}),
        },
      ]
    } catch {
      return [] // the validator's to report, not a crash here
    }
  })
}

// The steps a pass ticks: those whose code has a line that is checked. The rest (Press Play) stay
// the child's to tick.
export function checkedSteps(task) {
  const lines = listOf(task?.check).filter(
    (check) => check?.type === 'script_line' && isOneLine(check.line)
  )
  return (task?.steps ?? []).flatMap((step, index) =>
    lines.some(({ line }) => hasLine(step?.code, { line })) ? [index + 1] : []
  )
}

/** A check in a few words, for the tutor's Check Conditions; null when it is not one of these. */
export function describeRobloxCheck(check) {
  const type = typeOf(check)
  if (!type) return null
  return Object.keys(type.fields)
    .filter((field) => check[field] != null)
    .map((field) => `${field}: ${[check[field]].flat().join(', ')}`)
    .join(' · ')
}

export const CHECKS = Object.entries(ROBLOX_CHECK_TYPES).map(([type, { subject, fields }]) => ({
  type,
  owner: 'module:roblox',
  subject,
  fields: Object.keys(fields),
  timing: 'on_submit',
  requiresRun: false,
  submitAllowed: false,
  evaluate: () => false,
}))
