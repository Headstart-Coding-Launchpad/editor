import { findTaskById, getStarterStage } from '../shared/taskUtils'
import { getTaskModuleType, isCodeTask } from '../shared/composedLesson'
import { stripLessonLineHints } from '../shared/lineHints'
import { resolveLessonPuzzleChecks } from '../shared/puzzle/puzzle.js'
import { isModuleHostedActivityTask } from '../activities/registry.pure.js'
import { getModuleDefinition } from '../modules/definitions.js'
import { dropChildActions } from '../modules/scratch/childActions.js'

// The lesson as the classroom uses it: line-hint markers (#> … / <!--> … -->, src/shared/
// lineHints.js) stripped from every starter, stage and complete solution, so the student never
// sees, saves, runs, checks, carries or mirrors them; the hints stay on each task's runtime-only
// `lineHintSets` for the editors. Markers follow each task's own module type (a composed lesson's
// per-task type). `#@lock` / `puzzle.onlyEdit` become each task's runtime-only `lockSets` the same
// way, and `max_lines` takes `puzzle.maxLines` (resolveLessonPuzzleChecks). Apply after any session
// override; never save the result (the Teacher's lesson editor keeps the authored lesson).
export function prepareClassroomLesson(lesson) {
  if (!lesson) return lesson
  const syntaxOf = (type) => getModuleDefinition(type)?.capabilities.lineHints ?? null
  // Only student-edited code: not information, activity or Code Arrange tasks (tiles as written).
  const taskSyntax = (task) =>
    isCodeTask(task) && !isModuleHostedActivityTask(task)
      ? syntaxOf(getTaskModuleType(lesson, task))
      : null
  return resolveLessonPuzzleChecks(stripLessonLineHints(lesson, taskSyntax, syntaxOf(lesson.type)))
}

export function canCarryTaskContent(tasks, carryFromId, currentTaskId) {
  if (!carryFromId) return false
  const sourceTask = findTaskById(tasks, carryFromId)
  if (!sourceTask || !isCodeTask(sourceTask)) return false
  return sourceTask.id !== currentTaskId
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object ?? {}, key)
}

function buildCarryFallbackRecord({
  taskId,
  field,
  requestedSourceTaskId,
  resolvedSourceTaskId,
  skippedSourceTaskIds,
}) {
  if (resolvedSourceTaskId == null || resolvedSourceTaskId === requestedSourceTaskId) return null
  return {
    taskId,
    field,
    requestedSourceTaskId,
    resolvedSourceTaskId,
    skippedSourceTaskIds,
  }
}

export function resolveSavedCarrySource({
  tasks,
  taskId,
  carryFromId,
  carryField,
  readSavedState,
  hasSavedState,
}) {
  if (!canCarryTaskContent(tasks, carryFromId, taskId)) {
    return { saved: null, sourceTaskId: null, fallback: null }
  }

  const skippedSourceTaskIds = []
  const seen = new Set([taskId])
  let resolveId = carryFromId

  while (resolveId != null && !seen.has(resolveId)) {
    seen.add(resolveId)
    const sourceTask = findTaskById(tasks, resolveId)
    if (!sourceTask || !isCodeTask(sourceTask)) break

    const saved = readSavedState(resolveId)
    if (hasSavedState(saved)) {
      return {
        saved,
        sourceTaskId: resolveId,
        fallback: buildCarryFallbackRecord({
          taskId,
          field: carryField,
          requestedSourceTaskId: carryFromId,
          resolvedSourceTaskId: resolveId,
          skippedSourceTaskIds,
        }),
      }
    }

    skippedSourceTaskIds.push(resolveId)
    resolveId = sourceTask[carryField] ?? null
  }

  return { saved: null, sourceTaskId: null, fallback: null }
}

function notifyCarryFallback(onCarryFallback, fallback) {
  if (fallback) onCarryFallback?.(fallback)
}

// Cross-lesson carry (src/shared/roster/crossLessonCarry.js): `crossLesson` is the loading
// task's { state, work } from useCrossLessonCarry, or null. 'own' restores the student's own
// save for the task in any phase (it began as the carried work); 'found' starts from the
// carried work; every other state uses the usual starter path.
function crossLessonState(crossLesson) {
  return crossLesson?.state ?? null
}

