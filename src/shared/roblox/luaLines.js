// Finds a line in a child's Lua as a person would read it: spacing, quote style, comments and a
// trailing `;` do not matter, capitals do. In a wanted line `<any>` stands for anything, "<any>"
// for any text in quotes and `<number>` for one number. The Studio panel does the same in Lua
// (core.lines and core.hasLine in public/roblox/LaunchPad.lua), held to the same cases:
// src/shared/__tests__/robloxLuaLines.cases.json. Pure and Node-safe.

const TOKEN =
  /(?<comment>--\[(?<a>=*)\[[\s\S]*?(?:\]\k<a>\]|$)|--[^\n]*)|(?<long>\[(?<b>=*)\[[\s\S]*?(?:\]\k<b>\]|$))|(?<text>"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\\n])*`?)|(?<wild><any>|<number>)|(?<word>[A-Za-z_]\w*)|(?<number>\.?\d[\w.]*)|(?<space>\s+)|(?<symbol>\.\.\.|\.\.=|\.\.|[=~<>]=|\/\/|::|->|[+\-*/%^]=|[\s\S])/g

function tokenize(source) {
  const tokens = []
  let line = 1
  for (const { 0: raw, groups } of source.matchAll(TOKEN)) {
    const kind = ['long', 'text', 'wild', 'word', 'number', 'symbol'].find((key) => groups[key])
    if (kind === 'text') tokens.push({ kind, text: raw.replace(/^.|["'`]$/g, ''), line })
    else if (kind) tokens.push({ kind, text: raw, line })
    line += raw.split('\n').length - 1
  }
  return tokens
}

// `if a then b else c` used as a value has no `end`.
const BEFORE_VALUE = new Set(['return', 'and', 'or', 'not', 'in'])
const isValueIf = (before) =>
  !!before &&
  (before.kind === 'symbol' ? !')]};'.includes(before.text) : BEFORE_VALUE.has(before.text))

// The lines with something on them, [{ line, tokens }], and the blocks, [{ open, close }] as places
// in that list: from the line with `function`, `do`, `then`, `else` or `repeat` to its `end`.
export function luaLines(source) {
  const tokens = tokenize(String(source ?? ''))
  const lines = []
  const blocks = []
  const open = []
  const values = { then: 0, else: 0 }
  const shut = (at) => {
    const block = open.pop()
    if (block) block.close = at
  }
  tokens.forEach((token, index) => {
    if (lines.at(-1)?.line !== token.line) lines.push({ line: token.line, tokens: [] })
    lines.at(-1).tokens.push(token)
    if (token.kind !== 'word') return
    const at = lines.length - 1
    const start = () => {
      const block = { open: at, close: null }
      blocks.push(block)
      open.push(block)
    }
    if (token.text === 'if' && isValueIf(tokens[index - 1])) {
      values.then++
      values.else++
    } else if (token.text === 'then' && values.then) values.then--
    else if (token.text === 'else' && values.else) values.else--
    else if (['function', 'do', 'then', 'repeat'].includes(token.text)) start()
    else if (['end', 'until', 'elseif'].includes(token.text)) shut(at)
    else if (token.text === 'else') {
      shut(at)
      start()
    }
  })
  for (const block of blocks) block.close ??= lines.length
  for (const line of lines) {
    while (line.tokens.at(-1)?.text === ';' && line.tokens.at(-1).kind === 'symbol') {
      line.tokens.pop()
    }
  }
  return { lines, blocks }
}

function matches(wanted, tokens, w = 0, t = 0) {
  if (w === wanted.length) return t === tokens.length
  const want = wanted[w]
  const token = tokens[t]
  if (!token) return false
  if (want.kind === 'wild' && want.text === '<any>') {
    return matches(wanted, tokens, w + 1, t + 1) || matches(wanted, tokens, w, t + 1)
  }
  if (want.kind === 'wild') {
    const minus = token.kind === 'symbol' && token.text === '-' ? 1 : 0
    return tokens[t + minus]?.kind === 'number' && matches(wanted, tokens, w + 1, t + minus + 1)
  }
  const same = want.kind === token.kind && want.text === token.text
  const anyText = want.kind === 'text' && want.text === '<any>' && token.kind === 'text'
  return (same || anyText) && matches(wanted, tokens, w + 1, t + 1)
}

/**
 * Whether `source` has the line `line`, and where asked: `inside` the block opened by that line,
 * `after` that line (after its `end`, when it opens a block), `before` that line.
 */
export function hasLine(source, { line, inside, after, before }) {
  const { lines, blocks } = luaLines(source)
  const find = (text) => {
    const wanted = luaLines(text).lines.flatMap((found) => found.tokens)
    return lines.flatMap((found, at) => (matches(wanted, found.tokens) ? [at] : []))
  }
  const blocksOf = (at) => blocks.filter((block) => block.open === at)
  const endOf = (at) => Math.max(at, ...blocksOf(at).map((block) => block.close))
  const places = (text) => (text == null ? null : find(text))
  const [insides, afters, befores] = [inside, after, before].map(places)
  return find(line).some(
    (at) =>
      (!insides ||
        insides.some((from) =>
          blocksOf(from).some(({ open, close }) => at > open && at < close)
        )) &&
      (!afters || afters.some((from) => at > endOf(from))) &&
      (!befores || befores.some((from) => at < from))
  )
}

/** Whether `line` is one line of Lua a child could type (what a check needs). */
export const isOneLine = (line) =>
  typeof line === 'string' && luaLines(line).lines.length === 1 && !line.trim().includes('\n')
