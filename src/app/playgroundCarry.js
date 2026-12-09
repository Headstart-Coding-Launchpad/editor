import { getTaskModuleType, isCodeTask } from '../shared/composedLesson'
import { getModuleDefinition, getModuleTypesWhere } from '../modules/definitions'
import { hasKitChooser } from './playgroundKits'
import * as store from './studentStorage'

// Lesson end -> playground carry (Ryan, 9 Dec 2026, sketch OK): "Keep playing with my code" puts
// the final code in an empty playground; one with the child's own work asks (`pick`). The link
// names the lesson save (?from=&task=&title=). Existing keys only; playground work is kept under
// its personal-sandbox key (module_<type>_sandbox) before anything replaces it.
export const CARRY_LABEL = 'Keep playing with my code'
// Playground modules whose work is one code record (Python, Turtle, Arcade; not Scratch/Electronics).
const CARRY_TYPES = getModuleTypesWhere(
  (d) => d.meta.playground && d.workSlot?.kind === 'code' && d.storage?.layout === 'record'
)
const codeIn = (record) =>
  typeof record?.code === 'string' && record.code.trim() ? record.code : null

// The playground's one task slot (Python's Blank kit id is `__playground__python` too).
function slotFor(type, anonymousId) {
  const task = getModuleDefinition(type).lifecycle.playgroundTask()
  const args = [`__playground__${type}`, task.id, anonymousId]
  return { args, starter: task.starterCode ?? '', record: store.loadSavedCode(...args) }
}
// The child's own playground work: not blank, not the starter, not this lesson's code already.
const ownWork = ({ record, starter }, lessonCode) =>
  ![null, starter, lessonCode].includes(codeIn(record)) ? record : null
// The lesson save as the playground keeps it: the run cleared (Arcade's design rides along).
function lessonRecord(lessonId, taskId, anonymousId) {
  const saved = store.loadSavedCode(lessonId, taskId, anonymousId)
  return codeIn(saved) ? { ...saved, output: '', runStatus: null } : null
}

// The carry, or null (no saved code: the old Open Playground). The final code is the newest (a
// live lesson's last-edited task, useStudentCodeState's code trail), else the save of the last
// code task of `type`, walking back to the furthest reached.
export function lessonEndCarry({ lesson, lessonId, anonymousId, type, tasks, newestTaskId }) {
  if (!CARRY_TYPES.includes(type) || !anonymousId) return null
  const ids = tasks.filter((t) => isCodeTask(t) && getTaskModuleType(lesson, t) === type)
  const task = [newestTaskId, ...ids.map((t) => t.id).reverse()].find(
    (id) => ids.some((t) => String(t.id) === String(id)) && lessonRecord(lessonId, id, anonymousId)
  )
  if (task == null) return null
  const pick = !!ownWork(slotFor(type, anonymousId), lessonRecord(lessonId, task, anonymousId).code)
  const kit = hasKitChooser(type) ? 'kit=blank&' : ''
  const query = new URLSearchParams({ from: lessonId, task, title: lesson.title ?? '' })
  const path = `#/playground/${type}?${kit}${query}${pick ? '&pick=1' : ''}`
  return { label: CARRY_LABEL, from: lessonId, task, pick, type, path }
}

export function openLessonEndPlayground(carry, type, anonymousId) {
  if (carry && !carry.pick) applyPlaygroundCarry(carry, anonymousId, 'lesson')
  window.location.hash = carry?.path ?? `#/playground/${type}`
}

export function readPlaygroundCarry(params, type) {
  const [from, task, title] = ['from', 'task', 'title'].map((key) => params.get(key))
  if (!from || !CARRY_TYPES.includes(type)) return null
  return { from, task, title, pick: params.has('pick'), type }
}

// 'lesson' puts the lesson code in the playground, 'empty' clears it to the playground's starter;
// either way the child's own playground work is kept first (ownWork).
export function applyPlaygroundCarry({ from, task, type }, anonymousId, choice) {
  const [lesson, slot] = [lessonRecord(from, task, anonymousId), slotFor(type, anonymousId)]
  const own = ownWork(slot, codeIn(lesson))
  if (own) store.savePersonalSandboxCode(slot.args[0], anonymousId, own, type)
  if (choice === 'empty') localStorage.removeItem(store.studentTaskStorageKey(...slot.args))
  else if (lesson) store.saveCode(...slot.args, lesson)
}
