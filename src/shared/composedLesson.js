import { findTaskById, flattenTasks } from './taskUtils.js'
import {
  MODULE_TYPES,
  getModuleDefinition,
  getModuleLabel,
  getModuleTypesWhere,
} from '../modules/definitions.js'
import { isHostedActivityTask } from '../activities/registry.pure.js'

// Membership comes from the module definitions (src/modules/definitions.js), so a new module
// type is accepted here, by the Builder and by the CLI without editing this file. The order
// (Builder composed-module picker, CLI "type must be one of" message) is each definition's
// `meta.pickerOrder` (defaulting to `meta.order`; it predates the registry order and differs
// only in html/scratch). The sort is stable, so ties keep registry order.
export const LESSON_MODULE_TYPES = [...MODULE_TYPES].sort(
  (a, b) => getModuleDefinition(a).meta.pickerOrder - getModuleDefinition(b).meta.pickerOrder
)

// Module types with a standalone /playground/:type route (src/app/views/PlaygroundView.jsx),
// declared by each definition's `meta.playground`.
export const PLAYGROUND_LESSON_TYPES = Object.freeze(
  getModuleTypesWhere((definition) => definition.meta.playground)
)

export function isComposedLesson(lesson) {
  return lesson?.type === 'composed'
}

export function isCodeTask(task) {
  return task?.taskType !== 'information' && !isHostedActivityTask(task)
}

export function getLessonModules(lesson) {
  if (!isComposedLesson(lesson)) return []
  const modules = new Map()

  // Preserve authored module instances. Older composed drafts use this shape
  // with task.moduleId, and two instances may legitimately share a type.
  for (const module of lesson?.modules ?? []) {
    if (!module?.id || !LESSON_MODULE_TYPES.includes(module.type)) continue
    modules.set(module.id, { ...module, title: module.title ?? module.id })
  }

  for (const task of flattenTasks(lesson?.tasks ?? [])) {
    const type = getTaskModuleType(lesson, task)
    if (!type || !isCodeTask(task)) continue
    const id = task.moduleId ?? type
    if (!modules.has(id)) modules.set(id, { id, type, title: id })
  }
  return [...modules.values()]
}

// The modules with something to sandbox: a Roblox module's work is in Studio, not on the website.
export function getSandboxModules(lesson) {
  return getLessonModules(lesson).filter(
    ({ type }) => !getModuleDefinition(type).capabilities.studioPanel
  )
}

export function hasSandbox(lesson) {
  if (getSandboxModules(lesson).length > 0) return true
  if (getLessonModules(lesson).length > 0) return false
  return !getModuleDefinition(lesson?.type)?.capabilities.studioPanel
}

export function getTaskModuleType(lesson, taskOrId) {
  if (!lesson) return null
  if (!isComposedLesson(lesson)) return lesson.type ?? null
  const task = typeof taskOrId === 'object' ? taskOrId : findTaskById(lesson?.tasks, taskOrId)
  if (LESSON_MODULE_TYPES.includes(task?.moduleType)) return task.moduleType
  // Compatibility for the earlier task.moduleId / lesson.modules draft shape.
  const legacyModule = (lesson?.modules ?? []).find((module) => module.id === task?.moduleId)
  return legacyModule?.type ?? null
}

export function getTaskModuleId(lesson, taskOrId) {
  if (!isComposedLesson(lesson)) return lesson?.type ?? null
  const task = typeof taskOrId === 'object' ? taskOrId : findTaskById(lesson?.tasks, taskOrId)
  if (!task || !isCodeTask(task)) return null
  return task.moduleId ?? getTaskModuleType(lesson, task)
}

function findLessonModuleForTask(lesson, taskOrId) {
  const moduleId = getTaskModuleId(lesson, taskOrId)
  if (!moduleId) return null
  return getLessonModules(lesson).find((module) => module.id === moduleId) ?? null
}

export function getTaskContext(lesson, taskOrId) {
  const task = typeof taskOrId === 'object' ? taskOrId : findTaskById(lesson?.tasks, taskOrId)
  const lessonModule = findLessonModuleForTask(lesson, task)
  const moduleType = lessonModule?.type ?? getTaskModuleType(lesson, task)
  return { task: task ?? null, lessonModule, moduleType }
}

