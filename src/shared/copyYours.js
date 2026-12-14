// The `#@yours` line in copyCode (platform request 158): where the child's own lines go, at that
// line's indent. The What to change box shows it as a dashed "some code goes here" row
// (ChangeLines.jsx); the key row and typing statistics drop it; text shown to a tutor or printed
// gives the words. Node-safe.
export const YOURS_MARKER = '#@yours'
export const YOURS_WORDS = 'some code goes here'

export const isYoursLine = (line) => String(line ?? '').trim() === YOURS_MARKER

const eachLine = (code, fn) =>
  typeof code === 'string' ? code.split('\n').flatMap(fn).join('\n') : code

/** The text with every marker line dropped. */
export const withoutYours = (code) => eachLine(code, (line) => (isYoursLine(line) ? [] : [line]))

/** The text with every marker line as a `# some code goes here` comment at its indent. */
export const yoursInWords = (code) =>
  eachLine(code, (line) => [isYoursLine(line) ? `${/^\s*/.exec(line)[0]}# ${YOURS_WORDS}` : line])
