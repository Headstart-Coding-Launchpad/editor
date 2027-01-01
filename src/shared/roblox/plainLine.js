import { hintPlainText } from '../hintPlainText.js'

// Markdown as one line of plain text; what is inside `code` is kept exactly.
export function plainLine(markdown) {
  const code = []
  const text = String(markdown ?? '').replace(/`([^`\n]+)`/g, (_, inner) => {
    code.push(inner)
    return `\uE000${code.length - 1}\uE001`
  })
  return hintPlainText(text).replace(/\uE000(\d+)\uE001/g, (_, index) => code[index])
}

const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// The same line with its bold words in <b> and its `code` in <c> (the panel's only two marks), and
// &, < and > escaped.
export function richLine(markdown) {
  const code = []
  const marked = String(markdown ?? '')
    .replace(/`([^`\n]+)`/g, (_, inner) => `\uE000${code.push(inner) - 1}\uE001`)
    .replace(/(\*\*|__)(.+?)\1/g, '\uE003$2\uE004')
  return escape(hintPlainText(marked))
    .replace(/\uE003([^\uE003\uE004]*)\uE004/g, '<b>$1</b>')
    .replace(/[\uE003\uE004]/g, '')
    .replace(/\uE000(\d+)\uE001/g, (_, index) => `<c>${escape(code[index])}</c>`)
}