export function selectPythonTaskCode({
  tasks,
  task,
  taskId,
  phase,
  readSavedCode,
  onCarryFallback,
  crossLesson = null,
  // The own save wins in any phase (a reload from "Python fell asleep", src/app/pythonReload.js).
  restoreOwn = false,
  // A live revisit: these tasks' saves first (the newest code's, then its own; codeTrailFor).
  revisitFrom = [],
}) {
  const crossState = crossLessonState(crossLesson)
  const ownFirst = phase === 'solo' || crossState === 'own' || restoreOwn
  for (const id of [...revisitFrom, ownFirst ? taskId : null]) {
    const saved = id == null ? null : readSavedCode(id)
    if (saved != null) return saved.code ?? ''
  }
  if (crossState === 'found' && typeof crossLesson.work?.code === 'string') {
    return crossLesson.work.code
  }

  let initial = getStarterStage(task)?.stage?.code ?? task.starterCode ?? ''
  const carried = resolveSavedCarrySource({
    tasks,
    taskId,
    carryFromId: task.carryCodeFrom,
    carryField: 'carryCodeFrom',
    readSavedState: readSavedCode,
    hasSavedState: (saved) => saved != null && hasOwn(saved, 'code'),
  })
  if (carried.saved != null) {
    initial = carried.saved.code ?? ''
    notifyCarryFallback(onCarryFallback, carried.fallback)
  }
  return initial
}

// A code module's record extras (Arcade's design) on load: the own record's, unless the task
// carries code and workSlot.carryMeta merges them with the extras of the source the code carries
// from (selectPythonTaskCode's fallback); `chain` is the task and those up its carry chain. A live
// revisit's record ({ taskId, meta }) comes as saved, so a deleted sprite stays deleted, unless
// this task carries from its task (up the chain): then it merges as that carry would.
export function selectTaskMeta({ tasks, task, taskId, workSlot, own, readStored, revisit = null }) {
  const chain = []
  for (let t = task; t && !chain.includes(t); t = findTaskById(tasks, t.carryCodeFrom ?? null))
    chain.push(t)
  const viaCarry = chain.slice(1).some((t) => `${t.id}` === `${revisit?.taskId}`)
  if (revisit && !(viaCarry && workSlot.carryMeta)) return revisit.meta ?? {}
  if (revisit) return workSlot.carryMeta({ chain, own: null, carried: revisit.meta ?? null })
  if (!workSlot.carryMeta || task.carryCodeFrom == null) return own?.meta ?? {}
  const carried = resolveSavedCarrySource({
    tasks,
    taskId,
    carryFromId: task.carryCodeFrom,
    carryField: 'carryCodeFrom',
    readSavedState: readStored,
    hasSavedState: (saved) => saved?.work !== undefined,
  })
  return workSlot.carryMeta({ chain, own: own?.meta ?? null, carried: carried.saved?.meta ?? null })
}

export function selectHtmlTaskFiles({
  tasks,
  task,
  taskId,
  phase,
  readSavedFile,
  onCarryFallback,
  crossLesson = null,
  restoreOwn = false, // both as selectPythonTaskCode, per starter file
  revisitFrom = [],
}) {
  const fileFallbacks = []
  const crossState = crossLessonState(crossLesson)
  const ownFirst = phase === 'solo' || crossState === 'own' || restoreOwn
  const ownIds = [...revisitFrom, ownFirst ? taskId : null]
  const starterFiles = getStarterStage(task)?.stage?.files ?? task.starterFiles ?? []
  const files = starterFiles.map((file) => {
    for (const id of ownIds) {
      const ownSaved = id == null ? null : readSavedFile(id, file.name)
      if (ownSaved != null) return { ...file, content: ownSaved }
    }
    // Each starter file by name, like in-lesson carry; a file the earlier lesson didn't have
    // keeps its starter content, and files not in this task's starter stay hidden.
    if (crossState === 'found' && Array.isArray(crossLesson.work?.files)) {
      const carried = crossLesson.work.files.find((item) => item?.name === file.name)
      return carried ? { ...file, content: String(carried.content ?? '') } : { ...file }
    }

    let content = file.content
    const carried = resolveSavedCarrySource({
      tasks,
      taskId,
      carryFromId: task.carryCodeFrom,
      carryField: 'carryCodeFrom',
      readSavedState: (sourceTaskId) => readSavedFile(sourceTaskId, file.name),
      hasSavedState: (saved) => saved != null,
    })
    if (carried.saved != null) {
      content = carried.saved
      if (carried.fallback) {
        fileFallbacks.push({ filename: file.name, ...carried.fallback })
      }
    }
    return { ...file, content }
  })

  // Files a stage or the solution added, only if named: else it may be from before a Reset.
  const stages = ownIds
    .map((id) => findTaskById(tasks, id))
    .flatMap((from) => [...(from?.codeStages ?? []), { files: from?.completeFiles }])
  for (const file of stages.flatMap((stage) => stage.files ?? [])) {
    if (files.some((own) => own.name === file.name)) continue
    if (!files.some((own) => own.content?.includes(file.name))) continue
    const saved = ownIds.map((id) => id && readSavedFile(id, file.name)).find((s) => s != null)
    if (saved != null) files.push({ ...file, content: saved })
  }

  if (fileFallbacks.length > 0) {
    const resolvedSourceIds = [
      ...new Set(fileFallbacks.map((fallback) => fallback.resolvedSourceTaskId)),
    ]
    const skippedIds = [
      ...new Set(fileFallbacks.flatMap((fallback) => fallback.skippedSourceTaskIds ?? [])),
    ]
    onCarryFallback?.({
      taskId,
      field: 'carryCodeFrom',
      requestedSourceTaskId: task.carryCodeFrom,
      resolvedSourceTaskId: resolvedSourceIds.length === 1 ? resolvedSourceIds[0] : null,
      skippedSourceTaskIds: skippedIds,
      files: fileFallbacks.map(
        ({ filename, requestedSourceTaskId, resolvedSourceTaskId, skippedSourceTaskIds }) => ({
          filename,
          requestedSourceTaskId,
          resolvedSourceTaskId,
          skippedSourceTaskIds,
        })
      ),
    })
  }

  return files
}

