// Lesson validation for the change view (platform request 134): a code stage's `show` and a
// task's `copyAfter` / `copyBefore` and `copyIdeas`. Shared by the Builder and the CLI through the python, turtle
// and arcade module definitions' validateTask. Messages are in docs/authoring/validation-errors.md.
import { getStageRole, getStarterStage } from './taskStages.js'
import {
  CHANGE_NOTE_MAX,
  cleanCodeLines,
  lessonStageChange,
  stageShowsChange,
} from './stageChange.js'
import { COPY_IDEA_FIELDS, COPY_IDEAS_LIMITS, hasCopyText } from './copyIdeas.js'

export const STAGE_SHOW_VALUES = ['full', 'change']

const COPY_ANCHOR_FIELDS = ['copyAfter', 'copyBefore']

/**
 * `changeView`: whether this module shows a Complete or Support stage's change view (Python).
 * Elsewhere `show: 'change'` and `changeNote` are ignored, with a warning.
 */
export function validateStageChange(task, n, errors, warnings, { changeView = false } = {}) {
  const starterLines = starterLineSet(task)
  ;(Array.isArray(task?.codeStages) ? task.codeStages : []).forEach((stage, index) => {
    const where = `Task ${n} stage ${index + 1}`
    checkChangeView(task, index, where, errors, warnings, changeView)
    if (stage?.show == null) return
    if (!STAGE_SHOW_VALUES.includes(stage.show)) {
      errors.push(`${where} show must be "full" or "change"`)
      return
    }
    if (stage.show !== 'change') return
    if (!changeView) {
      warnings.push(`${where} show: "change" works in Python lessons only; it is ignored here`)
    } else if (!['complete', 'support'].includes(getStageRole(stage))) {
      warnings.push(
        `${where} show: "change" works on a Complete or Support stage only; it is ignored here`
      )
    } else if (getStageRole(stage) === 'support' && starterLines) {
      warnSupportExcerpt(stage, where, starterLines, warnings)
    }
  })

  checkCopyAnchor(task, `Task ${n}`, starterLines, errors, warnings)
  checkCopyIdeas(task, n, starterLines, errors, warnings, changeView)
}

// A task's (or an idea's) copyAfter / copyBefore, its messages headed `where`.
function checkCopyAnchor(task, where, starterLines, errors, warnings) {
  // A blank place line is unset (the Builder holds the chosen mode with no text yet, and the
  // export drops it), so it is neither an error nor a warning.
  const present = COPY_ANCHOR_FIELDS.filter(
    (field) => task?.[field] != null && !(typeof task[field] === 'string' && !task[field].trim())
  )
  if (!present.length) return
  // Without copyCode the export drops every place line, so each is only ignored: a warning per
  // field, and no error about what it holds.
  if (!hasCopyText(task?.copyCode)) {
    for (const field of present) {
      warnings.push(`${where} ${field} has no copyCode to place; it is ignored`)
    }
    return
  }
  for (const field of present) {
    if (typeof task[field] !== 'string') {
      errors.push(`${where} ${field} must be the text of one line of code`)
    }
  }
  if (present.length === 2) {
    errors.push(`${where} has both copyAfter and copyBefore; use one`)
  }
  // The named line should be in the code the student starts from. Carried code can't be read
  // here, so a task that carries is not checked.
  if (!starterLines) return
  for (const field of present) {
    const text = typeof task[field] === 'string' ? task[field].trim() : ''
    if (text && !starterLines.has(text)) {
      warnings.push(
        `${where} ${field} "${text}" is not a line of the starter code, so students may not find it`
      )
    }
  }
}

