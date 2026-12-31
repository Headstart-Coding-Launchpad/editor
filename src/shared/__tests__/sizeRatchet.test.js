// Size ratchet: the biggest source files may only get smaller, never bigger.
// Counts per file: lines, eslint/ts suppression comments, inline style={{ uses.
// To lower the baseline after a cleanup: UPDATE_SIZE_RATCHET=1 npx vitest run src/shared/__tests__/sizeRatchet.test.js
// and commit sizeRatchet.baseline.json. Never raise a number to make this pass; split the file instead.
// Project total lines raised 24 Nov by Ryan for the code_lines quiz (+318: 213320 -> 213638,
// of which +52 are the code-review fixes).
// Raised 26 Nov 09:56 (Ryan OK) for the tutor highlight note rows and Pin (+88: 213668 -> 213756,
// after trimming 13 dead lines and compacting 5 in the files touched).
// Raised again 26 Nov (same Ryan OK) for the code-review fixes (+54: 213756 -> 213810, after
// shortening the module header by 9).
// And again 26 Nov (same Ryan OK) for the browser-pass fixes (+29: 213810 -> 213839).
// And for the tutor-side fixes (+24: 213839 -> 213863), same Ryan OK.
// And for Drop pin following the student's typing (+21: 213863 -> 213884), same Ryan OK.
// And for the compact Pin row at 1366 (+2: 213884 -> 213886), same Ryan OK.
// Raised 27 Nov 13:22 (Ryan: "ok rachet sprites") for Scratch sprites surviving a peer view (+96: 213886 -> 213982, with the code-review fixes).
// Raised 28 Nov 13:09 (Ryan: "Yes merge arcade") for Arcade emoji sprites and the Python preload (+34: 213982 -> 214016).
// Raised 28 Nov 16:17 (Ryan: "Yes merge caddy", the carry ask) for Arcade drawings following to the next task (+96: 214016 -> 214112).
// Raised 30 Nov 10:35 (Ryan: "yes merge hint rows") for line hints as rows under their line (+22: 214112 -> 214134).
// Raised 30 Nov 11:30 (Ryan: "yes merge touch keys") for the Python key row only on touch (+43: 214134 -> 214177).
// Raised 30 Nov 14:00 (Ryan: "yes merge check badge") for the Admin lesson check badge (+411: 214177 -> 214588).
// Raised 28 Nov (Ryan OK 28 Nov, at most 250 lines) for ordinary Python semantics and its review fixes
// (+247: 213982 -> 214229).
// Last review round of the same change, inside the same OK (+3: 214229 -> 214232).
// Ryan OK 1 Dec 2026: 'Can we merge all at 6pm please?' (colour tap +617, python fix, python load retry).
// The combined tree, measured (+911 on main: 214588 -> 215499).
// Ryan OK 1 Dec 2026: 'Yes merge fixes' (live view reconnect, beat stop, tempo 10-480; +130: 215499 -> 215629).
// Ryan OK 1 Dec 2026: 'yes merge build noises' (Beat Maker noises: 215629 -> 215954).
// Ryan OK 1 Dec 2026: 'Yes merge scratch fixes' (Scratch loading, tutor answer view and work-loss fixes: totals 215954 -> 216192, useStudentCodeState.js 3997 -> 4041, TeacherView.jsx 1774 -> 1785).
// Ryan OK 2 Dec 2026: 'Yes merge all!' (Scratch sprite saving, Reveal solution, modal selection fix, tutor pins and note bubbles: totals 216192 -> 217127).
// Ryan OK 3 Dec 2026: 'Yes merge cursor fix' (tutor cursor and pins stay put as a child's code updates: 217127 -> 217197).
// Ryan OK 3 Dec 2026: 'Yes build bars, and yes build logo f please' (logo F and un-squashed top bars: 217197 -> 217289, +92).
// Ryan OK 3 Dec 2026: 'yes logo size' (slim two-row phone bar and logo review fixes: 217289 -> 217439).
// Ryan OK 3 Dec 2026: 'Yes feedback size' (kinder falling words, tutor got/missed words, side quests,
// two tutor badges: 217197 -> 217276).
// Ryan OK 3 Dec 2026: 'Yes file size' (playground Open file and Save file: 217518 -> 217726).
// Ryan OK 3 Dec 2026: 'Yes tabs size' (idea tabs in the What to change box: 217726 -> 217907).
// Ryan OK 9 Dec 2026: 'Yes merge playground carry' (lesson end opens the playground with the child's final code: 217907 -> 218126, +219).
// Ryan OK 4 Dec 2026 10:02 ('Yes build check ro w', about +150) and 10 Dec 2026 ('Yes all'/'start them all', merge check row): Turtle run checks and the Builder check row, +143 on main's 218398 -> 218541, useStudentCodeState.js 4041 -> 4044.
// Ryan OK 11 Dec 2026 (handoff 473, 'raise the size baseline by 20'): inert leaving slide and picture copy, 218541 -> 218566 (+25).
// Ryan OK 11 Dec 2026 (handoff 491, phone fixes, at most +476 in all): fix/phone-python-hint, 218566 -> 218590 (+24).
// Ryan OK 11 Dec 2026 (handoff 491): fix/phone-small-fixes, 218590 -> 218623 (+33; running total +57 of 476).
// Ryan OK 11 Dec 2026 (handoff 491): fix/phone-keys-rows, 218623 -> 218674 (+51; running total +108 of 476).
// Ryan OK 11 Dec 2026 (handoff 491): fix/phone-scratch-landscape, 218674 -> 218859 (+185; running total +293 of 476); LessonTaskContent.jsx (1589) now tracked in the top 10 in place of station.js.
// Ryan OK 14 Dec 2026 (copy-box sketch, at most +130): feature/copy-box-notes, Indent note and #@yours row, 218859 -> 218979 (+120); review fixes -> 218989 (+130).
// Ryan OK 14 Dec 2026 (quiz fit mock-ups, at most +150): feature/quiz-fit-layout, 218989 -> 219102 (+113); feedback fix -> 219111 (+122).
// Ryan OK 17 Dec 2026 (handoff 499, 'Yes merge tutor work', at most +870 across two branches): feature/tutor-ui-fixes, 219114 -> 219658 (+544)
// Ryan OK 17 Dec 2026 (handoff 499, 'Yes merge tutor work', second branch of +870 in all): feature/tutor-view-falling-words-clicked-in, 219658 -> 219976 (+318 lines)
// Ryan OK 19 Dec 2026 ('yes slide code size'): fix/info-slide-code-width, 219976 -> 219988 (+12).
// Ryan OK 21 Dec 2026 ('Yes merge electronics'): feature/electronics-parity, locked lines, What to change box, error help and the part panel fix, 219988 -> 220183 (+195).
// Ryan OK 22 Dec 2026 ('Yes merge short links', up to +12): feature/short-solo-links, 220183 -> 220195 (+12).
// Ryan OK 22 Dec 2026 ('Yes merge code fix', about +120): fix/live-code-loss-small, 220195 -> 220316 (+121), useStudentCodeState.js 4044 -> 4084.
// Ryan OK 22 Dec 2026 ('All three'): feature/recording-mode, feature/electronics-wire-tidy and feature/scratch-add-select-checks, 220316 -> 222130 (+1814), ScratchWorkspace.jsx 4963 -> 5013 (+50), LessonTaskContent.jsx 1589 -> 1590 (+1).
// Ryan OK 23 Dec 2026 ('Yes merge video player'): feature/solo-recording-parts, 222130 -> 222748 (+618).
// Ryan OK 23 Dec 2026 ('Merge all, merge bing fix , merge join line'): fix/scratch-hint-order, 222748 -> 222798 (+50), ScratchWorkspace.jsx 5013 -> 5019, LessonTaskContent.jsx 1590 -> 1592.
// Ryan OK 23 Dec 2026 ('yes merge indent fix', +123; 'Yes merge click fix', +133; python bar fix): batch 2, totals in sizeRatchet.baseline.json.
// Ryan OK 23 Dec 2026 ('yes playground drag only, size 55'): feature/playground-scrub-files, 223055 -> 223110 (+55).
// Ryan OK 23 Dec 2026 ('Yes merge sandbox', +100; 'Yes merge scratch fixes'): batch 3, 223110 -> 223185 (+75 net).
// Ryan OK 23 Dec 2026 ('yes merge sound hint', +39): fix/scratch-sound-hint, 223185 -> 223224, useStudentCodeState.js 4168 -> 4169.
// Ryan OK 24 Dec 2026 ('yes category buttons live yes modal live', +193 and +317): 223224 -> 223728 (+504).
// Ryan OK 24 Dec 2026 ('yes video taster live', about +120): feature/video-taster, 223728 -> 223845 (+117).
// Ryan OK 26 Dec 2026 ('yes merge crash flag', +28): fix/crash-flag, 223845 -> 223873 (+28).
// Ryan OK 28 Dec 2026 ('yes switch today', +69): feature/custom-domain, 223873 -> 223942 (+69).
// Ryan OK 28 Dec 2026 ('Yes merge recording', +599): feature/recording-start, 223942 -> 224541 (+599).
// Ryan OK 28 Dec 2026 ('Yes merge pop', +369): feature/electronics-pop-glow, 224541 -> 224910 (+369).
// Ryan OK 28 Dec 2026 ('Yes merge variable', +188): feature/variable-made, 224910 -> 225098 (+188).
// Ryan OK 28 Dec 2026 ('Yes merge strip'): feature/recording-strip, the teleprompter strip, 225098 -> 225994 (+896).
// Ryan OK 29 Dec 2026 ('yes merge removed child', up to +60): fix/removed-child, 225994 -> 226048 (+54), useStudentCodeState.js 4141 -> 4144.
// Ryan OK 29 Dec 2026 ('Yes merge class fixes', +40): integrate/class-fixes-29-dec, 226048 -> 226088.
// Ryan OK 29 Dec 2026 ('yes merge bring back', asked as +219): feature/bring-back-simple, 226088 -> 226307, useStudentCodeState.js 4144 -> 4187.
// Ryan OK 29 Dec 2026 ('Yes merge small fixes', asked as +36): integrate/small-fixes-29-dec, 226307 -> 226343.
// Ryan OK 30 Dec 2026 ('Cool yes merge class link', asked as +33): fix/class-link-rejoin, 226343 -> 226376.
// Ryan OK 30 Dec 2026 ('Yes merge scratch', asked as +206): feature/scratch-room, 226376 -> 226582, ScratchWorkspace.jsx 5087 -> 5120, LessonTaskContent.jsx 1583 -> 1642.
// Ryan OK 31 Dec 2026 ('Yes merge carry', asked as +21): fix/scratch-carry-push, 226582 -> 226603, useStudentCodeState.js 4187 -> 4208.
// Ryan OK 31 Dec 2026 ('Yes merge variables' +101, 'Yes merge loading' +44): integrate/31-dec, 226603 -> 226748, ScratchWorkspace.jsx 5120 -> 5161, useStudentCodeState.js 4208 -> 4211, StudentModal.jsx 2575 -> 2579.
// Ryan OK 31 Dec 2026 ('yes merge deck', asked as about 1,400): feature/stream-deck, 226748 -> 228105, StudentView.jsx 2506 -> 2446, TeacherView.jsx 1782 -> 1750.
// Ryan OK 31 Dec 2026 ('Yes Roblox live', asked as +1,608): feature/roblox-step1, 228105 -> 229713, TeacherView.jsx 1750 -> 1812, StudentView.jsx 2446 -> 2452; 3 exhaustive-deps suppressions and 1 inline style.
// Ryan OK 31 Dec 2026 ('Yes roblox two live', asked as +246): feature/roblox-step2, 229713 -> 229959.
// Ryan OK 31 Dec 2026 ('Yes panel live', asked as +87): feature/roblox-step3, 229959 -> 230046.
// Ryan OK 31 Dec 2026 ('Yes recording live', asked as +615): feature/live-recording, 230046 -> 230661.
// Ryan OK 31 Dec 2026 ('yes merge arcade', asked as +4): fix/arcade-watched-restore, 230661 -> 230665.
// Ryan OK 31 Dec 2026 ('yes checks live', asked as +682): feature/roblox-checks, 230665 -> 231347.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const SRC = path.resolve(__dirname, '..', '..')
const BASELINE = path.join(__dirname, 'sizeRatchet.baseline.json')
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

