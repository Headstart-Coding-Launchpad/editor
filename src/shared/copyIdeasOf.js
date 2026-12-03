// Idea tabs' one gate, child and tutor side (not in copyIdeas.js: the module definitions import it).
import { getModuleDefinition } from '../modules/definitions.js'
import { isActivityTask } from '../activities/resolve.js'
import { COPY_IDEAS_LIMITS, hasCopyText } from './copyIdeas.js'

/** The ideas the box shows (those with copyCode, at most 4), or null: not a typed code task of a
 * module declaring copyIdeas (Python), or its copyCode wins (an override: withCopyCodeOverride). */
export function copyIdeasOf(task, moduleType) {
  const declared = getModuleDefinition(moduleType)?.taskFields?.some((f) => f.name === 'copyIdeas')
  const typed = declared && !isActivityTask(task) && task?.taskType !== 'information'
  if (!typed || hasCopyText(task?.copyCode) || !Array.isArray(task?.copyIdeas)) return null
  const ideas = task.copyIdeas.filter((idea) => hasCopyText(idea?.copyCode))
  return ideas.length ? ideas.slice(0, COPY_IDEAS_LIMITS.max) : null
}
