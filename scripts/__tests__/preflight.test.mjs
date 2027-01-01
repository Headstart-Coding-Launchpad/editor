// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  checkChangelog,
  checkDocs,
  checkLint,
  checkPrettier,
  checkSize,
  exitCode,
  formatTable,
  isMain,
  preflight,
  run,
} from '../preflight.mjs'
import { sizeBreaches } from '../size-ratchet.mjs'

const TAG = '  - Affects: python · Existing lessons: no changes needed · Resolves: none'

let root

// A space in the path, as in the real repo folder.
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'pre flight '))
})
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

function write(file, text) {
  const full = path.join(root, file)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text)
}

const answers = (code, stdout = '', stderr = '') => {
  return () => ({ code, stdout, stderr, error: null })
}

describe('size limit', () => {
  const file = (name, lines) => ({ file: name, lines, suppressions: 0, inlineStyles: 0 })
  const base = {
    files: { 'a.js': { lines: 10, suppressions: 0, inlineStyles: 0 } },
    totals: { lines: 12, suppressions: 0, inlineStyles: 0 },
  }

  it('finds a grown file, an untracked file past the smallest, and a grown total', () => {
    const snap = {
      all: [file('a.js', 11), file('b.js', 12)],
      totals: { lines: 23, suppressions: 0, inlineStyles: 0 },
    }
    expect(sizeBreaches(snap, base).map((b) => [b.rule, b.file, b.now - b.limit])).toEqual([
      ['file', 'a.js', 1],
      ['untracked', 'b.js', 2],
      ['total', null, 11],
    ])
  })

  it('says how many lines over and leaves the baseline alone', () => {
    const text = JSON.stringify(base)
    write('src/shared/__tests__/sizeRatchet.baseline.json', text)
    write('src/a.js', 'x\n'.repeat(14))
    const result = checkSize(root)
    expect(result.status).toBe('fail')
    expect(result.details[0]).toBe('project total: 15 lines, limit 12 (3 over)')
    expect(result.details[1]).toBe('a.js: 15 lines, limit 10 (5 over)')
    expect(
      fs.readFileSync(path.join(root, 'src/shared/__tests__/sizeRatchet.baseline.json'), 'utf8')
    ).toBe(text)
  })
})

describe('tool checks', () => {
  beforeEach(() => {
    write('node_modules/prettier/bin/prettier.cjs', '')
    write('node_modules/eslint/bin/eslint.js', '')
    write('scripts/check-docs.mjs', '')
    write('src/a.js', '')
  })

  it('lists unformatted files', () => {
    const exec = answers(
      1,
      '',
      '[\u001b[33mwarn\u001b[39m] src/a.js\n[warn] Code style issues found.\n'
    )
    expect(checkPrettier(root, ['src/a.js'], exec)).toEqual({
      status: 'fail',
      details: ['src/a.js'],
    })
  })

  it('lints the whole tree, not only some folders', () => {
    let asked
    checkLint(root, (command, args) => {
      asked = args
      return answers(0, '[]')()
    })
    expect(asked.slice(1)).toEqual(['--format', 'json', '.'])
  })

  it('lists lint errors and ignores warnings', () => {
    const report = [
      {
        filePath: path.join(root, 'src', 'a.js'),
        messages: [
          { severity: 1, line: 1, message: 'meh' },
          { severity: 2, line: 3, message: 'bad' },
        ],
      },
    ]
    expect(checkLint(root, answers(1, JSON.stringify(report))).details).toEqual(['src/a.js:3 bad'])
  })

  it('never reads a crash as a pass or as a finding', () => {
    for (const exec of [
      answers(1, '', 'Error: Cannot find module'),
      answers(2, '', '[error] boom'),
      answers(0),
      () => ({ code: null, stdout: '', stderr: '', error: 'spawn ENOENT' }),
    ]) {
      expect(checkPrettier(root, ['src/a.js'], exec).status).toBe('could not check')
      expect(checkLint(root, exec).status).toBe('could not check')
      expect(checkDocs(root, exec).status).toBe('could not check')
    }
  })

  it('says when a tool is not installed', () => {
    fs.rmSync(path.join(root, 'node_modules'), { recursive: true })
    expect(checkLint(root, answers(0, '[]')).details[0]).toContain('npm ci')
    expect(checkPrettier(root, ['src/a.js'], answers(0)).status).toBe('could not check')
  })

  it('reads docs:check failures', () => {
    const exec = answers(1, '', 'Documentation checks failed:\n- docs/x.md links to nothing\n')
    expect(checkDocs(root, exec)).toEqual({
      status: 'fail',
      details: ['docs/x.md links to nothing'],
    })
  })
})

