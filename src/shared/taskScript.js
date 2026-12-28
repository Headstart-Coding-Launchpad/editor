// `script` on a task: what the tutor says while recording the lesson, line by line, with the code
// to type (docs/authoring/recording.md "The script"). `[{ say, add? }]`. Only recording mode's
// strip shows it; students never see it, and it is sealed with the task's answers (lessonSeal.js).
// Pure, Node-safe.
import { isPlainObject } from './textUtils.js'

// What fits the strip's fixed boxes at their smallest text on a 1366 px wide screen.
export const SCRIPT_LIMITS = { say: 220, addLines: 6, addLineLength: 40 }

/** The task's script lines that can be shown (a malformed one is left out). */
export const getTaskScript = (task) =>
  (Array.isArray(task?.script) ? task.script : [])
    .filter((line) => typeof line?.say === 'string' && line.say.trim())
    .map(({ say, add }) => (typeof add === 'string' && add.trim() ? { say, add } : { say }))

/** Validation for one task's `script` (lessonValidation.js). */
export function validateTaskScript(task, { n }, errors, warnings) {
  const { script } = task
  if (script == null) return
  if (!Array.isArray(script)) {
    errors.push(`Task ${n} script must be a list of { say, add? } lines`)
    return
  }
  script.forEach((line, i) => {
    const where = `Task ${n} script line ${i + 1}`
    if (!isPlainObject(line)) {
      errors.push(`${where} must be { say, add? }`)
      return
    }
    if (typeof line.say !== 'string' || !line.say.trim()) {
      errors.push(`${where} needs say: the words to say, as text`)
    }
    if (line.add != null && typeof line.add !== 'string') {
      errors.push(`${where} add must be text: the code to type`)
    }
    if (typeof line.say === 'string' && line.say.trim().length > SCRIPT_LIMITS.say) {
      warnings.push(
        `${where} say is over ${SCRIPT_LIMITS.say} characters, so it may not all show: split it in two`
      )
    }
    const code = typeof line.add === 'string' ? line.add.trimEnd().split(/\r?\n/) : []
    if (
      code.length > SCRIPT_LIMITS.addLines ||
      code.some((text) => text.length > SCRIPT_LIMITS.addLineLength)
    ) {
      warnings.push(
        `${where} add is over ${SCRIPT_LIMITS.addLines} lines or ${SCRIPT_LIMITS.addLineLength} characters a line, so it may not all show: give only the part being typed`
      )
    }
    const extra = Object.keys(line).filter((key) => key !== 'say' && key !== 'add')
    if (extra.length) {
      warnings.push(`${where} has unknown fields (${extra.join(', ')}); they are ignored`)
    }
  })
}
