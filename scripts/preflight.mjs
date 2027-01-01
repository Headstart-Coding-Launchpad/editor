// Quick checks before the full test suite: `npm run preflight -- [worktree path]` (default: here).
// Each row is pass, FAIL or COULD NOT CHECK, and anything but a pass on every row exits 1. A check
// only passes on positive evidence from its tool, so a crash never reads as a pass. Read only.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'
import { describeBreach, sizeBreaches, snapshot } from './size-ratchet.mjs'

const SHOWN = 4
const CHANGELOG = 'docs/authoring/CHANGELOG.md'
const BASELINE = 'src/shared/__tests__/sizeRatchet.baseline.json'

// Files whose change means lesson authoring (or the session report) may have changed.
const AUTHORING = [
  /^docs\/authoring\/(?!CHANGELOG\.md$|authoring-requests\/).+\.md$/,
  /^cli\/(validate|yaml-converter)\.mjs$/,
  /^src\/shared\/(lessonValidation|checkAuthoringValidation|fieldSpec|lessonReport)\.js$/,
  /^src\/badges\/reportMetrics\.js$/,
]

const pass = (note) => ({ status: 'pass', details: note ? [note] : [] })
const fail = (details) => ({ status: 'fail', details })
const unknown = (why) => ({ status: 'could not check', details: [why] })

export function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 5 * 60 * 1000,
  })
  return {
    code: result.error || result.signal ? null : result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error?.message ?? result.signal ?? null,
  }
}

