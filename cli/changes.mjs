// `lessons changes --since`: the authoring CHANGELOG as entries a lesson agent can tick off.
// Read-only and offline (node built-ins only; no Firebase).
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// realpath: the cli folder is also reached through a junction from other folders.
const here = dirname(realpathSync(fileURLToPath(import.meta.url)))
const docsDir = join(here, '../docs/authoring')

// Many older entries were later saved double-encoded (UTF-8 read as Windows-1252), so each such
// run is turned back. CP1252 is the characters that encoding shows for bytes 0x80 to 0x9F.
const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'
const C = `[\\u0080-\\u00bf${CP1252}]`
const MOJIBAKE = new RegExp(`[ÂÃ]${C}|[âï]${C}{2}|ð${C}{3}`, 'g')
const byte = (c) => (CP1252.includes(c) ? 0x80 + CP1252.indexOf(c) : c.charCodeAt(0))
function repair(run) {
  const decoded = Buffer.from(Array.from(run, byte)).toString('utf8')
  return decoded.includes('\ufffd') ? run : decoded
}

// The global --format defaults to json, so only a format flag that was typed asks for data.
export const asksForData = (argv) => argv.some((a) => /^(--format|-f|--yaml)(=|$)/.test(a))

// An entry is a `###` section or a top-level `- **bold**` bullet under a `## <date>` heading.
export function parseChangelog(text) {
  const entries = []
  let date = null
  let cur = null
  const start = (line) =>
    entries.push((cur = { date, lines: [], heading: line.startsWith('### ') }))
  for (const line of text.replace(MOJIBAKE, repair).split(/\r?\n/)) {
    if (line.startsWith('## ')) {
      date = line.match(/^## (\d{4}-\d{2}-\d{2})/)?.[1] ?? null
      cur = null
      continue
    }
    if (!date || (!cur && !line.trim())) continue
    const bullet = /^- (?!Affects:)/.test(line)
    if (!cur || line.startsWith('### ')) start(line)
    else if (bullet && (cur.tagged || (!cur.heading && line.startsWith('- **')))) start(line)
    if (/^\s*(- )?Affects:/.test(line)) cur.tagged = true
    cur.lines.push(line)
  }
  return entries.map(toEntry)
}

function toEntry({ date, lines }) {
  const body = lines.join('\n').trimEnd()
  const bold = body.match(/^- \*\*([\s\S]*?)\*\*/)?.[1]
  const title = (bold ?? lines[0].replace(/^(###|-) /, '')).replace(/\s+/g, ' ')
  // The tag line wraps: it runs on over indented lines up to a blank line or the next bullet.
  const tag = body.match(/^[ \t]*(?:- )?(Affects:.*(?:\n[ \t]+(?!- )\S.*)*)/m)?.[1]
  const parts = tag?.replace(/\s+/g, ' ').split(/ ?· ?(?=Existing lessons:|Resolves:)/) ?? []
  const field = (name) =>
    parts
      .find((p) => p.startsWith(`${name}:`))
      ?.slice(name.length + 1)
      .trim() ?? null
  return {
    date,
    title,
    body,
    affects: field('Affects'),
    existingLessons: field('Existing lessons'),
    resolves: field('Resolves'),
  }
}

function git(...args) {
  const options = { cwd: docsDir, encoding: 'utf8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 }
  return execFileSync('git', args, options)
}

function changelogAt(rev) {
  try {
    const sha = git('rev-parse', '--verify', '--end-of-options', `${rev}^{commit}`).trim()
    return git('show', `${sha}:./CHANGELOG.md`)
  } catch (error) {
    const why = String(error.stderr || error.message).trim()
    const what = `--since: "${rev}" is not a YYYY-MM-DD date or a commit with a changelog here`
    throw new Error(`${what} (git: ${why})`)
  }
}

// A date lists entries dated after it. A commit lists entries added or edited since it.
export function changesSince(since, { text, git: readAt = changelogAt } = {}) {
  const now = parseChangelog(text ?? readFileSync(join(docsDir, 'CHANGELOG.md'), 'utf8'))
  if (/^\d{4}-\d{2}-\d{2}$/.test(since)) return now.filter((e) => e.date > since)
  const key = (e) => `${e.date} ${e.body.replace(/\s+/g, ' ')}`
  const seen = new Set(parseChangelog(readAt(since)).map(key))
  return now.filter((e) => !seen.has(key(e)))
}

export function formatChanges(entries) {
  if (!entries.length) return 'No changelog entries since then.\n'
  return entries.map((e) => `## ${e.date}\n\n${e.body}\n`).join('\n')
}