export function selectScratchInitialProject({
  tasks = null,
  task,
  taskId,
  readSavedCode,
  onCarryFallback,
  crossLesson = null,
}) {
  const saved = readSavedCode(taskId)
  if (saved != null && hasOwn(saved, 'state')) return saved.state ?? null
  const crossScratchState = crossLesson?.work?.scratchState
  if (crossLessonState(crossLesson) === 'found' && crossScratchState)
    return dropChildActions(crossScratchState)

  let initialProject = null
  if (!tasks && task?.carryBlocksFrom) {
    const carried = readSavedCode(task.carryBlocksFrom)
    if (carried != null && hasOwn(carried, 'state')) initialProject = carried.state ?? null
  } else {
    const carried = resolveSavedCarrySource({
      tasks,
      taskId,
      carryFromId: task?.carryBlocksFrom,
      carryField: 'carryBlocksFrom',
      readSavedState: readSavedCode,
      hasSavedState: (state) => state != null && hasOwn(state, 'state'),
    })
    if (carried.saved != null) {
      initialProject = carried.saved.state ?? null
      notifyCarryFallback(onCarryFallback, carried.fallback)
    }
  }
  if (!initialProject)
    initialProject = getStarterStage(task)?.stage?.blocks ?? task?.starterBlocks ?? null
  return initialProject
}

export function selectScratchToolboxSnippets({ task, activeStageIndex = null, disabled = false }) {
  if (disabled || !task) return { predefinedBlocks: null, prebuiltStacks: null }
  const activeStage =
    activeStageIndex != null ? task.codeStages?.[activeStageIndex] : getStarterStage(task)?.stage
  const predefinedBlocks = [
    ...(task.predefinedBlocks ?? []),
    ...(activeStage?.predefinedBlocks ?? []),
  ]
  const prebuiltStacks = [...(task.prebuiltStacks ?? []), ...(activeStage?.prebuiltStacks ?? [])]
  return {
    predefinedBlocks: predefinedBlocks.length ? predefinedBlocks : null,
    prebuiltStacks: prebuiltStacks.length ? prebuiltStacks : null,
  }
}

// ─── Teacher remote reset ───────────────────────────────────────────────────

/**
 * Resolves what a remote-reset action ('starter', 'complete' or 'stage_<n>') puts in front of
 * the student, in the shape its workspace holds (each module's `lifecycle.resetTarget`):
 *   python / arcade / turtle   { code }
 *   html              { files, entryFile }
 *   scratch           { blocks, stageIndex }   stageIndex is the stage to make active
 *   filesystem        { fs }
 *   desktop           { desktop }
 *   electronics       { circuit }
 * ('reveal_stage_<n>' reveals a stage instead, handled separately.) Null for an unknown lesson
 * type. Pure: the caller applies the result.
 */
export function resolveRemoteResetTarget(task, action, lessonType, defaults = {}) {
  if (!task || !action) return null
  const definition = getModuleDefinition(lessonType)
  return definition ? definition.lifecycle.resetTarget(task, action, defaults) : null
}