describe('authoring changelog', () => {
  const CHANGELOG = 'docs/authoring/CHANGELOG.md'
  const changes = (...files) => ({ base: 'abc', files, untracked: [] })
  const entry = (...body) =>
    ['# Log', '', '## 2027-01-01', '', ...body, '', '- **Old, untagged.**', ''].join('\n')
  // Lines 5 to `last` are the ones this branch added.
  const diff = (last) => answers(0, `@@ -4,0 +5,${last - 4} @@\n`)

  it('needs no entry for other changes', () => {
    expect(checkChangelog(root, changes('src/app/x.js')).status).toBe('pass')
  })

  it('fails when authoring changed and there is no entry', () => {
    const result = checkChangelog(root, changes('docs/authoring/python.md'))
    expect(result.status).toBe('fail')
    expect(result.details).toContain('docs/authoring/python.md')
  })

  it('passes a new entry ending with its tag line, wrapped or not', () => {
    write(CHANGELOG, entry('- **New.**', '  More.', TAG))
    expect(checkChangelog(root, changes(CHANGELOG), diff(7)).status).toBe('pass')
    write(
      CHANGELOG,
      entry(
        '- **New.**',
        '  - Affects: python · Existing lessons: no changes needed ·',
        '  Resolves: none'
      )
    )
    expect(checkChangelog(root, changes(CHANGELOG), diff(7)).status).toBe('pass')
  })

  it('fails a new entry with no tag line, or with text after it', () => {
    write(CHANGELOG, entry('- **New.**', '  More.'))
    expect(checkChangelog(root, changes(CHANGELOG), diff(6)).status).toBe('fail')
    write(CHANGELOG, entry('- **New.**', TAG, '  - One more thing.'))
    expect(checkChangelog(root, changes(CHANGELOG), diff(7)).status).toBe('fail')
  })
})

describe('authoring changelog: which entries must be tagged', () => {
  const CHANGELOG = 'docs/authoring/CHANGELOG.md'
  const changes = (...files) => ({ base: 'abc', files, untracked: [] })
  const log = (...body) => ['# Log', '', '## 2027-01-01', '', ...body, ''].join('\n')

  it('keeps a flush-left tag line with the entry above it', () => {
    write(CHANGELOG, log('- **New.**', TAG.trim()))
    const exec = answers(0, '@@ -4,0 +5,2 @@\n+- **New.**\n')
    expect(checkChangelog(root, changes(CHANGELOG), exec).status).toBe('pass')
  })

  it('wants a new entry, not only an edit to an old one', () => {
    write(CHANGELOG, log('- **Old.**', '  Fixed typo.', TAG))
    const exec = answers(0, '@@ -6 +6 @@\n-  Fixd typo.\n+  Fixed typo.\n')
    const result = checkChangelog(root, changes(CHANGELOG, 'docs/authoring/python.md'), exec)
    expect(result.status).toBe('fail')
  })

  it('lets a typo fix in an old untagged entry through, first line included', () => {
    write(CHANGELOG, log('- **Old.**', '  Fixed typo.'))
    for (const diff of [
      '@@ -6 +6 @@\n-  Fixd typo.\n+  Fixed typo.\n',
      '@@ -5 +5 @@\n-- **Odl.**\n+- **Old.**\n',
    ]) {
      expect(checkChangelog(root, changes(CHANGELOG), answers(0, diff)).status).toBe('pass')
    }
  })

  it('still checks a new entry added beside an edited old first line', () => {
    write(CHANGELOG, log('- **New.**', '', '- **Old.**'))
    const exec = answers(0, '@@ -5 +5,3 @@\n-- **Odl.**\n+- **New.**\n+\n+- **Old.**\n')
    const result = checkChangelog(root, changes(CHANGELOG), exec)
    expect(result.details).toHaveLength(1)
    expect(result.details[0]).toContain('**New.**')
  })
})

describe('run as a command', () => {
  it('still runs when started through a junction or symlink', () => {
    const real = path.resolve(root, 'real', 'preflight.mjs')
    const linked = path.resolve(root, 'link', 'preflight.mjs')
    const realpath = (file) => (file === linked ? real : file)
    expect(isMain(linked, pathToFileURL(real).href, realpath)).toBe(true)
    expect(isMain(path.resolve(root, 'other.mjs'), pathToFileURL(real).href, realpath)).toBe(false)
    expect(isMain(undefined, pathToFileURL(real).href, realpath)).toBe(false)
  })
})

describe('the whole run', () => {
  it('reports every row as could not check outside a git worktree', () => {
    const rows = preflight(root, answers(128, '', 'fatal: not a git repository'))
    expect(rows).toHaveLength(5)
    expect(rows.every((row) => row.status === 'could not check')).toBe(true)
    expect(exitCode(rows)).toBe(1)
  })

  it('cannot check the changed files without origin/main', () => {
    run('git', ['init', '-q'], root)
    const rows = preflight(root)
    expect(rows.find((row) => row.name === 'prettier').status).toBe('could not check')
    expect(rows.find((row) => row.name === 'authoring changelog').status).toBe('could not check')
  })

  it('shows the first few messages and exits 0 only when all pass', () => {
    const rows = [{ name: 'lint', status: 'fail', details: ['1', '2', '3', '4', '5', '6'] }]
    expect(formatTable(rows)).toContain('…and 2 more')
    expect(formatTable(rows)).not.toContain('5')
    expect(exitCode(rows)).toBe(1)
    expect(exitCode([{ name: 'lint', status: 'pass', details: [] }])).toBe(0)
  })
})
