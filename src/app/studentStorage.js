import { sideQuestStorageTaskId } from '../shared/sideQuests.js'

export const studentTaskStorageKey = (lessonId, taskId, anonymousId) =>
  `headstart_${lessonId}_${taskId}_${anonymousId}`

export const studentFileStorageKey = (lessonId, taskId, filename, anonymousId) =>
  `headstart_${lessonId}_${taskId}_${filename}_${anonymousId}`

// Personal sandbox uses a fixed "personalsandbox" pseudo-task-id so the key format stays consistent
const PERSONAL_SANDBOX_KEY = 'personalsandbox'

export const personalSandboxStorageKey = (lessonId, anonymousId, moduleId = null) =>
  studentTaskStorageKey(
    lessonId,
    moduleId ? `module_${moduleId}_sandbox` : PERSONAL_SANDBOX_KEY,
    anonymousId
  )

const personalSandboxFileStorageKey = (lessonId, filename, anonymousId, moduleId = null) =>
  studentFileStorageKey(
    lessonId,
    moduleId ? `module_${moduleId}_sandbox` : PERSONAL_SANDBOX_KEY,
    filename,
    anonymousId
  )

// Corrupted localStorage (partial write, manual edit) shouldn't crash the reader -
// self-heal by dropping the bad key, matching useIdentity.js's pattern.
function safeParse(key) {
  const raw = localStorage.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    localStorage.removeItem(key)
    return null
  }
}

// The copies for "Bring back my last code" (lastClassCode.js) are extras: when storage is full they
// go, every lesson's, so that the child's work still saves.
export function setItemMakingRoom(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    for (const other of Object.keys(localStorage))
      if (other.includes('_lastclass_')) localStorage.removeItem(other)
    localStorage.setItem(key, value)
  }
}

export function loadSavedCode(lessonId, taskId, anonymousId) {
  return safeParse(studentTaskStorageKey(lessonId, taskId, anonymousId))
}

export function saveCode(lessonId, taskId, anonymousId, data) {
  setItemMakingRoom(studentTaskStorageKey(lessonId, taskId, anonymousId), JSON.stringify(data))
}

export function loadSavedFile(lessonId, taskId, filename, anonymousId) {
  return safeParse(studentFileStorageKey(lessonId, taskId, filename, anonymousId))?.content ?? null
}

export function saveFile(lessonId, taskId, filename, anonymousId, content) {
  saveFileRecord(lessonId, taskId, filename, anonymousId, { content })
}

// Raw per-file records (the `{ content }` object itself), for the module storage adapters
// (src/modules/moduleContract.js perFileStorage) used by createStudentPersistence's
// saveWork / readWork. Task records need no extra pair: loadSavedCode / saveCode are raw.
export function loadSavedFileRecord(lessonId, taskId, filename, anonymousId) {
  return safeParse(studentFileStorageKey(lessonId, taskId, filename, anonymousId))
}

export function saveFileRecord(lessonId, taskId, filename, anonymousId, record) {
  setItemMakingRoom(
    studentFileStorageKey(lessonId, taskId, filename, anonymousId),
    JSON.stringify(record)
  )
}

export function loadPersonalSandboxCode(lessonId, anonymousId, moduleId = null) {
  return safeParse(personalSandboxStorageKey(lessonId, anonymousId, moduleId))
}

export function savePersonalSandboxCode(lessonId, anonymousId, data, moduleId = null) {
  setItemMakingRoom(
    personalSandboxStorageKey(lessonId, anonymousId, moduleId),
    JSON.stringify(data)
  )
}

export function savePersonalSandboxFile(lessonId, filename, anonymousId, content, moduleId = null) {
  savePersonalSandboxFileRecord(lessonId, filename, anonymousId, { content }, moduleId)
}

// Raw personal-sandbox per-file records (see loadSavedFileRecord).
export function loadPersonalSandboxFileRecord(lessonId, filename, anonymousId, moduleId = null) {
  return safeParse(personalSandboxFileStorageKey(lessonId, filename, anonymousId, moduleId))
}

export function savePersonalSandboxFileRecord(
  lessonId,
  filename,
  anonymousId,
  record,
  moduleId = null
) {
  setItemMakingRoom(
    personalSandboxFileStorageKey(lessonId, filename, anonymousId, moduleId),
    JSON.stringify(record)
  )
}

export function savePersonalSandboxFs(lessonId, anonymousId, fs, moduleId = null) {
  setItemMakingRoom(
    personalSandboxStorageKey(lessonId, anonymousId, moduleId),
    JSON.stringify({ fs })
  )
}

export function loadSavedFs(lessonId, taskId, anonymousId) {
  return safeParse(studentTaskStorageKey(lessonId, taskId, anonymousId))?.fs ?? null
}

