// The size ratchet's rules, shared by src/shared/__tests__/sizeRatchet.test.js (which enforces them)
// and scripts/preflight.mjs (which only reports them). The numbers live in
// sizeRatchet.baseline.json; nothing here writes it.
import fs from 'node:fs'
import path from 'node:path'

const TOP = 10

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name !== '__tests__' && e.name !== 'test') walk(p, out)
    } else if (/\.(js|jsx|ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p)
  }
  return out
}

function measure(file) {
  const text = fs.readFileSync(file, 'utf8')
  return {
    lines: text.split('\n').length,
    suppressions: (text.match(/eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck/g) || [])
      .length,
    inlineStyles: (text.match(/style=\{\{/g) || []).length,
  }
}

export function snapshot(srcDir) {
  const all = walk(srcDir).map((f) => ({
    file: path.relative(srcDir, f).split(path.sep).join('/'),
    ...measure(f),
  }))
  const totals = { lines: 0, suppressions: 0, inlineStyles: 0 }
  for (const m of all) for (const k of Object.keys(totals)) totals[k] += m[k]
  const files = {}
  ;[...all]
    .sort((a, b) => b.lines - a.lines)
    .slice(0, TOP)
    .forEach(({ file, ...m }) => (files[file] = m))
  return { files, totals, all }
}

// Every way `snap` breaks `base`, as { rule, file, key, now, limit }. `rule` is 'file' (a tracked
// file grew), 'untracked' (another file passed the smallest tracked one) or 'total'.
export function sizeBreaches(snap, base) {
  const breaches = []
  const byFile = Object.fromEntries(snap.all.map((m) => [m.file, m]))
  const check = (rule, file, now, limits) => {
    for (const key of Object.keys(limits)) {
      // Written this way round so a missing or non-numeric figure counts as a breach.
      if (!(now[key] <= limits[key])) {
        breaches.push({ rule, file, key, now: now[key], limit: limits[key] })
      }
    }
  }

  for (const [file, limits] of Object.entries(base.files)) {
    check('file', file, byFile[file] || { lines: 0, suppressions: 0, inlineStyles: 0 }, limits)
  }
  const smallest = Math.min(...Object.values(base.files).map((f) => f.lines))
  for (const m of snap.all) {
    if (!base.files[m.file]) check('untracked', m.file, m, { lines: smallest })
  }
  check('total', null, snap.totals, base.totals)
  return breaches
}

export function describeBreach({ file, key, now, limit }) {
  const name = { lines: 'lines', suppressions: 'suppressions', inlineStyles: 'inline styles' }[key]
  return `${file ?? 'project total'}: ${now} ${name}, limit ${limit} (${now - limit} over)`
}
