// @vitest-environment node
import { describe, it, expect, afterAll } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { changesSince, formatChanges, parseChangelog } from './changes.mjs'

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
    const untagged = all.filter((e) => e.date > '2026-09-29' && !(e.affects && e.existingLessons))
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

  it('rejects a commit git does not know', () => {
    expect(() => changesSince('no-such-ref')).toThrow(/no-such-ref/)
    expect(() => changesSince('--output=x')).toThrow(/--output=x/)
  })

  it('prints text with each date once per entry', () => {
    const text = formatChanges(changesSince('2026-10-09', { text: SAMPLE }))
    expect(text).toContain('## 2026-12-03\n\n- **Second.**')
    expect(formatChanges([])).toBe('No changelog entries since then.\n')
  })
})

describe('through a junction to the cli folder', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'cli-junction-'))
  const link = join(tmp, 'cli')
  symlinkSync(cliDir, link, 'junction')
  // Remove the link itself first; never a recursive delete over a junction.
  afterAll(() => {
    unlinkSync(link)
    rmdirSync(tmp)
  })

  it('finds the changelog and the git history from another folder', () => {
    const url = pathToFileURL(join(link, 'changes.mjs')).href
    const code = `const m = await import(${JSON.stringify(url)});
      process.stdout.write(JSON.stringify([m.changesSince('2026-01-01').length, m.changesSince('HEAD').length]))`
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd: tmp,
      encoding: 'utf8',
    })
    const [all, sinceHead] = JSON.parse(out)
    expect(all).toBeGreaterThan(100)
    expect(sinceHead).toBeLessThan(5)
  })
})