function snapshot() {
  const all = walk(SRC).map((f) => ({
    file: path.relative(SRC, f).split(path.sep).join('/'),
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

describe('size ratchet', () => {
  const snap = snapshot()
  if (process.env.UPDATE_SIZE_RATCHET) {
    fs.writeFileSync(
      BASELINE,
      JSON.stringify({ files: snap.files, totals: snap.totals }, null, 2) + '\n'
    )
  }
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'))
  const byFile = Object.fromEntries(snap.all.map((m) => [m.file, m]))

  for (const [file, b] of Object.entries(base.files)) {
    it(`${file} does not grow`, () => {
      const now = byFile[file] || { lines: 0, suppressions: 0, inlineStyles: 0 }
      expect(now.lines).toBeLessThanOrEqual(b.lines)
      expect(now.suppressions).toBeLessThanOrEqual(b.suppressions)
      expect(now.inlineStyles).toBeLessThanOrEqual(b.inlineStyles)
    })
  }

  it('no other file grows past the smallest tracked file', () => {
    const limit = Math.min(...Object.values(base.files).map((f) => f.lines))
    const over = snap.all.filter((m) => !base.files[m.file] && m.lines > limit).map((m) => m.file)
    expect(over).toEqual([])
  })

  it('project totals do not grow', () => {
    for (const k of Object.keys(base.totals))
      expect(snap.totals[k]).toBeLessThanOrEqual(base.totals[k])
  })
})
