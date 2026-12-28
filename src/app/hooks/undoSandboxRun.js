import { decodeFileKey } from '../../shared/fileKeys'

// After a tutor sandbox, the child's run record goes back to what it was when it opened, so the
// tutor never sees a sandbox Run as the task's. Not the same task (or reset): no status or code.
export function undoSandboxRun(before, now, same, id, writers) {
  if (!id || !before || !now || now.lastRunAt === before.lastRunAt) return
  const from = same ? before : {}
  const files = Object.entries(from.currentFiles ?? {})
  writers.writeStudentRun(id, {
    status: from.lastRunStatus ?? null,
    at: before.lastRunAt ?? null,
    errorText: from.lastRunError,
    code: from.currentCode ?? '',
    files: Object.fromEntries(files.map(([key, content]) => [decodeFileKey(key), content])),
    output: from.currentOutput ?? '',
  })
  writers.writeStudentTurtleResult?.(id, from.currentTurtleResult ?? null)
  writers.writeStudentStageResult?.(id, from.currentStageResult ?? null, { stored: true })
}
