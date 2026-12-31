// A text slide (an information task) as the Studio panel shows it: plain words and code, in order,
// with no pictures. Contract: docs/architecture/roblox-panel.md. Pure and Node-safe.
import { plainLine } from './plainLine.js'

const FENCE = /^[ \t]*(`{3,})([^\n]*)\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm
const PICTURE = /!\[[^\]]*\]\([^)]*\)/g
const TABLE_RULE = /^\s*\|?[\s:|-]*-[\s:|-]*$/

function slideLine(raw) {
  // [[id|label]] and [[id]] are topic links; "> :info" starts a coloured callout.
  const line = raw
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/^\s*>\s?(:(warning|error|success|info)\b)?/, '')
  if (/^\s*\|.*\|\s*$/.test(line)) {
    const cells = line.trim().slice(1, -1).split('|')
    return cells.map(plainLine).filter(Boolean).join(' · ')
  }
  const [, number] = /^\s*(\d+\.)\s/.exec(line) ?? []
  const bullet = number ?? (/^\s*[-*+]\s/.test(line) ? '•' : null)
  const words = plainLine(line)
  return bullet && words ? `${bullet} ${words}` : words
}

// { blocks: [{ text, bold? } | { code }], pictures } from a slide's Markdown.
export function slideBlocks(markdown) {
  const source = String(markdown ?? '')
  const codes = []
  const words = source.replace(FENCE, (_, _ticks, info, code) => {
    // A worked example is a button that opens a pop-up on the website: not the slide's own words.
    if (/^\s*example\b/.test(info) || !code.trim()) return '\n'
    codes.push(code.trimEnd())
    return `\n\n\uE002${codes.length - 1}\n\n`
  })
  const blocks = []
  for (const part of words.replace(PICTURE, '').split(/\n[ \t]*\n/)) {
    const [, code] = /^\s*\uE002(\d+)\s*$/.exec(part) ?? []
    if (code) {
      blocks.push({ code: codes[code] })
      continue
    }
    let lines = []
    const flush = () => {
      if (lines.length) blocks.push({ text: lines.join('\n') })
      lines = []
    }
    for (const raw of part.split('\n')) {
      const text = TABLE_RULE.test(raw) ? '' : slideLine(raw)
      if (!text) continue
      if (/^\s{0,3}#{1,6}\s/.test(raw)) {
        flush()
        blocks.push({ text, bold: true })
      } else lines.push(text)
    }
    flush()
  }
  return { blocks, pictures: source.search(PICTURE) >= 0 }
}