// Idea tabs (copyIdeas.js): 2 to 4 ideas, each a title and copyCode placed as copyCode is.
function checkCopyIdeas(task, n, starterLines, errors, warnings, changeView) {
  const ideas = task?.copyIdeas
  if (ideas == null) return
  const { min, max, title } = COPY_IDEAS_LIMITS
  if (!changeView)
    return warnings.push(`Task ${n} copyIdeas works in Python lessons only; it is ignored`)
  if (!Array.isArray(ideas) || ideas.length < min || ideas.length > max) {
    return errors.push(`Task ${n} copyIdeas must be a list of ${min} to ${max} ideas`)
  }
  if (hasCopyText(task.copyCode)) errors.push(`Task ${n} has both copyCode and copyIdeas; use one`)
  ideas.forEach((idea, index) => {
    const where = `Task ${n} idea ${index + 1}`
    if (!idea || typeof idea !== 'object' || Array.isArray(idea)) {
      return errors.push(`${where} must be an object with emoji, title and copyCode`)
    }
    if (!hasCopyText(idea.title)) errors.push(`${where} needs a title`)
    else if (idea.title.trim().length > title) {
      warnings.push(`${where} title is over ${title} characters, so its tab may wrap`)
    }
    if (!hasCopyText(idea.copyCode)) errors.push(`${where} needs copyCode`)
    else checkCopyAnchor(idea, where, starterLines, errors, warnings)
    const extra = Object.keys(idea).filter((key) => !COPY_IDEA_FIELDS.includes(key))
    if (extra.length)
      warnings.push(`${where} has unknown fields (${extra.join(', ')}); they are ignored`)
    if (!hasCopyText(idea.emoji)) warnings.push(`${where} has no emoji`)
  })
}

// A stage's changeNote; a Complete stage's change view (show unset too) a small enough step.
function checkChangeView(task, index, where, errors, warnings, changeView) {
  const stage = task.codeStages[index]
  const note = stage?.changeNote
  const shows = changeView && stageShowsChange(stage)
  if (note != null && note !== '' && typeof note !== 'string') {
    errors.push(`${where} changeNote must be one plain sentence (text)`)
  } else if (note && !shows) {
    warnings.push(`${where} changeNote shows only above a change view; it is ignored here`)
  } else if (note && note.trim().length > CHANGE_NOTE_MAX) {
    warnings.push(`${where} changeNote is over ${CHANGE_NOTE_MAX} characters; shorten it`)
  }
  if (!shows || getStageRole(stage) !== 'complete' || !starterLineSet(task)) return
  const change = lessonStageChange(task, index)
  if (change?.kind === 'fallback' && change.reason !== 'same')
    warnings.push(`${where} is too big a step for the change view; split it or set show: "full"`)
}

// The trimmed non-blank lines of the code the student starts from, or null when that can't be
// read here: carried code, or no starter code.
function starterLineSet(task) {
  if (task?.carryCodeFrom != null || task?.carryCodeFromLesson != null) return null
  const starter = getStarterStage(task)?.stage?.code ?? task?.starterCode
  if (typeof starter !== 'string') return null
  const found = new Set(cleanCodeLines(starter).map((line) => line.trim()))
  found.delete('')
  return found
}

// A Support stage's change view reads it as an excerpt (computeStageChange `excerpt`): the lines
// it leaves out never show as removals, and its new lines are placed by lines it shares with the
// student's code. Two ways that goes wrong, both only warnings (the hint still shows).
function warnSupportExcerpt(stage, where, starterLines, warnings) {
  if (typeof stage.code !== 'string' || !starterLines.size) return
  const stageLines = new Set(cleanCodeLines(stage.code).map((line) => line.trim()))
  stageLines.delete('')
  if (!stageLines.size) return
  const shared = [...starterLines].filter((line) => stageLines.has(line)).length
  if (starterLines.size >= 2 && shared === starterLines.size) {
    warnings.push(
      `${where} show: "change" reads a Support stage as a few lines of the program, ` +
        'but this one holds the whole starter code: lines it leaves out never show as lines ' +
        'to remove, so use a Complete stage for a whole program'
    )
  } else if (shared === 0) {
    warnings.push(
      `${where} show: "change" places a Support stage's new lines by lines of the ` +
        "student's code, but none of its lines is in the starter code, so all of it shows " +
        'in green and nothing shows as removed'
    )
  }
}