export function saveFsState(lessonId, taskId, anonymousId, fs) {
  setItemMakingRoom(studentTaskStorageKey(lessonId, taskId, anonymousId), JSON.stringify({ fs }))
}

export function loadPersonalSandboxDesktop(lessonId, anonymousId, moduleId = null) {
  return safeParse(personalSandboxStorageKey(lessonId, anonymousId, moduleId))?.desktop ?? null
}

export function savePersonalSandboxDesktop(lessonId, anonymousId, desktop, moduleId = null) {
  setItemMakingRoom(
    personalSandboxStorageKey(lessonId, anonymousId, moduleId),
    JSON.stringify({ desktop })
  )
}

export function loadSavedDesktop(lessonId, taskId, anonymousId) {
  return safeParse(studentTaskStorageKey(lessonId, taskId, anonymousId))?.desktop ?? null
}

export function saveDesktopState(lessonId, taskId, anonymousId, desktop) {
  setItemMakingRoom(
    studentTaskStorageKey(lessonId, taskId, anonymousId),
    JSON.stringify({ desktop })
  )
}

// ── Side-quests ───────────────────────────────────────────────────────────────
// A side-quest's own work (src/shared/sideQuests.js) under a `{taskId}_sidequest_{n}` pseudo
// task id, so the key format stays the task one and never collides with the task's saved work:
// `{ code }` (python, turtle) or `{ files: [{ name, content }], activeFile }` (html).

export const sideQuestStorageKey = (lessonId, taskId, index, anonymousId) =>
  studentTaskStorageKey(lessonId, sideQuestStorageTaskId(taskId, index), anonymousId)

export function loadSideQuestWork(lessonId, taskId, index, anonymousId) {
  try {
    return safeParse(sideQuestStorageKey(lessonId, taskId, index, anonymousId))
  } catch {
    return null
  }
}

export function saveSideQuestWork(lessonId, taskId, index, anonymousId, record) {
  try {
    setItemMakingRoom(
      sideQuestStorageKey(lessonId, taskId, index, anonymousId),
      JSON.stringify(record)
    )
  } catch {
    // Storage full or blocked: the side-quest still works for this visit.
  }
}

// The bonus quest card (SideQuestOfferCard) was offered on this task: `{ at }`, written once
// when it shows, so a reload never offers it again. Best-effort only: the card also remembers
// in memory, and a blocked storage just means it might show once more after a reload.
export const sideQuestOfferStorageKey = (lessonId, taskId, anonymousId) =>
  studentTaskStorageKey(lessonId, `${taskId}_sidequest_offered`, anonymousId)

export function loadSideQuestOffered(lessonId, taskId, anonymousId) {
  try {
    return safeParse(sideQuestOfferStorageKey(lessonId, taskId, anonymousId)) != null
  } catch {
    return false
  }
}

export function saveSideQuestOffered(lessonId, taskId, anonymousId) {
  try {
    setItemMakingRoom(
      sideQuestOfferStorageKey(lessonId, taskId, anonymousId),
      JSON.stringify({ at: Date.now() })
    )
  } catch {
    // Storage full or blocked: remembered in memory for this visit.
  }
}

// ── Layout tab preference ──────────────────────────────────────────────────────
// A device-level display preference (which compact-layout tab was last active),
// not lesson/task-specific, so the key is unscoped like `headstart_builder_current`.
export const layoutTabStorageKey = (surface) => `headstart_layout_${surface}`

export function loadLayoutTab(surface) {
  return localStorage.getItem(layoutTabStorageKey(surface))
}

export function saveLayoutTab(surface, tabId) {
  localStorage.setItem(layoutTabStorageKey(surface), tabId)
}

// ── Ephemeral (in-memory) storage ─────────────────────────────────────────────
// Backing store for teacher presentation and builder preview: work persists for
// the current page session only, so carry-through behaves like a real student
// session without reading or polluting the browser's localStorage. Values are
// JSON round-tripped to mirror localStorage semantics (no object aliasing).

const ephemeralStore = new Map()
const ephemeralTaskKeys = new Map() // `lesson|task` → its keys: they can't be told apart by prefix

export function clearEphemeralStorage() {
  ephemeralStore.clear()
  ephemeralTaskKeys.clear()
}

/** Forget one task's work (a recording's Restart task); every other task and the sandbox stay. */
export function clearEphemeralTask(lessonId, taskId) {
  const owner = `${lessonId}|${taskId}`
  ephemeralTaskKeys.get(owner)?.forEach((key) => ephemeralStore.delete(key))
  ephemeralTaskKeys.delete(owner)
}

const ephemeralGet = (key) => {
  const raw = ephemeralStore.get(key)
  return raw ? JSON.parse(raw) : null
}

