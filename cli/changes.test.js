// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdtempSync, readFileSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { asksForData, changesSince, formatChanges, parseChangelog } from './changes.mjs'

const cliDir = dirname(fileURLToPath(import.meta.url))
const real = readFileSync(join(cliDir, '../docs/authoring/CHANGELOG.md'), 'utf8')

const SAMPLE = [
  '# Lesson Authoring Changelog',
  '## Entry format',
  '- Affects: <areas> · Existing lessons: <what> ·',
  '## 2026-12-03',
  '',
  '- **A wrapped bold title that runs over',
  '  two lines.** Body.',
  '- Affects: python (Stage), cli · Existing lessons: no changes needed (a task',
  '  keeps working) · Resolves: none',
  '',
  '- **Second.** Nested tag.',
  '  - Affects: scratch · Existing',
  '    lessons: add `x` \u00c2\u00b7',
  '    Resolves: authoring-requests/2026-11-05-a.md',
  '## 2026-10-09',
  '',
  '### A heading entry',
  '',
  '- **Not a new entry.** Detail.',
  '- Affects: all · Existing lessons: none · Resolves: none',
  '',
  '- **Added after the tag.** Its own entry.',
  '## 2026-08-18 (2)',
  '',
  '### Old and untagged',
  '',
  '- detail',
].join('\r\n')

describe('parseChangelog', () => {
  const entries = parseChangelog(SAMPLE)

  it('splits bullet and heading entries, newest first, skipping the preamble', () => {
    expect(entries.map((e) => [e.date, e.title])).toEqual([
      ['2026-12-03', 'A wrapped bold title that runs over two lines.'],
      ['2026-12-03', 'Second.'],
      ['2026-10-09', 'A heading entry'],
      ['2026-10-09', 'Added after the tag.'],
      ['2026-08-18', 'Old and untagged'],
    ])
    expect(entries[2].body).toContain('Not a new entry.')
    expect(entries[0].body).not.toContain('\r')
  })

  it('reads wrapped and nested tag lines, and leaves untagged entries null', () => {
    expect(entries[0]).toMatchObject({
      affects: 'python (Stage), cli',
      existingLessons: 'no changes needed (a task keeps working)',
      resolves: 'none',
    })
    expect(entries[1]).toMatchObject({
      affects: 'scratch',
      existingLessons: 'add `x`',
      resolves: 'authoring-requests/2026-11-05-a.md',
    })
    expect(entries[4]).toMatchObject({ affects: null, existingLessons: null, resolves: null })
  })

  it('tags every entry of the real changelog since tagging began', () => {
    const all = parseChangelog(real)
    const untagged = all.filter(
      (e) => (e.date > '2026-09-29' || e.affects) && !(e.affects && e.existingLessons && e.resolves)
    )
    expect(untagged.map((e) => `${e.date} ${e.title}`)).toEqual([])
    expect(all.filter((e) => e.body.includes(String.fromCharCode(92) + 'n- **'))).toEqual([])
    expect(all.at(-1).date).toBe('2026-07-29')
  })
})

describe('changesSince', () => {
  it('lists entries dated after a date', () => {
    const dates = changesSince('2026-10-09', { text: SAMPLE }).map((e) => e.date)
    expect(dates).toEqual(['2026-12-03', '2026-12-03'])
  })

  it('lists entries added or edited since a commit', () => {
    const old = SAMPLE.slice(SAMPLE.indexOf('## 2026-10-09')).replace('- detail', '- was')
    const git = (rev) => (expect(rev).toBe('abc1234'), old)
    const titles = changesSince('abc1234', { text: SAMPLE, git }).map((e) => e.title)
    expect(titles).toEqual([
      'A wrapped bold title that runs over two lines.',
      'Second.',
      'Old and untagged',
    ])
  })

  it('treats double-encoded punctuation and emoji as unchanged, and prints it repaired', () => {
    // UTF-8 bytes read as Windows-1252, as many older entries were later saved.
    const clean = '· … → × \u{1f512} \u{1f5fa}️ “x”'
    const broken = ['Â· â€¦ â†’ Ã— ðŸ”’', 'ðŸ—ºï¸\u008f â€œxâ€\u009d'].join(' ')
    const at = (body) => `## 2026-10-01\n\n- **Entry.** ${body}\n`
    expect(changesSince('abc1234', { text: at(broken), git: () => at(clean) })).toEqual([])
    expect(changesSince('2026-01-01', { text: at(broken) })[0].body).toBe(`- **Entry.** ${clean}`)
    const french = 'Château, Â and ×…'
    expect(parseChangelog(at(french))[0].body).toContain(french)
  })

  it('prints data only when a format flag is typed', () => {
    const run = ['node', 'cli.mjs', 'lessons', 'changes', '--since', 'HEAD']
    expect(asksForData(run)).toBe(false)
    for (const flag of [['--format', 'json'], ['-f', 'json'], ['--format=yaml'], ['--yaml']]) {
      expect(asksForData([...run, ...flag])).toBe(true)
    }
  })

  it('rejects a commit git does not know, quoting git', () => {
    expect(() => changesSince('no-such-ref')).toThrow(/no-such-ref[\s\S]*git: fatal:/)
    expect(() => changesSince('--output=x')).toThrow(/--output=x/)
  })

  it('prints text with each date once per entry', () => {
    const text = formatChanges(changesSince('2026-10-09', { text: SAMPLE }))
    expect(text).toContain('## 2026-12-03\n\n- **Second.**')
    expect(formatChanges([])).toBe('No changelog entries since then.\n')
  })
})

describe('through a junction to the cli folder', () => {
  let tmp
  let link
  beforeAll(() => {
    tmp = mkdtempSync(join(tmpdir(), 'cli-junction-'))
    link = join(tmp, 'cli')
    symlinkSync(cliDir, link, 'junction')
  })
  // Remove only the link (lstat never follows it), then the empty folder; nothing recursive.
  afterAll(() => {
    if (link && lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(link)
    if (tmp) rmdirSync(tmp)
  })

  it('finds the changelog and the git history from another folder', () => {
    const url = pathToFileURL(join(link, 'changes.mjs')).href
    const code = `const m = await import(${JSON.stringify(url)});
      process.stdout.write(JSON.stringify([m.changesSince('2026-01-01').length, m.changesSince('HEAD').length]))`
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd: tmp,
      encoding: 'utf8',
    })
    // The same answers as from here, whatever is uncommitted in the changelog.
    const here = [changesSince('2026-01-01').length, changesSince('HEAD').length]
    expect(here[0]).toBeGreaterThan(100)
    expect(JSON.parse(out)).toEqual(here)
  })
})
