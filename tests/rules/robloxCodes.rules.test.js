import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { contexts, createTestEnvironment, STUDENT_ID } from './setup.js'

// The class code for the Roblox Studio panel and the fields the panel writes
// (docs/architecture/roblox-panel.md).
const HOUR = 3_600_000
const CODE = 'robloxCodes/KMTR'

let testEnv
let as

beforeAll(async () => {
  testEnv = await createTestEnvironment()
  as = contexts(testEnv)
})
afterAll(async () => {
  await testEnv?.cleanup()
})
beforeEach(async () => {
  await testEnv.clearDatabase()
})

const ref = (ctx, path) => ctx.database().ref(path)
const tutor = (handle) =>
  testEnv.authenticatedContext(`teacher-${handle ?? 'none'}`, {
    role: 'teacher',
    ...(handle ? { handle } : {}),
  })
const code = (handle, extra = {}) => ({
  sessionKey: handle ? `pads~${handle}` : 'pads',
  lessonId: 'pads',
  tutorUid: `teacher-${handle ?? 'none'}`,
  createdAt: Date.now(),
  expiresAt: Date.now() + 12 * HOUR,
  live: { state: 'waiting', taskId: 1, paused: false },
  lesson: '{"id":"pads"}',
  ...extra,
})
const seed = (path, value) =>
  testEnv.withSecurityRulesDisabled((ctx) => ctx.database().ref(path).set(value))

describe('robloxCodes: the tutor', () => {
  it('makes, updates and removes a code for their own class', async () => {
    await assertSucceeds(ref(tutor('sam'), CODE).set(code('sam')))
    await assertSucceeds(
      ref(tutor('sam'), `${CODE}/live`).set({ state: 'active', taskId: 'two', paused: true })
    )
    await assertSucceeds(ref(tutor('sam'), `${CODE}/lesson`).set('{}'))
    await assertSucceeds(ref(tutor('sam'), CODE).remove())
    await assertSucceeds(ref(tutor('ryan'), CODE).set(code(null, { tutorUid: 'teacher-ryan' })))
  })

  it('cannot make one for another tutor’s class, or in another tutor’s name', async () => {
    await assertFails(ref(tutor('sam'), CODE).set(code('ryan')))
    await assertFails(ref(tutor('sam'), CODE).set(code(null)))
    await assertFails(ref(tutor(null), CODE).set(code('sam')))
    await assertFails(ref(tutor('sam'), CODE).set(code('sam', { tutorUid: 'teacher-jo' })))
    await assertSucceeds(ref(as.admin, CODE).set(code('sam', { tutorUid: 'admin-1' })))
  })

  it('takes over a code only when it has expired', async () => {
    await seed(CODE, code('jo'))
    await assertFails(ref(tutor('sam'), CODE).set(code('sam')))
    await assertFails(ref(tutor('sam'), CODE).remove())
    await assertFails(ref(tutor('sam'), `${CODE}/live/paused`).set(true))
    await seed(CODE, code('jo', { expiresAt: Date.now() - 1000 }))
    await assertSucceeds(ref(tutor('sam'), CODE).set(code('sam')))
  })

  it('cannot bring back part of a removed code with a late write', async () => {
    await assertFails(ref(tutor('sam'), `${CODE}/live`).set(code('sam').live))
    await assertFails(ref(as.admin, `${CODE}/live`).set(code('sam').live))
  })

  it('keeps the shape: letters, 12 hours, known states, a capped lesson, nothing extra', async () => {
    const sam = tutor('sam').database()
    for (const bad of ['KMT', 'KMTRS', 'KMTA', 'kmtr', 'KM1R']) {
      await assertFails(sam.ref(`robloxCodes/${bad}`).set(code('sam')))
    }
    for (const bad of [
      { expiresAt: Date.now() + 13 * HOUR },
      { live: { state: 'ended', taskId: 1, paused: false } },
      { live: { state: 'active', taskId: true, paused: false } },
      { live: null },
      { lesson: 'x'.repeat(100_001) },
      { lesson: null },
      { names: 'Mia' },
    ]) {
      await assertFails(sam.ref(CODE).set(code('sam', bad)))
    }
    await assertSucceeds(sam.ref(CODE).set(code('sam', { lesson: 'x'.repeat(100_000) })))
  })
})