const ephemeralSet = (key, data) => {
  ephemeralStore.set(key, JSON.stringify(data))
}

const ephemeralSetTask = (lessonId, taskId, key, data) => {
  const owner = `${lessonId}|${taskId}`
  if (!ephemeralTaskKeys.has(owner)) ephemeralTaskKeys.set(owner, new Set())
  ephemeralTaskKeys.get(owner).add(key)
  ephemeralSet(key, data)
}

export const ephemeralStorage = {
  loadSavedCode: (lessonId, taskId, anonymousId) =>
    ephemeralGet(studentTaskStorageKey(lessonId, taskId, anonymousId)),
  saveCode: (lessonId, taskId, anonymousId, data) =>
    ephemeralSetTask(lessonId, taskId, studentTaskStorageKey(lessonId, taskId, anonymousId), data),
  loadSavedFile: (lessonId, taskId, filename, anonymousId) =>
    ephemeralGet(studentFileStorageKey(lessonId, taskId, filename, anonymousId))?.content ?? null,
  saveFile: (lessonId, taskId, filename, anonymousId, content) =>
    ephemeralStorage.saveFileRecord(lessonId, taskId, filename, anonymousId, { content }),
  loadSavedFileRecord: (lessonId, taskId, filename, anonymousId) =>
    ephemeralGet(studentFileStorageKey(lessonId, taskId, filename, anonymousId)),
  saveFileRecord: (lessonId, taskId, filename, anonymousId, record) =>
    ephemeralSetTask(
      lessonId,
      taskId,
      studentFileStorageKey(lessonId, taskId, filename, anonymousId),
      record
    ),
  loadSavedFs: (lessonId, taskId, anonymousId) =>
    ephemeralGet(studentTaskStorageKey(lessonId, taskId, anonymousId))?.fs ?? null,
  saveFsState: (lessonId, taskId, anonymousId, fs) =>
    ephemeralStorage.saveCode(lessonId, taskId, anonymousId, { fs }),
  loadSavedDesktop: (lessonId, taskId, anonymousId) =>
    ephemeralGet(studentTaskStorageKey(lessonId, taskId, anonymousId))?.desktop ?? null,
  saveDesktopState: (lessonId, taskId, anonymousId, desktop) =>
    ephemeralStorage.saveCode(lessonId, taskId, anonymousId, { desktop }),
  // The personal sandbox of a recording (createStudentPersistence), named as its saved twins.
  loadPersonalSandboxCode: (lessonId, anonymousId, moduleId) =>
    ephemeralGet(personalSandboxStorageKey(lessonId, anonymousId, moduleId)),
  savePersonalSandboxCode: (lessonId, anonymousId, data, moduleId) =>
    ephemeralSet(personalSandboxStorageKey(lessonId, anonymousId, moduleId), data),
  savePersonalSandboxFs: (lessonId, anonymousId, fs, moduleId) =>
    ephemeralSet(personalSandboxStorageKey(lessonId, anonymousId, moduleId), { fs }),
  savePersonalSandboxDesktop: (lessonId, anonymousId, desktop, moduleId) =>
    ephemeralSet(personalSandboxStorageKey(lessonId, anonymousId, moduleId), { desktop }),
  loadPersonalSandboxFileRecord: (lessonId, filename, anonymousId, moduleId) =>
    ephemeralGet(personalSandboxFileStorageKey(lessonId, filename, anonymousId, moduleId)),
  savePersonalSandboxFileRecord: (lessonId, filename, anonymousId, record, moduleId) =>
    ephemeralSet(personalSandboxFileStorageKey(lessonId, filename, anonymousId, moduleId), record),
  savePersonalSandboxFile: (lessonId, filename, anonymousId, content, moduleId) =>
    ephemeralSet(personalSandboxFileStorageKey(lessonId, filename, anonymousId, moduleId), {
      content,
    }),
}

// In-progress tutor timing run (admin preview only), so a reload does not lose it.
// Keyed by lesson (and tutor uid), not by student: a tutor has no anonymousId in preview.
export const timingRunStorageKey = (lessonId, tutorUid) =>
  `headstart_timingrun_${lessonId}_${tutorUid}`

export function loadTimingRun(lessonId, tutorUid) {
  try {
    return safeParse(timingRunStorageKey(lessonId, tutorUid))
  } catch {
    return null
  }
}

export function saveTimingRun(lessonId, tutorUid, state) {
  try {
    localStorage.setItem(timingRunStorageKey(lessonId, tutorUid), JSON.stringify(state))
  } catch {
    // storage full or blocked: the run just will not survive a reload
  }
}

export function clearTimingRun(lessonId, tutorUid) {
  try {
    localStorage.removeItem(timingRunStorageKey(lessonId, tutorUid))
  } catch {
    // ignore
  }
}
