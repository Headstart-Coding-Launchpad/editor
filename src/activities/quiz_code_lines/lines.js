// Click-the-line quiz helpers (quizType code_lines): the code's rows, the stored pick ("3", or
// "[4,5]" in pick order, '' before picking), marking and the lesson rules. Pure: used by the
// definition, the quiz UI, the shared quiz validator (legacyValidation.js) and the CLI.
const MAX_LINES = 12
export const codeRows = (task) => String(task?.code ?? '').split(/\r\n?|\n/)
// Rows shown: not the blank ones. Each keeps its line number in `code` (answers are stored by it).
export const allRows = (task) => codeRows(task).map((code, i) => ({ n: i + 1, code }))
export const shownRows = (task) => allRows(task).filter((row) => row.code.trim())
export const correctLinesOf = (task) => (Array.isArray(task?.correctLines) ? task.correctLines : [])
export const pickCountOf = (task) => task?.pick ?? Math.max(1, correctLinesOf(task).length)

/** The picked line numbers in a stored answer ("3" or "[4,5]"), each once; [] for anything else.
 * With `task`, only lines it shows (not a blank one, or one cut from the code since). */
export function parseLinePicks(raw, task = null) {
  let value = raw
  try {
    value = typeof raw === 'string' && raw.startsWith('[') ? JSON.parse(raw) : raw
  } catch {
    return []
  }
  const list = Array.isArray(value) ? value : String(value ?? '').trim() ? [Number(value)] : []
  const shown = task && shownRows(task).map((row) => row.n)
  const has = (n) => (shown ? shown.includes(n) : Number.isInteger(n) && n > 0)
  return [...new Set(list.filter(has))]
}

export const encodeLinePicks = (picks) =>
  picks.length === 0 ? '' : picks.length === 1 ? String(picks[0]) : JSON.stringify(picks)

/** "Line 3", "Lines 4 and 5"; '' for no pick. */
export const linesLabel = (picks) =>
  picks.length === 0
    ? ''
    : picks.length === 1
      ? `Line ${picks[0]}`
      : `Lines ${picks.slice(0, -1).join(', ')} and ${picks.at(-1)}`

/** `{ passed, suggestion }`: the picks match correctLines in any order. A wrong pick's words are
 * its lineFeedback, else feedback, else "Try another line." (the explanation is for a right one). */
export function gradeLinePicks(task, answer) {
  const picks = parseLinePicks(answer, task)
  const right = correctLinesOf(task)
  const passed = picks.length === right.length && right.every((n) => picks.includes(n))
  const wrong = picks.find((n) => !right.includes(n))
  const own = wrong == null ? undefined : task?.lineFeedback?.[wrong]
  const feedback = own ?? task?.feedback ?? 'Try another line.'
  return { passed, suggestion: passed ? '' : String(feedback).trim() }
}

// The lesson rules, in the shared quiz validator's shape (legacyValidation.js validateQuizTask).
export function validateCodeLinesTask(task, { n, errors, warnings = [] }) {
  const say = (text) => `Task ${n} is a code-lines quiz ${text}`
  const size = codeRows(task).length
  const shown = shownRows(task).map((row) => row.n)
  const right = correctLinesOf(task)
  if (!String(task?.code ?? '').trim()) errors.push(say('but has no code'))
  if (!right.length)
    errors.push(say('but has no correctLines (list the line numbers to pick, e.g. [3])'))
  const not = `not a line of its code (it has ${size} lines; a blank one cannot be an answer)`
  for (const line of right.filter((v) => !shown.includes(v)))
    errors.push(say(`but correctLines has ${line}, which is ${not}`))
  if (new Set(right).size !== right.length) errors.push(say('but correctLines lists a line twice'))
  if (task?.pick != null && task.pick !== right.length) {
    const has = `${right.length} line${right.length === 1 ? '' : 's'}`
    errors.push(
      say(
        `but pick is ${task.pick} and correctLines has ${has} (leave pick out, or make them match)`
      )
    )
  }
  for (const key of Object.keys(task?.lineFeedback ?? {})) {
    const line = Number(key)
    if (right.includes(line))
      warnings.push(
        say(`but lineFeedback has line ${key}, which is a correct line (it is never shown)`)
      )
    else if (!shown.includes(line))
      warnings.push(say(`but lineFeedback has line ${key}, which is not a line of its code`))
  }
  if (right.length && !task?.feedback && !Object.keys(task?.lineFeedback ?? {}).length)
    warnings.push(say('but has no lineFeedback or feedback (a wrong tap says "Try another line.")'))
  if (shown.length > MAX_LINES)
    warnings.push(
      `Task ${n} is a code-lines quiz with ${shown.length} lines; keep it to ${MAX_LINES} or fewer so it fits the screen`
    )
}