function firstCodeTask(lesson, moduleId) {
  return (
    flattenTasks(lesson?.tasks ?? []).find(
      (task) => getTaskModuleId(lesson, task) === moduleId && isCodeTask(task)
    ) ?? null
  )
}

// Lesson-level sandbox starter fields a composed lesson's module derives from its first code
// task (each module's `lifecycle.composedSandboxFields`); an authored `module.sandbox` wins.
function sandboxFields(moduleType, fallbackTask) {
  return getModuleDefinition(moduleType)?.lifecycle.composedSandboxFields(fallbackTask) ?? {}
}

export function getEffectiveLessonForModule(lesson, moduleId) {
  if (!isComposedLesson(lesson)) return lesson
  const lessonModule = getLessonModules(lesson).find((module) => module.id === moduleId) ?? null
  if (!lessonModule || !LESSON_MODULE_TYPES.includes(lessonModule.type)) return lesson
  const moduleSandbox =
    lessonModule.sandbox && typeof lessonModule.sandbox === 'object' ? lessonModule.sandbox : {}
  return {
    ...lesson,
    type: lessonModule.type,
    composedLesson: lesson,
    lessonModule,
    ...sandboxFields(lessonModule.type, firstCodeTask(lesson, lessonModule.id)),
    ...moduleSandbox,
  }
}

export function getEffectiveLessonForTask(lesson, taskOrId) {
  if (!isComposedLesson(lesson)) return lesson
  return getEffectiveLessonForModule(lesson, getTaskModuleId(lesson, taskOrId))
}

// Distinct module types actually used by a composed lesson's code tasks, in
// first-appearance order — for surfaces that need to describe "what kind of
// lesson is this" now that a single top-level `.type` can't answer that.
export function getComposedModuleTypes(lesson) {
  if (!isComposedLesson(lesson)) return []
  return [...new Set(getLessonModules(lesson).map((module) => module.type))]
}

// What kind of lesson this is, on its introduction slide: "Python", "Web Dev + Scratch".
export function lessonTypeLabel(lesson) {
  const label = (type) => getModuleLabel(type, 'lessonIntro') ?? (type || 'Lesson')
  if (!isComposedLesson(lesson)) return label(lesson?.type)
  return getComposedModuleTypes(lesson).map(label).join(' + ') || 'Lesson'
}

export function getModuleCarrySourceIds(lesson, taskOrId) {
  const { task, lessonModule } = getTaskContext(lesson, taskOrId)
  if (!task || !isComposedLesson(lesson)) return null
  if (!lessonModule) return []
  const tasks = flattenTasks(lesson.tasks ?? [])
  const taskIndex = tasks.findIndex((candidate) => candidate.id === task.id)
  if (taskIndex < 0) return []
  return tasks
    .slice(0, taskIndex)
    .filter(
      (candidate) => getTaskModuleId(lesson, candidate) === lessonModule.id && isCodeTask(candidate)
    )
    .map((candidate) => candidate.id)
}

export function validateComposedStructure(lesson) {
  if (!isComposedLesson(lesson)) return []
  const errors = []
  for (const task of flattenTasks(lesson.tasks ?? [])) {
    // Information, quiz and activity tasks have no workspace module to select.
    if (!isCodeTask(task)) continue
    const type = getTaskModuleType(lesson, task)
    if (!type)
      errors.push(
        `Code task "${task?.title || task?.id || 'untitled'}" must select a workspace module`
      )
    else if (!LESSON_MODULE_TYPES.includes(type))
      errors.push(`Code task "${task?.title || task.id}" has an unknown workspace module`)
    const module = task?.moduleId
      ? getLessonModules(lesson).find((candidate) => candidate.id === task.moduleId)
      : null
    if (module && task?.moduleType && module.type !== task.moduleType) {
      errors.push(
        `Code task "${task?.title || task.id}" has a module ID and module type that do not match`
      )
    }
  }
  return errors
}
