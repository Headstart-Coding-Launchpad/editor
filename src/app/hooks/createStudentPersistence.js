import * as browserStorage from '../studentStorage'
import { getModuleDefinition } from '../../modules/definitions.js'

/**
 * Handles the conditional "sandbox vs. normal task" branching for all
 * student localStorage saves. Pass inPersonalSandboxRef so each helper
 * reads the live value at call time (avoids stale closures).
 *
 * In teacher presentation and builder preview, task saves and reads are routed
 * to an in-memory ephemeral store instead of localStorage, so carry-through
 * works while presenting/previewing without polluting real student storage.
 * Personal sandbox saves are skipped entirely in those modes (sandbox reads
 * elsewhere go straight to localStorage, so writing ephemerally would desync).
 *
 * Generic API (module contract v2): saveWork / readWork / saveSandboxWork / readSandboxWork take
 * a module type and the module's work, and map it onto today's record shapes through that
 * module's `storage` adapter (src/modules/moduleContract.js). The per-type named functions
 * below remain for existing callers; both share the same routing.
 */
export function createStudentPersistence({
  lessonId,
  teacherPresentation,
  previewMode,
  inPersonalSandboxRef,
  sandboxModuleId = null,
  memorySandbox = false, // a recording's: this browser's saved sandbox is neither read nor written
  leftRef = null, // set once a recorded view has gone (useCleanPreviewStore): it saves nothing more
  tutorSlotRef = null, // set while the screen may hold tutor-sandbox work: no task saves
}) {
  const sandbox = memorySandbox ? browserStorage.ephemeralStorage : browserStorage
  const skipSandbox = (teacherPresentation || previewMode) && !memorySandbox
  const saveSandboxCode = (actorId, data) =>
    sandboxModuleId
      ? sandbox.savePersonalSandboxCode(lessonId, actorId, data, sandboxModuleId)
      : sandbox.savePersonalSandboxCode(lessonId, actorId, data)
  const saveSandboxFile = (filename, actorId, content) =>
    sandboxModuleId
      ? sandbox.savePersonalSandboxFile(lessonId, filename, actorId, content, sandboxModuleId)
      : sandbox.savePersonalSandboxFile(lessonId, filename, actorId, content)
  const saveSandboxFs = (actorId, fs) =>
    sandboxModuleId
      ? sandbox.savePersonalSandboxFs(lessonId, actorId, fs, sandboxModuleId)
      : sandbox.savePersonalSandboxFs(lessonId, actorId, fs)
  const saveSandboxDesktop = (actorId, desktop) =>
    sandboxModuleId
      ? sandbox.savePersonalSandboxDesktop(lessonId, actorId, desktop, sandboxModuleId)
      : sandbox.savePersonalSandboxDesktop(lessonId, actorId, desktop)
  const saveSandboxRecord = (actorId, record) =>
    sandboxModuleId
      ? sandbox.savePersonalSandboxCode(lessonId, actorId, record, sandboxModuleId)
      : sandbox.savePersonalSandboxCode(lessonId, actorId, record)
  const saveSandboxFileRecord = (filename, actorId, record) =>
    sandboxModuleId
      ? sandbox.savePersonalSandboxFileRecord(lessonId, filename, actorId, record, sandboxModuleId)
      : sandbox.savePersonalSandboxFileRecord(lessonId, filename, actorId, record)
  const ephemeral = teacherPresentation || previewMode

  // The one routing rule for every save: personal sandbox (skipped while presenting or
  // previewing), else the in-memory store while presenting or previewing, else localStorage.
  function routeSave({ toSandbox, toEphemeral, toLocalStorage }) {
    if (leftRef?.current) return
    if (inPersonalSandboxRef.current) {
      if (skipSandbox) return
      toSandbox()
    } else if (!tutorSlotRef?.current) {
      ;(ephemeral ? toEphemeral : toLocalStorage)()
    }
  }

  function savePythonCode(actorId, taskId, data) {
    routeSave({
      toSandbox: () => saveSandboxCode(actorId, { code: data.code }),
      toEphemeral: () => browserStorage.ephemeralStorage.saveCode(lessonId, taskId, actorId, data),
      toLocalStorage: () => browserStorage.saveCode(lessonId, taskId, actorId, data),
    })
  }

  function saveHtmlFile(actorId, taskId, filename, content) {
    routeSave({
      toSandbox: () => saveSandboxFile(filename, actorId, content),
      toEphemeral: () =>
        browserStorage.ephemeralStorage.saveFile(lessonId, taskId, filename, actorId, content),
      toLocalStorage: () => browserStorage.saveFile(lessonId, taskId, filename, actorId, content),
    })
  }

  function saveHtmlFiles(actorId, taskId, files) {
    files.forEach((f) => saveHtmlFile(actorId, taskId, f.name, f.content))
  }

  function saveScratch(actorId, taskId, workspaceStates) {
    routeSave({
      toSandbox: () => saveSandboxCode(actorId, { state: workspaceStates }),
      toEphemeral: () =>
        browserStorage.ephemeralStorage.saveCode(lessonId, taskId, actorId, {
          state: workspaceStates,
        }),
      toLocalStorage: () =>
        browserStorage.saveCode(lessonId, taskId, actorId, { state: workspaceStates }),
    })
  }

  function saveFs(actorId, taskId, newFs) {
    routeSave({
      toSandbox: () => saveSandboxFs(actorId, newFs),
      toEphemeral: () =>
        browserStorage.ephemeralStorage.saveFsState(lessonId, taskId, actorId, newFs),
      toLocalStorage: () => browserStorage.saveFsState(lessonId, taskId, actorId, newFs),
    })
  }

  function saveDesktop(actorId, taskId, newDesktop) {
    routeSave({
      toSandbox: () => saveSandboxDesktop(actorId, newDesktop),
      toEphemeral: () =>
        browserStorage.ephemeralStorage.saveDesktopState(lessonId, taskId, actorId, newDesktop),
      toLocalStorage: () => browserStorage.saveDesktopState(lessonId, taskId, actorId, newDesktop),
    })
  }

  // Task-save readers matching the write routing above, so carry-through and
  // own-saved restore see what was written in the current mode.
  function readSavedCode(actorId, taskId) {
    return ephemeral
      ? browserStorage.ephemeralStorage.loadSavedCode(lessonId, taskId, actorId)
      : browserStorage.loadSavedCode(lessonId, taskId, actorId)
  }

  function readSavedFile(actorId, taskId, filename) {
    return ephemeral
      ? browserStorage.ephemeralStorage.loadSavedFile(lessonId, taskId, filename, actorId)
      : browserStorage.loadSavedFile(lessonId, taskId, filename, actorId)
  }

  function readSavedFs(actorId, taskId) {
    return ephemeral
      ? browserStorage.ephemeralStorage.loadSavedFs(lessonId, taskId, actorId)
      : browserStorage.loadSavedFs(lessonId, taskId, actorId)
  }

  function readSavedDesktop(actorId, taskId) {
    return ephemeral
      ? browserStorage.ephemeralStorage.loadSavedDesktop(lessonId, taskId, actorId)
      : browserStorage.loadSavedDesktop(lessonId, taskId, actorId)
  }

  // ── Generic, adapter-driven API ─────────────────────────────────────────────
  // `work` is the module's own value (a code string, Scratch workspace states, an fs tree, a
  // desktop state, or — for per-file modules such as html — an array of `{ name, content }`
  // files). `meta` carries the extra record fields the module's adapter knows (python/turtle
  // `output` / `runStatus`, arcade also `arcadeDesign`); fields not in `meta` are not written.

  function storageFor(type) {
    const storage = getModuleDefinition(type)?.storage
    if (!storage) throw new Error(`No storage adapter for module type "${type}"`)
    return storage
  }

  // Task save, routed like the named savers (personal sandbox → sandbox record).
  function saveWork(type, actorId, taskId, work, meta = {}) {
    const storage = storageFor(type)
    if (storage.layout === 'perFile') {
      for (const file of work ?? []) {
        const taskRecord = storage.toTaskRecord(file.content, meta)
        routeSave({
          toSandbox: () =>
            saveSandboxFileRecord(file.name, actorId, storage.toSandboxRecord(file.content, meta)),
          toEphemeral: () =>
            browserStorage.ephemeralStorage.saveFileRecord(
              lessonId,
              taskId,
              file.name,
              actorId,
              taskRecord
            ),
          toLocalStorage: () =>
            browserStorage.saveFileRecord(lessonId, taskId, file.name, actorId, taskRecord),
        })
      }
      return
    }
    const taskRecord = storage.toTaskRecord(work, meta)
    routeSave({
      toSandbox: () => saveSandboxRecord(actorId, storage.toSandboxRecord(work, meta)),
      toEphemeral: () =>
        browserStorage.ephemeralStorage.saveCode(lessonId, taskId, actorId, taskRecord),
      toLocalStorage: () => browserStorage.saveCode(lessonId, taskId, actorId, taskRecord),
    })
  }

  // The record the code editor, a run and a teacher edit write for a code-channel module:
  // `{ [workKey]: work, ...fields }`, the fields written as given (e.g. `output`, `runStatus`,
  // then the module's extras such as `arcadeDesign`) whatever the adapter's taskMeta, while the
  // personal sandbox keeps only the work. This is the shape savePythonCode always wrote (so an
  // edit saves electronics' output/runStatus, and an Arcade sandbox edit keeps only its code).
  function saveRunRecord(type, actorId, taskId, work, fields = {}) {
    const { workKey } = storageFor(type)
    const data = { [workKey]: work, ...fields }
    routeSave({
      toSandbox: () => saveSandboxRecord(actorId, { [workKey]: work }),
      toEphemeral: () => browserStorage.ephemeralStorage.saveCode(lessonId, taskId, actorId, data),
      toLocalStorage: () => browserStorage.saveCode(lessonId, taskId, actorId, data),
    })
  }

  // Task read, from the same store the saves above target. Returns `{ work, meta }` or null.
  // Per-file modules read one file at a time: pass `{ filename }`.
  function readWork(type, actorId, taskId, { filename } = {}) {
    const storage = storageFor(type)
    if (storage.layout === 'perFile') {
      if (filename == null) return null
      const record = ephemeral
        ? browserStorage.ephemeralStorage.loadSavedFileRecord(lessonId, taskId, filename, actorId)
        : browserStorage.loadSavedFileRecord(lessonId, taskId, filename, actorId)
      return storage.fromTaskRecord(record)
    }
    return storage.fromTaskRecord(readSavedCode(actorId, taskId))
  }

  // Personal-sandbox save regardless of inPersonalSandboxRef; skipped while presenting or
  // previewing, like every sandbox save.
  function saveSandboxWork(type, actorId, work, meta = {}) {
    if (skipSandbox) return
    const storage = storageFor(type)
    if (storage.layout === 'perFile') {
      for (const file of work ?? []) {
        saveSandboxFileRecord(file.name, actorId, storage.toSandboxRecord(file.content, meta))
      }
      return
    }
    saveSandboxRecord(actorId, storage.toSandboxRecord(work, meta))
  }

  // Personal-sandbox read: localStorage (see the note above), in memory for a recording.
  function readSandboxWork(type, actorId, { filename } = {}) {
    const storage = storageFor(type)
    const moduleArgs = sandboxModuleId ? [sandboxModuleId] : []
    if (storage.layout === 'perFile') {
      if (filename == null) return null
      return storage.fromSandboxRecord(
        sandbox.loadPersonalSandboxFileRecord(lessonId, filename, actorId, ...moduleArgs)
      )
    }
    return storage.fromSandboxRecord(
      sandbox.loadPersonalSandboxCode(lessonId, actorId, ...moduleArgs)
    )
  }

  return {
    saveWork,
    saveRunRecord,
    readWork,
    saveSandboxWork,
    readSandboxWork,
    sandbox,
    savePythonCode,
    saveHtmlFile,
    saveHtmlFiles,
    saveScratch,
    saveFs,
    saveDesktop,
    readSavedCode,
    readSavedFile,
    readSavedFs,
    readSavedDesktop,
  }
}
