import {
  saveCode,
  saveFile,
  saveFsState,
  saveDesktopState,
  loadSavedCode,
  loadSavedFile,
  loadSavedFs,
  loadSavedDesktop,
  savePersonalSandboxCode,
  savePersonalSandboxFile,
  savePersonalSandboxFs,
  savePersonalSandboxDesktop,
  loadSavedFileRecord,
  saveFileRecord,
  loadPersonalSandboxCode,
  loadPersonalSandboxFileRecord,
  savePersonalSandboxFileRecord,
  ephemeralStorage,
} from '../studentStorage'
import { getModuleDefinition } from '../../modules/definitions.js'
import { forgetOpened, sameContent } from '../liveCodeTrail'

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
 *
 * In a live class (src/app/liveCodeTrail.js) `codeTrail()` is told of every save of a task's work,
 * and a task still as it opened reads as that. `holdTaskSaves()`: the screen shows a tutor's
 * sandbox, whose work is never saved as the task's.
 */
export function createStudentPersistence({
  lessonId,
  teacherPresentation,
  previewMode,
  inPersonalSandboxRef,
  sandboxModuleId = null,
  codeTrail = () => null,
  holdTaskSaves = () => false,
}) {
  const saveSandboxCode = (actorId, data) =>
    sandboxModuleId
      ? savePersonalSandboxCode(lessonId, actorId, data, sandboxModuleId)
      : savePersonalSandboxCode(lessonId, actorId, data)
  const saveSandboxFile = (filename, actorId, content) =>
    sandboxModuleId
      ? savePersonalSandboxFile(lessonId, filename, actorId, content, sandboxModuleId)
      : savePersonalSandboxFile(lessonId, filename, actorId, content)
  const saveSandboxFs = (actorId, fs) =>
    sandboxModuleId
      ? savePersonalSandboxFs(lessonId, actorId, fs, sandboxModuleId)
      : savePersonalSandboxFs(lessonId, actorId, fs)
  const saveSandboxDesktop = (actorId, desktop) =>
    sandboxModuleId
      ? savePersonalSandboxDesktop(lessonId, actorId, desktop, sandboxModuleId)
      : savePersonalSandboxDesktop(lessonId, actorId, desktop)
  const saveSandboxRecord = (actorId, record) =>
    sandboxModuleId
      ? savePersonalSandboxCode(lessonId, actorId, record, sandboxModuleId)
      : savePersonalSandboxCode(lessonId, actorId, record)
  const saveSandboxFileRecord = (filename, actorId, record) =>
    sandboxModuleId
      ? savePersonalSandboxFileRecord(lessonId, filename, actorId, record, sandboxModuleId)
      : savePersonalSandboxFileRecord(lessonId, filename, actorId, record)
  const ephemeral = teacherPresentation || previewMode

  // The one routing rule for every save: personal sandbox (skipped while presenting or
  // previewing), else the in-memory store while presenting or previewing, else localStorage.
  // `workOf`: [taskId, actorId] when this is the task's own work (not its other files, an answer).
  function routeSave({ toSandbox, toEphemeral, toLocalStorage, workOf = null }) {
    if (inPersonalSandboxRef.current) {
      if (ephemeral) return
      toSandbox()
      return
    }
    if (ephemeral) {
      toEphemeral()
    } else {
      if (workOf != null && holdTaskSaves()) return
      toLocalStorage()
    }
    if (workOf == null) return
    const trail = codeTrail()
    if (trail) trail.saved(workOf[0])
    else if (!ephemeral) forgetOpened(lessonId, ...workOf)
  }

  function savePythonCode(actorId, taskId, data) {
    routeSave({
      toSandbox: () => saveSandboxCode(actorId, { code: data.code }),
      toEphemeral: () => ephemeralStorage.saveCode(lessonId, taskId, actorId, data),
      toLocalStorage: () => saveCode(lessonId, taskId, actorId, data),
      workOf: [taskId, actorId],
    })
  }

  function saveHtmlFile(actorId, taskId, filename, content) {
    routeSave({
      toSandbox: () => saveSandboxFile(filename, actorId, content),
      toEphemeral: () => ephemeralStorage.saveFile(lessonId, taskId, filename, actorId, content),
      toLocalStorage: () => saveFile(lessonId, taskId, filename, actorId, content),
    })
  }

  function saveHtmlFiles(actorId, taskId, files) {
    files.forEach((f) => saveHtmlFile(actorId, taskId, f.name, f.content))
  }

  function saveScratch(actorId, taskId, workspaceStates) {
    routeSave({
      toSandbox: () => saveSandboxCode(actorId, { state: workspaceStates }),
      toEphemeral: () =>
        ephemeralStorage.saveCode(lessonId, taskId, actorId, { state: workspaceStates }),
      toLocalStorage: () => saveCode(lessonId, taskId, actorId, { state: workspaceStates }),
    })
  }

  function saveFs(actorId, taskId, newFs) {
    routeSave({
      toSandbox: () => saveSandboxFs(actorId, newFs),
      toEphemeral: () => ephemeralStorage.saveFsState(lessonId, taskId, actorId, newFs),
      toLocalStorage: () => saveFsState(lessonId, taskId, actorId, newFs),
    })
  }

  function saveDesktop(actorId, taskId, newDesktop) {
    routeSave({
      toSandbox: () => saveSandboxDesktop(actorId, newDesktop),
      toEphemeral: () => ephemeralStorage.saveDesktopState(lessonId, taskId, actorId, newDesktop),
      toLocalStorage: () => saveDesktopState(lessonId, taskId, actorId, newDesktop),
    })
  }

  // Task-save readers matching the write routing above, so carry-through and
  // own-saved restore see what was written in the current mode.
  function readSavedCode(actorId, taskId) {
    const asOpened = codeTrail()?.openedRecord(taskId)
    if (asOpened) return asOpened
    return ephemeral
      ? ephemeralStorage.loadSavedCode(lessonId, taskId, actorId)
      : loadSavedCode(lessonId, taskId, actorId)
  }

  function readSavedFile(actorId, taskId, filename) {
    const asOpened = codeTrail()?.openedRecord(taskId, filename)
    if (asOpened) return asOpened.content
    return ephemeral
      ? ephemeralStorage.loadSavedFile(lessonId, taskId, filename, actorId)
      : loadSavedFile(lessonId, taskId, filename, actorId)
  }

  // The child's own save, leaving out what an untouched task only opened with.
  function hasSave(actorId, taskId, filename = null) {
    const store = ephemeral ? ephemeralStorage : { loadSavedCode, loadSavedFile }
    return filename == null
      ? store.loadSavedCode(lessonId, taskId, actorId) != null
      : store.loadSavedFile(lessonId, taskId, filename, actorId) != null
  }

  function readSavedFs(actorId, taskId) {
    return ephemeral
      ? ephemeralStorage.loadSavedFs(lessonId, taskId, actorId)
      : loadSavedFs(lessonId, taskId, actorId)
  }

  function readSavedDesktop(actorId, taskId) {
    return ephemeral
      ? ephemeralStorage.loadSavedDesktop(lessonId, taskId, actorId)
      : loadSavedDesktop(lessonId, taskId, actorId)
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
      const files = work ?? []
      // The first change to one file saves the others too, as the task showed them.
      const others = inPersonalSandboxRef.current ? [] : codeTrail()?.otherFiles(taskId, files)
      for (const file of [...(others ?? []), ...files]) {
        const taskRecord = storage.toTaskRecord(file.content, meta)
        routeSave({
          toSandbox: () =>
            saveSandboxFileRecord(file.name, actorId, storage.toSandboxRecord(file.content, meta)),
          toEphemeral: () =>
            ephemeralStorage.saveFileRecord(lessonId, taskId, file.name, actorId, taskRecord),
          toLocalStorage: () => saveFileRecord(lessonId, taskId, file.name, actorId, taskRecord),
          workOf: [taskId, actorId],
        })
      }
      return
    }
    const taskRecord = storage.toTaskRecord(work, meta)
    routeSave({
      toSandbox: () => saveSandboxRecord(actorId, storage.toSandboxRecord(work, meta)),
      toEphemeral: () => ephemeralStorage.saveCode(lessonId, taskId, actorId, taskRecord),
      toLocalStorage: () => saveCode(lessonId, taskId, actorId, taskRecord),
      workOf: [taskId, actorId],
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
      toEphemeral: () => ephemeralStorage.saveCode(lessonId, taskId, actorId, data),
      toLocalStorage: () => saveCode(lessonId, taskId, actorId, data),
      workOf: [taskId, actorId],
    })
  }

  // Task read, from the same store the saves above target. Returns `{ work, meta }` or null.
  // Per-file modules read one file at a time: pass `{ filename }`.
  function readWork(type, actorId, taskId, { filename } = {}) {
    const storage = storageFor(type)
    if (storage.layout === 'perFile') {
      if (filename == null) return null
      const asOpened = codeTrail()?.openedRecord(taskId, filename)
      if (asOpened) return storage.fromTaskRecord(asOpened)
      const record = ephemeral
        ? ephemeralStorage.loadSavedFileRecord(lessonId, taskId, filename, actorId)
        : loadSavedFileRecord(lessonId, taskId, filename, actorId)
      return storage.fromTaskRecord(record)
    }
    return storage.fromTaskRecord(readSavedCode(actorId, taskId))
  }

  // A code task now shows `work`, untouched: nothing is saved, and when its save holds something
  // else (or nothing) the trail keeps what it opened with. `borrowed`: another task's code;
  // `carried`: brought from an earlier lesson.
  function noteOpened(type, actorId, taskId, { work, meta }, { borrowed, carried }) {
    const trail = codeTrail()
    if (!trail) return
    const { layout, toTaskRecord } = storageFor(type)
    const isSaved = (content, filename) => {
      const saved = readWork(type, actorId, taskId, { filename })
      const savedMeta = Object.keys(meta).map((key) => saved?.meta[key])
      return saved != null && sameContent([saved.work, savedMeta], [content, Object.values(meta)])
    }
    let record = null
    if (layout !== 'perFile') {
      if (!isSaved(work)) record = toTaskRecord(work, meta)
    } else if (!work.every((file) => isSaved(file.content, file.name))) {
      const files = work.map((file) => [file.name, toTaskRecord(file.content, meta)])
      record = { files: Object.fromEntries(files) }
    }
    trail.opened(taskId, { work, meta, record: borrowed ? null : record, borrowed, carried })
  }

  // Personal-sandbox save regardless of inPersonalSandboxRef; skipped while presenting or
  // previewing, like every sandbox save.
  function saveSandboxWork(type, actorId, work, meta = {}) {
    if (ephemeral) return
    const storage = storageFor(type)
    if (storage.layout === 'perFile') {
      for (const file of work ?? []) {
        saveSandboxFileRecord(file.name, actorId, storage.toSandboxRecord(file.content, meta))
      }
      return
    }
    saveSandboxRecord(actorId, storage.toSandboxRecord(work, meta))
  }

  // Personal-sandbox read; always localStorage (see the note above createStudentPersistence).
  function readSandboxWork(type, actorId, { filename } = {}) {
    const storage = storageFor(type)
    const moduleArgs = sandboxModuleId ? [sandboxModuleId] : []
    if (storage.layout === 'perFile') {
      if (filename == null) return null
      return storage.fromSandboxRecord(
        loadPersonalSandboxFileRecord(lessonId, filename, actorId, ...moduleArgs)
      )
    }
    return storage.fromSandboxRecord(loadPersonalSandboxCode(lessonId, actorId, ...moduleArgs))
  }

  return {
    saveWork,
    saveRunRecord,
    readWork,
    noteOpened,
    saveSandboxWork,
    readSandboxWork,
    savePythonCode,
    saveHtmlFile,
    saveHtmlFiles,
    saveScratch,
    saveFs,
    saveDesktop,
    hasSave,
    readSavedCode,
    readSavedFile,
    readSavedFs,
    readSavedDesktop,
  }
}
