import { getTaskModuleType, isCodeTask } from '../shared/composedLesson'
import { getModuleDefinition, getModuleTypesWhere } from '../modules/definitions'
import { hasKitChooser } from './playgroundKits'
import * as store from './studentStorage'

// Lesson end -> playground carry (Ryan, 9 Dec 2026, sketch OK): "Keep playing with my code" puts
// the final code in an empty playground; one with the child's own work asks (`pick`). The link
// names the lesson save (?from=&task=&title=). Existing keys only. Playground work is never lost:
// before anything replaces it, it is kept under the playground's personal-sandbox key
// (module_<type>_sandbox), and never over a different backup already there (then nothing changes).
export const CARRY_LABEL = 'Keep playing with my code'
// Playground modules whose work is one code record (Python, Turtle, Arcade; not Scratch/Electronics).
const CARRY_TYPES = getModuleTypesWhere(
  (d) => d.meta.playground && d.workSlot?.kind === 'code' && d.storage?.layout === 'record'
)
const codeIn = (record) =>
  typeof record?.code === 'string' && record.code.trim() ? record.code : null
// Compares records by content (code trimmed, object keys in order), e.g. an Arcade design.
const sameWork = (a, b) => !!a && !!b && keyOf(a) === keyOf(b)
const keyOf = (record) =>
  JSON.stringify({ ...record, code: String(record.code ?? '').trim() }, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort())
      : v
  )

// A task record as its personal-sandbox record (storage.toSandboxRecord, as
// savePersonalSandboxSnapshot writes it); extras the record lacks come from `base`.
function asSandbox(type, record, base = {}) {
  const storage = getModuleDefinition(type).storage
  const parsed = storage.fromTaskRecord(record)
  return parsed && storage.toSandboxRecord(parsed.work ?? '', { ...base, ...parsed.meta })
}

// The playground's one task slot (Python's Blank kit id is `__playground__python` too).
function slotFor(type, anonymousId) {
  const task = getModuleDefinition(type).lifecycle.playgroundTask()
  const args = [`__playground__${type}`, task.id, anonymousId]
  const starter = getModuleDefinition(type).storage.toSandboxRecord(task.starterCode ?? '', task)
  const record = store.loadSavedCode(...args)
  return { args, type, anonymousId, record, own: asSandbox(type, record, starter), starter }
}

// The child's own playground work (code and extras such as Arcade's design): not the starter, not
// this lesson's code already. Null when the playground has none.
function ownWork(slot, lesson) {
  const { own, starter, type } = slot
  return own && !sameWork(own, starter) && !sameWork(own, asSandbox(type, lesson, starter))
    ? own
    : null
}

// Can `own` be kept? Only into an empty backup, or one holding the same work.
function backupFree({ args, anonymousId, type }, own) {
  const backup = store.loadPersonalSandboxCode(args[0], anonymousId, type)
  return !own || !backup || sameWork(backup, own)
}

// The lesson save as the playground keeps it: the run cleared (Arcade's design rides along).
function lessonRecord(lessonId, taskId, anonymousId) {
  const saved = taskId == null ? null : store.loadSavedCode(lessonId, taskId, anonymousId)
  return codeIn(saved) ? { ...saved, output: '', runStatus: null } : null
}

// The carry, or null (no saved code: the old Open Playground). The playground is the module of
// the last code task in `tasks`. The final code is the newest (a live lesson's last-edited task,
// `newestTaskIdFor`, useStudentCodeState's in-memory code trail, so not after a reload), else the
// save of the last code task of that module, walking back to the furthest reached.
export function lessonEndCarry({ lesson, lessonId, anonymousId, tasks, newestTaskIdFor }) {
  const code = tasks.filter(isCodeTask)
  const type = code.length ? getTaskModuleType(lesson, code[code.length - 1]) : null
  if (!CARRY_TYPES.includes(type) || !anonymousId) return null
  const ids = code.filter((t) => getTaskModuleType(lesson, t) === type).map((t) => t.id)
  const task = [newestTaskIdFor?.(type), ...[...ids].reverse()].find(
    (id) => ids.some((i) => String(i) === String(id)) && lessonRecord(lessonId, id, anonymousId)
  )
  if (task == null) return null
  const pick = !!ownWork(slotFor(type, anonymousId), lessonRecord(lessonId, task, anonymousId))
  const kit = hasKitChooser(type) ? 'kit=blank&' : ''
  const query = new URLSearchParams({ from: lessonId, task, title: lesson.title ?? '' })
  const path = `#/playground/${type}?${kit}${query}${pick ? '&pick=1' : ''}`
  return { label: CARRY_LABEL, from: lessonId, task, pick, type, path }
}

export function openLessonEndPlayground(carry, type, anonymousId) {
  if (carry && !carry.pick) applyPlaygroundCarry(carry, anonymousId, 'lesson')
  window.location.hash = carry?.path ?? `#/playground/${type}`
}

// The carry a playground link names; arrivalState then checks it against what is saved.
export function readPlaygroundCarry(params, type) {
  const [from, task, title] = ['from', 'task', 'title'].map((key) => params.get(key))
  if (!from || !task || !CARRY_TYPES.includes(type)) return null
  return { from, task, title, pick: params.has('pick'), type }
}

// What the playground's banner offers on arrival: 'carried' (the lesson code is in the playground:
// Start empty instead), 'pick' (the child's own work is there: Use lesson code / Keep my
// playground), 'blocked' (the backup already holds other work: Keep my playground only), or null
// (no banner: a hand-made or stale link, or nothing to choose).
export function arrivalState(carry, anonymousId) {
  const lesson = carry && lessonRecord(carry.from, carry.task, anonymousId)
  if (!lesson) return null
  const slot = slotFor(carry.type, anonymousId)
  if (!carry.pick)
    return sameWork(slot.own, asSandbox(carry.type, lesson, slot.starter)) ? 'carried' : null
  const own = ownWork(slot, lesson)
  return !own ? null : backupFree(slot, own) ? 'pick' : 'blocked'
}

// 'lesson' puts the lesson code in the playground, 'empty' clears it to the playground's starter.
// The child's own work is kept first; returns 'kept' or 'applied', 'blocked' when it can't be kept
// (nothing changes), or null for a link with no lesson code (nothing changes).
export function applyPlaygroundCarry({ from, task, type }, anonymousId, choice) {
  const lesson = lessonRecord(from, task, anonymousId)
  if (!lesson) return null
  const slot = slotFor(type, anonymousId)
  const own = ownWork(slot, lesson)
  if (!backupFree(slot, own)) return 'blocked'
  if (own && !store.savePersonalSandboxCode(slot.args[0], anonymousId, own, type)) {
    store.forgetUnsaved(store.personalSandboxStorageKey(slot.args[0], anonymousId, type))
    return 'blocked'
  }
  if (choice === 'empty') store.removeStored(store.studentTaskStorageKey(...slot.args))
  else store.saveCode(...slot.args, lesson)
  return own ? 'kept' : 'applied'
}
