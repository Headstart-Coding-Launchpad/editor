import { createStudentPersistence } from './createStudentPersistence'
import { loadSavedCode, saveCode } from '../studentStorage'

// Pseudo task id of the last tutor edit (blocks, code or files) this device applied, `{ appliedAt }`: one per
// lesson, as the session keeps the edit while a student moves between tasks.
const TUTOR_EDIT_TASK = 'tutoredit'

// Pseudo task id of a tutor sandbox's own record, `{ state, session, pushedAt }`.
const TEACHER_SANDBOX_TASK = 'teachersandbox'

/**
 * Where a workspace-owned module's (Scratch) reports are saved. Made on every render and bound to
 * that render's screen, never read from a live ref: a leaving workspace's last save then goes
 * where its blocks came from, not to the sandbox or task the screen has just switched to.
 * A tutor sandbox has its own record, so it never saves over the child's task work. It belongs to
 * one session, and remembers which push it has had (`pushedAt`) so a reload does not re-apply it.
 */
export function createScratchStore({
  options,
  inPersonalSandbox,
  phase,
  session,
  actorId,
  taskId,
}) {
  const moduleId = options.sandboxModuleId
  const inTeacherSandbox = phase === 'sandbox'
  // A tutor sandbox opening closes the personal one a render later: it wins here.
  const persistence = createStudentPersistence({
    ...options,
    inPersonalSandboxRef: { current: inPersonalSandbox && !inTeacherSandbox },
  })
  const sandboxTaskId = moduleId
    ? `module_${moduleId}_${TEACHER_SANDBOX_TASK}`
    : TEACHER_SANDBOX_TASK
  const pushedAt = session?.sandboxCodePushedAt ?? null

  // This session's sandbox record, or null.
  function sandboxRecord() {
    if (!inTeacherSandbox || !actorId) return null
    const record = persistence.readSavedCode(actorId, sandboxTaskId)
    return record && record.session === (session?.createdAt ?? null) ? record : null
  }

  return {
    editApplied(at) {
      try {
        return loadSavedCode(options.lessonId, TUTOR_EDIT_TASK, actorId)?.appliedAt === at
      } catch {
        return false
      }
    },
    markEditApplied(at) {
      try {
        saveCode(options.lessonId, TUTOR_EDIT_TASK, actorId, { appliedAt: at })
      } catch {
        // Storage full or blocked: a reload may apply the edit again.
      }
    },
    save(moduleType, work) {
      const fields = inTeacherSandbox ? { session: session?.createdAt ?? null, pushedAt } : {}
      const target = inTeacherSandbox ? sandboxTaskId : taskId
      persistence.saveRunRecord(moduleType, actorId, target, work, fields)
    },
    readSandbox: () => sandboxRecord()?.state ?? null,
    pushApplied: () => sandboxRecord()?.pushedAt === pushedAt && pushedAt !== null,
  }
}
