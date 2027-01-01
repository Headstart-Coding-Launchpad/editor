// A shown child's broadcast is refused whole when one field is over the size caps in
// database.rules.json (teacherLive), so long text is cut and other oversize fields sent empty: teacherLive is a merge, so leaving one
// out would keep an earlier value (maybe another task's) on viewers' screens.
const MAX_TEXT = 100000
const MAX_FILE = 200000
const MAX_OUTPUT = 200000
const MAX_CODE = 500000

const over = (value, max) => typeof value === 'string' && value.length > max

export function fitTeacherLive(payload) {
  const fitted = {}
  for (const [key, value] of Object.entries(payload)) {
    if (key === 'output' && over(value, MAX_OUTPUT)) {
      fitted[key] = value.slice(-MAX_OUTPUT) // the newest lines
    } else if (key === 'files' && value) {
      fitted[key] = Object.fromEntries(
        Object.entries(value).map(([name, text]) => [
          name,
          over(text, MAX_FILE) ? text.slice(0, MAX_FILE) : text,
        ])
      )
    } else if (key === 'code') {
      fitted[key] = over(value, MAX_CODE) ? '' : value
    } else {
      const tooBig =
        over(value, MAX_TEXT) ||
        (value && typeof value === 'object' && Object.values(value).some((v) => over(v, MAX_TEXT)))
      fitted[key] = tooBig ? null : value
    }
  }
  return fitted
}
