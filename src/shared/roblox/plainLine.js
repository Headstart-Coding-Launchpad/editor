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