describe('robloxCodes: a child', () => {
  it('reads a code they know, never an expired one or the list, and writes none', async () => {
    await assertSucceeds(ref(as.student, CODE).once('value'))
    await seed(CODE, code('sam'))
    await assertSucceeds(ref(as.student, CODE).once('value'))
    await assertFails(ref(as.anonymous, CODE).once('value'))
    await assertFails(ref(as.student, 'robloxCodes').once('value'))
    await assertFails(ref(tutor('sam'), 'robloxCodes').once('value'))
    await assertFails(ref(as.student, CODE).set(code('sam')))
    await assertFails(ref(as.student, `${CODE}/live/taskId`).set(3))
    await seed(CODE, code('sam', { expiresAt: Date.now() - 1000 }))
    await assertFails(ref(as.student, CODE).once('value'))
    await assertSucceeds(ref(tutor('jo'), CODE).once('value'))
  })
})

describe('the session', () => {
  const session = 'sessions/pads~sam'
  const me = `${session}/students/${STUDENT_ID}`
  const now = { '.sv': 'timestamp' }

  it('lets only its tutor set the class code', async () => {
    await assertSucceeds(ref(tutor('sam'), `${session}/classCode`).set('KMTR'))
    await assertFails(ref(tutor('sam'), `${session}/classCode`).set('nope'))
    await assertFails(ref(as.student, `${session}/classCode`).set('KMTR'))
  })

  it('lets the panel write what the contract says', async () => {
    await assertSucceeds(
      ref(as.student, me).update({
        displayName: 'Mia',
        joinedAt: now,
        firstJoinedAt: now,
        online: true,
        client: 'studio',
        panelVersion: '1.0.0',
        panelSeenAt: now,
      })
    )
    await assertSucceeds(ref(as.student, `${me}/panelSteps/3/ticks`).set([true, false, false]))
    await assertSucceeds(ref(as.student, `${me}/panelSteps/3/doneAt`).set(now))
    await assertSucceeds(ref(as.student, `${me}/panelSteps/3/doneAt`).remove())
    await assertSucceeds(ref(as.student, me).update({ needsHelp: true, helpSeenAt: null }))
    await assertSucceeds(
      ref(as.student, me).update({
        currentAnswer: 'a',
        currentDraft: null,
        lastRunStatus: 'submitted',
        lastRunAt: now,
        checkPassed: null,
      })
    )
    await assertSucceeds(
      ref(as.student, `${session}/attemptLog/${STUDENT_ID}/1`).push({
        submission: 'a',
        attemptNumber: 1,
        retries: 0,
        loggedAt: now,
      })
    )
  })

  it('lets the 1.1 panel send an answer with its try, a draft, and that a hint is showing', async () => {
    const answer = (uid) => ({
      [`students/${uid}/currentAnswer`]: 'how fast you walk',
      [`students/${uid}/currentDraft`]: null,
      [`students/${uid}/lastRunStatus`]: 'submitted',
      [`students/${uid}/lastRunAt`]: now,
      [`students/${uid}/checkPassed`]: null,
      [`attemptLog/${uid}/4/p0001-a1`]: {
        submission: 'how fast you walk',
        attemptNumber: 1,
        retries: 0,
        loggedAt: now,
      },
    })
    await assertSucceeds(ref(as.student, session).update(answer(STUDENT_ID)))
    await assertFails(ref(as.student, session).update(answer('someone-else')))
    const hint = { text: 'Line 5.', taskId: '4', at: now }
    await assertSucceeds(ref(tutor('sam'), `${me}/teacherHint`).set(hint))
    await assertSucceeds(
      ref(as.student, me).update({
        currentDraft: { taskId: 4, text: 'how fast', at: now },
        studentHint: { ...hint, source: 'override', failStreak: 0 },
      })
    )
    await assertSucceeds(ref(as.student, `${me}/studentHint`).remove())
  })

  // Panel 1.3: the website's own fields for code and checks, so no new rules.
  it('lets the 1.3 panel send its scripts, and a check with its try', async () => {
    const scripts = { 'Pad › PadScript': 'local pad = script.Parent' }
    await assertSucceeds(
      ref(as.student, me).update({ currentFiles: scripts, currentActiveFile: 'Pad › PadScript' })
    )
    await assertSucceeds(ref(as.student, me).update({ currentActiveFile: 'another script' }))
    await assertFails(ref(as.student, `${me}/currentFiles`).set({ PadScript: 'x'.repeat(200_001) }))
    const text = 'Line 5 has a typo. Look for a missing bracket or quote.'
    const check = (uid) => ({
      [`students/${uid}/checkPassed`]: false,
      [`students/${uid}/lastRunStatus`]: 'error',
      [`students/${uid}/lastRunAt`]: now,
      [`students/${uid}/lastRunError`]: text,
      [`students/${uid}/studentHint`]: {
        text,
        source: 'check',
        failStreak: 1,
        taskId: '3',
        at: now,
      },
      [`students/${uid}/panelSteps/3/ticks`]: [true, true, false],
      [`attemptLog/${uid}/3/p0001-a1`]: {
        submission: 'Checked in Roblox Studio',
        passed: false,
        suggestion: text,
        error: true,
        attemptNumber: 1,
        retries: 0,
        loggedAt: now,
      },
    })
    await assertSucceeds(ref(as.student, session).update(check(STUDENT_ID)))
    await assertFails(ref(as.student, session).update(check('someone-else')))
  })

  // Panel 1.4, "point at a line": both fields fit the rules already live, so no new ones.
  it('lets the tutor point at a line, and only that child’s panel answer', async () => {
    const pointer = {
      id: 'mjuolvk0',
      file: 'Pad › PadScript',
      line: 5,
      text: '',
      above: 'pad.Touched:Connect(function(hit)',
      gap: 1,
      taskId: '3',
      at: Date.now(),
    }
    const point = { teacherPointer: pointer, studentPointer: null }
    await assertSucceeds(ref(tutor('sam'), me).update(point))
    await assertFails(ref(tutor('jo'), me).update(point))
    const answer = { studentPointer: { to: pointer.id, state: 'shown', line: 5, at: now } }
    await assertSucceeds(ref(as.student, me).update(answer))
    const other = `${session}/students/someone-else`
    await assertFails(ref(as.student, other).update(answer))
    await assertFails(ref(as.student, other).update({ teacherPointer: pointer }))
    await assertSucceeds(ref(as.student, `${me}/studentPointer`).remove())
    await assertSucceeds(
      ref(tutor('sam'), me).update({ teacherPointer: null, studentPointer: null })
    )
  })

  it('refuses the wrong shapes', async () => {
    for (const [field, bad] of [
      ['client', 'web'],
      ['panelVersion', 'x'.repeat(21)],
      ['panelSeenAt', Date.now() + HOUR],
      ['panelSteps/3/ticks/0', 'yes'],
      ['panelSteps/3/ticks/6', true],
      ['panelSteps/3/note', 'hi'],
      ['panelSteps/3/doneAt', 'now'],
    ]) {
      await assertFails(ref(as.student, `${me}/${field}`).set(bad))
    }
  })

  // Panel 1.2: the child's own award card, and the class's coding moments slide.
  it('lets the panel read the class’s badges and names, and give no one a badge', async () => {
    const award = { status: 'awarded', source: 'manual', decidedAt: now }
    const mine = `${session}/badges/${STUDENT_ID}/bug_hunter`
    await assertSucceeds(ref(tutor('sam'), mine).set(award))
    await assertSucceeds(ref(as.student, `${session}/badges`).get())
    await assertSucceeds(ref(as.student, `${session}/students/someone-else/displayName`).get())
    await assertFails(ref(as.student, `${session}/badges/${STUDENT_ID}/code_builder`).set(award))
    await assertFails(ref(as.student, mine).remove())
  })

  it('lets only the tutor say they are on it; the child can clear it', async () => {
    await assertFails(ref(as.student, `${me}/helpSeenAt`).set(now))
    await assertSucceeds(ref(tutor('sam'), `${me}/helpSeenAt`).set(now))
    await assertSucceeds(ref(as.student, `${me}/helpSeenAt`).remove())
  })
})