function lines(text) {
  // Tools colour their output when FORCE_COLOR is set, even into a pipe.
  return stripVTControlCharacters(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function crashed({ code, stdout, stderr, error }) {
  const text = lines(`${stderr}\n${stdout}`)
  const message = text.find((line) => /error/i.test(line)) ?? text[0]
  return unknown(error ?? `exit ${code}${message ? `: ${message}` : ''}`)
}

// Runs a package's own bin with this Node: no shell, so paths with spaces need no quoting.
function tool(root, bin, args, exec) {
  const script = path.join(root, 'node_modules', bin)
  if (!existsSync(script)) return null
  return exec(process.execPath, [script, ...args], root)
}

const NOT_INSTALLED = 'not installed here: run npm ci'

export function changedFiles(root, exec = run) {
  const git = (...args) => {
    const result = exec('git', args, root)
    if (result.code !== 0) {
      throw new Error(`git ${args[0]}: ${result.error ?? lines(result.stderr)[0] ?? result.code}`)
    }
    return result.stdout
  }
  const base = git('merge-base', 'origin/main', 'HEAD').trim()
  const list = (text) => text.split('\0').filter(Boolean)
  // Against the working tree, so uncommitted work counts too.
  const tracked = list(git('diff', '--name-only', '--no-renames', '-z', base))
  const untracked = list(git('ls-files', '--others', '--exclude-standard', '-z')).filter(
    (file) => file !== 'NOW.md' && !file.startsWith('Plans/')
  )
  return { base, files: [...new Set([...tracked, ...untracked])], untracked }
}

export function checkPrettier(root, files, exec = run) {
  const present = files.filter((file) => existsSync(path.join(root, file)))
  if (!present.length) return pass('no changed files')
  const unformatted = []
  // In batches: Windows limits the length of a command line.
  for (let i = 0; i < present.length; i += 100) {
    const batch = present.slice(i, i + 100)
    const args = ['--check', '--ignore-unknown', '--', ...batch]
    const result = tool(root, 'prettier/bin/prettier.cjs', args, exec)
    if (!result) return unknown(`prettier ${NOT_INSTALLED}`)
    if (result.code === 0 && result.stdout.includes('All matched files')) continue
    const warned = lines(result.stderr)
      .filter((line) => line.startsWith('[warn] ') && !line.includes('Code style issues'))
      .map((line) => line.slice('[warn] '.length))
    if (result.code !== 1 || !warned.length) return crashed(result)
    unformatted.push(...warned)
  }
  return unformatted.length ? fail(unformatted) : pass()
}

export function checkLint(root, exec = run) {
  // The whole tree, as CI does; eslint.config.js says what to ignore.
  const result = tool(root, 'eslint/bin/eslint.js', ['--format', 'json', '.'], exec)
  if (!result) return unknown(`eslint ${NOT_INSTALLED}`)
  if (result.code !== 0 && result.code !== 1) return crashed(result)
  let report
  try {
    report = JSON.parse(result.stdout)
  } catch {
    return crashed(result)
  }
  if (!Array.isArray(report) || !report.length) return unknown('eslint reported on no files')
  const errors = report.flatMap((file) =>
    file.messages
      .filter((m) => m.severity === 2)
      .map((m) => {
        const name = path.relative(root, file.filePath).split(path.sep).join('/')
        return `${name}:${m.line ?? 0} ${m.message}`
      })
  )
  if (errors.length) return fail(errors)
  return result.code === 0 ? pass() : crashed(result)
}

export function checkDocs(root, exec = run) {
  const script = path.join(root, 'scripts', 'check-docs.mjs')
  if (!existsSync(script)) return unknown('scripts/check-docs.mjs not found')
  const result = exec(process.execPath, [script], root)
  if (result.code === 0 && result.stdout.includes('Documentation checks passed')) return pass()
  // A crash of check-docs exits 1 too, so a failure needs its own heading.
  if (result.code === 1 && result.stderr.includes('Documentation checks failed:')) {
    return fail(
      lines(result.stderr)
        .filter((line) => line.startsWith('- '))
        .map((line) => line.slice(2))
    )
  }
  return crashed(result)
}

export function checkSize(root) {
  const base = JSON.parse(readFileSync(path.join(root, BASELINE), 'utf8'))
  const breaches = sizeBreaches(snapshot(path.join(root, 'src')), base)
  // Totals first: that is the figure a merge ask quotes.
  breaches.sort((a, b) => (b.rule === 'total') - (a.rule === 'total'))
  return breaches.length ? fail(breaches.map(describeBreach)) : pass()
}

// Changelog entries (top-level bullets) with their 1-based first and last line numbers.
function entries(text) {
  const out = []
  let open = null
  text.split(/\r?\n/).forEach((line, index) => {
    // A tag line written flush left still belongs to the entry above it.
    const starts = line.startsWith('- ') && !line.startsWith('- Affects:')
    if (starts || line.startsWith('#')) open = null
    if (starts) {
      open = { start: index + 1, end: index + 1, lines: [] }
      out.push(open)
    }
    if (open && line.trim()) {
      open.end = index + 1
      open.lines.push(line.trim())
    }
  })
  return out
}

// The entry format in CHANGELOG.md: the last bullet is the tag line, which may wrap.
function endsWithTag(entry) {
  const at = entry.lines.findLastIndex((line) => line.startsWith('- '))
  const tag = entry.lines.slice(at).join(' ')
  return /^- Affects: .+ · Existing lessons: .+ · Resolves: .+$/.test(tag)
}

// The entries this branch added, from `git diff -U0`. An added first line that only replaces a removed
// one is an edit to an old entry, not a new entry.
function newEntries(all, diff) {
  const added = []
  for (const hunk of diff.split(/^(?=@@ )/m)) {
    const header = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(hunk)
    if (!header) continue
    const from = Number(header[1])
    const to = from + Number(header[2] ?? 1)
    const inside = all.filter((entry) => entry.start >= from && entry.start < to)
    const replaced = hunk.match(/^-- (?!Affects:)/gm)?.length ?? 0
    added.push(...inside.slice(0, Math.max(0, inside.length - replaced)))
  }
  return added
}

export function checkChangelog(root, { base, files, untracked }, exec = run) {
  const triggers = files.filter((file) => AUTHORING.some((pattern) => pattern.test(file)))
  if (!files.includes(CHANGELOG)) {
    if (!triggers.length) return pass('no authoring change')
    return fail([`no entry in ${CHANGELOG}, but these changed:`, ...triggers])
  }
  const file = path.join(root, CHANGELOG)
  if (!existsSync(file)) return fail([`${CHANGELOG} is missing`])
  const all = entries(readFileSync(file, 'utf8'))
  let fresh = all
  if (!untracked.includes(CHANGELOG)) {
    const result = exec('git', ['diff', '-U0', base, '--', CHANGELOG], root)
    if (result.code !== 0) return crashed(result)
    fresh = newEntries(all, result.stdout)
  }
  const untagged = fresh.filter((entry) => !endsWithTag(entry))
  if (untagged.length) {
    return fail(
      untagged.map(
        (entry) =>
          `line ${entry.start} does not end with "Affects · Existing lessons · Resolves": ${entry.lines[0].slice(0, 60)}`
      )
    )
  }
  if (triggers.length && !fresh.length) {
    return fail([`${CHANGELOG} changed but has no new entry, and these changed:`, ...triggers])
  }
  return pass()
}

export function preflight(target = process.cwd(), exec = run) {
  const top = exec('git', ['rev-parse', '--show-toplevel'], path.resolve(target))
  const root = top.code === 0 ? path.resolve(top.stdout.trim()) : null
  let changes
  let changesError
  if (root) {
    try {
      changes = changedFiles(root, exec)
    } catch (error) {
      changesError = error.message
    }
  }
  const guard = (name, check, needsChanges = false) => {
    let result
    try {
      if (!root) result = unknown(`not a git worktree: ${path.resolve(target)}`)
      else if (needsChanges && !changes) result = unknown(changesError)
      else result = check()
    } catch (error) {
      result = unknown(error.message)
    }
    return { name, ...result }
  }
  return [
    guard('prettier', () => checkPrettier(root, changes.files, exec), true),
    guard('lint', () => checkLint(root, exec)),
    guard('docs:check', () => checkDocs(root, exec)),
    guard('size limit', () => checkSize(root)),
    guard('authoring changelog', () => checkChangelog(root, changes, exec), true),
  ]
}

export function formatTable(rows) {
  const label = { pass: 'pass', fail: 'FAIL', 'could not check': 'COULD NOT CHECK' }
  const width = (values) => Math.max(...values.map((value) => value.length))
  const names = width(rows.map((row) => row.name))
  const statuses = width(Object.values(label))
  const indent = ' '.repeat(names + statuses + 4)
  return rows
    .flatMap((row) => {
      const shown = row.details.slice(0, SHOWN)
      if (row.details.length > SHOWN) shown.push(`…and ${row.details.length - SHOWN} more`)
      const first = `${row.name.padEnd(names)}  ${label[row.status].padEnd(statuses)}  ${shown[0] ?? ''}`
      return [first.trimEnd(), ...shown.slice(1).map((detail) => indent + detail)]
    })
    .join('\n')
}

export const exitCode = (rows) => (rows.every((row) => row.status === 'pass') ? 0 : 1)

// Node gives import.meta.url as the real path; argv[1] may come through a junction or symlink.
export function isMain(argv1, url, realpath = realpathSync) {
  return Boolean(argv1) && realpath(path.resolve(argv1)) === fileURLToPath(url)
}

if (isMain(process.argv[1], import.meta.url)) {
  const rows = preflight(process.argv[2])
  console.log(formatTable(rows))
  process.exitCode = exitCode(rows)
}
