// A text slide, or a question, as the Studio panel shows it: words and code, in order, with no
// pictures. Contract: docs/architecture/roblox-panel.md. Pure and Node-safe.
import { plainLine, richLine } from './plainLine.js'

const FENCE = /^[ \t]*(`{3,})([^\n]*)\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm
const PICTURE = /!\[([^\]]*)\]\([^)]*\)/g
const TABLE_RULE = /^\s*\|?[\s:|-]*-[\s:|-]*$/

// A line's words by `read` (plainLine or richLine), with its bullet or number.
function slideLine(raw, read) {
  // [[id|label]] and [[id]] are topic links; "> :info" starts a coloured callout.
  const line = raw
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/^\s*>\s?(:(warning|error|success|info)\b)?/, '')
  if (/^\s*\|.*\|\s*$/.test(line)) {
    const cells = line.trim().slice(1, -1).split('|')
    return cells.map(read).filter(Boolean).join(' · ')
  }
  const [, number] = /^\s*(\d+\.)\s/.exec(line) ?? []
  const bullet = number ?? (/^\s*[-*+]\s/.test(line) ? '•' : null)
  const words = read(line)
  return bullet && words ? `${bullet} ${words}` : words
}

// `rich` is the same words with <b> and <c> marks, only when there are some.
function textBlock(lines, more) {
  const text = lines.map((line) => slideLine(line, plainLine)).join('\n')
  const rich = lines.map((line) => slideLine(line, richLine)).join('\n')
  return { text, ...(/<[bc]>/.test(rich) ? { rich } : {}), ...more }
}

// { blocks: [{ text, rich?, bold? } | { code }], pictures } from Markdown. A picture is left out,
// or with `alt` is its alt text.
export function slideBlocks(markdown, { alt = false } = {}) {
  const source = String(markdown ?? '')
  const codes = []
  const words = source.replace(FENCE, (_, _ticks, info, code) => {
    // A worked example is a button that opens a pop-up on the website: not the slide's own words.
    if (/^\s*example\b/.test(info) || !code.trim()) return '\n'
    codes.push(code.trimEnd())
    return `\n\n\uE002${codes.length - 1}\n\n`
  })
  const blocks = []
  for (const part of words.replace(PICTURE, alt ? '$1' : '').split(/\n[ \t]*\n/)) {
    const [, code] = /^\s*\uE002(\d+)\s*$/.exec(part) ?? []
    if (code) {
      blocks.push({ code: codes[code] })
      continue
    }
    let lines = []
    const flush = () => {
      if (lines.length) blocks.push(textBlock(lines))
      lines = []
    }
    for (const raw of part.split('\n')) {
      if (TABLE_RULE.test(raw) || !slideLine(raw, plainLine)) continue
      if (/^\s{0,3}#{1,6}\s/.test(raw)) {
        flush()
        blocks.push(textBlock([raw], { bold: true }))
      } else lines.push(raw)
    }
    flush()
  }
  return { blocks, pictures: source.search(PICTURE) >= 0 }
}
