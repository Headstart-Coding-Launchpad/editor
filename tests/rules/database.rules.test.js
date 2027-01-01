import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { contexts, createTestEnvironment, OTHER_STUDENT_ID, STUDENT_ID } from './setup.js'

const LESSON = 'lesson-1'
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

describe('sessions', () => {
  it('lets signed-in students read a lesson session, but not signed-out visitors (#288)', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) =>
      ref(ctx, `sessions/${LESSON}`).set({ state: 'active' })
    )
    await assertSucceeds(ref(as.student, `sessions/${LESSON}`).get())
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}`).get())
    await assertFails(ref(as.anonymous, `sessions/${LESSON}`).get())
  })

  it('only lets admins list every session', async () => {
    await assertFails(ref(as.teacher, 'sessions').get())
    await assertFails(ref(as.student, 'sessions').get())
    await assertSucceeds(ref(as.admin, 'sessions').get())
  })

  it('lets teachers and admins write session-level fields, but not students', async () => {
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/state`).set('active'))
    await assertSucceeds(ref(as.admin, `sessions/${LESSON}/currentTaskId`).set(2))
    await assertFails(ref(as.student, `sessions/${LESSON}/state`).set('ended'))
    await assertFails(ref(as.anonymous, `sessions/${LESSON}/state`).set('ended'))
  })

  it('lets any signed-in user register a joining presence marker', async () => {
    const marker = `sessions/${LESSON}/joiningStudents/temp-1`
    await assertSucceeds(ref(as.student, marker).set({ joinedAt: 1000 }))
    await assertFails(ref(as.anonymous, marker).set({ joinedAt: 1000 }))
    await assertFails(ref(as.student, marker).set(true))
    await assertFails(ref(as.student, marker).set({ joinedAt: 1000, extra: 'x' }))
  })

  describe('joining marker typedName and admit', () => {
    const marker = `sessions/${LESSON}/joiningStudents/temp-1`

    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled((ctx) =>
        ref(ctx, marker).set({ joinedAt: 1000, uid: STUDENT_ID })
      )
    })

    it('lets the student share a typed name up to 30 characters', async () => {
      await assertSucceeds(ref(as.student, `${marker}/typedName`).set('Jamie'))
      await assertSucceeds(ref(as.student, `${marker}/typedName`).set('x'.repeat(30)))
      await assertSucceeds(ref(as.student, `${marker}/typedName`).set(null))
      await assertFails(ref(as.student, `${marker}/typedName`).set('x'.repeat(31)))
      await assertFails(ref(as.student, `${marker}/typedName`).set(42))
    })

    it('does not let a typed name or admit recreate a removed marker', async () => {
      await assertSucceeds(ref(as.student, marker).remove())
      await assertFails(ref(as.student, `${marker}/typedName`).set('Jamie'))
      await assertFails(ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie', at: 2000 }))
    })

    it('lets only teachers and admins write admit, with a valid name and time', async () => {
      await assertFails(ref(as.student, `${marker}/admit`).set({ name: 'Jamie', at: 2000 }))
      await assertSucceeds(ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie', at: 2000 }))
      await assertSucceeds(ref(as.admin, `${marker}/admit`).set({ name: 'Sam', at: 3000 }))
      await assertFails(ref(as.teacher, `${marker}/admit`).set({ name: '', at: 2000 }))
      await assertFails(ref(as.teacher, `${marker}/admit`).set({ name: 'x'.repeat(31), at: 2000 }))
      await assertFails(ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie' }))
      await assertFails(ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie', at: 'now' }))
      await assertFails(
        ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie', at: 2000, extra: true })
      )
    })

    it('still lets the student remove its own marker after an admit', async () => {
      await assertSucceeds(ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie', at: 2000 }))
      await assertSucceeds(ref(as.student, `${marker}/typedName`).set('Jamie'))
      await assertSucceeds(ref(as.student, marker).remove())
    })

    it('ties the marker to the student who made it', async () => {
      await assertFails(ref(as.otherStudent, marker).set({ joinedAt: 2000, uid: OTHER_STUDENT_ID }))
      await assertFails(ref(as.otherStudent, `${marker}/typedName`).set('Hacked'))
      await assertFails(ref(as.otherStudent, marker).remove())
      await assertSucceeds(ref(as.student, `${marker}/typedName`).set('Jamie'))
      await assertSucceeds(ref(as.teacher, marker).remove())
      // A new marker: the uid must be the writer's own.
      await assertFails(ref(as.student, marker).set({ joinedAt: 3000, uid: OTHER_STUDENT_ID }))
      await assertSucceeds(ref(as.student, marker).set({ joinedAt: 3000, uid: STUDENT_ID }))
      await assertSucceeds(ref(as.student, marker).remove())
    })

    it('leaves a marker with no uid to teachers and admins', async () => {
      await testEnv.withSecurityRulesDisabled((ctx) => ref(ctx, marker).set({ joinedAt: 1000 }))
      await assertFails(ref(as.student, `${marker}/typedName`).set('Jamie'))
      await assertFails(ref(as.student, marker).remove())
      await assertSucceeds(ref(as.teacher, `${marker}/admit`).set({ name: 'Jamie', at: 2000 }))
      await assertSucceeds(ref(as.admin, marker).remove())
    })
  })
})

describe('student node size caps', () => {
  const node = `sessions/${LESSON}/students/${STUDENT_ID}`

  it('caps names at 30 characters for students but not for teachers', async () => {
    await assertSucceeds(ref(as.student, `${node}/displayName`).set('x'.repeat(30)))
    await assertFails(ref(as.student, `${node}/displayName`).set('x'.repeat(31)))
    await assertSucceeds(ref(as.teacher, `${node}/displayName`).set('x'.repeat(40)))
  })

  it('caps code, output, answer and draft at 100000 and each file at 200000', async () => {
    for (const key of ['currentCode', 'currentOutput', 'currentAnswer']) {
      await assertSucceeds(ref(as.student, `${node}/${key}`).set('x'.repeat(100000)))
      await assertFails(ref(as.student, `${node}/${key}`).set('x'.repeat(100001)))
    }
    await assertSucceeds(ref(as.student, `${node}/currentDraft`).set({ text: 'x'.repeat(100000) }))
    await assertFails(ref(as.student, `${node}/currentDraft`).set({ text: 'x'.repeat(100001) }))
    await assertSucceeds(
      ref(as.student, `${node}/currentFiles`).set({ 'a,py': 'x'.repeat(200000) })
    )
    await assertFails(ref(as.student, `${node}/currentFiles`).set({ 'a,py': 'x'.repeat(200001) }))
    // Other shapes still pass.
    await assertSucceeds(ref(as.student, `${node}/currentAnswer`).set({ choice: 1 }))
  })
})

describe('student screen health (R3)', () => {
  const own = `sessions/${LESSON}/students/${STUDENT_ID}/health`
  const other = `sessions/${LESSON}/students/${OTHER_STUDENT_ID}/health`

  it('lets a student set their own health to one of the three values, or clear it', async () => {
    for (const value of ['python_stuck', 'screen_error', 'ok']) {
      await assertSucceeds(ref(as.student, own).set(value))
    }
    await assertSucceeds(ref(as.student, own).remove())
  })

  it('refuses any other value, and anyone else writing it', async () => {
    await assertFails(ref(as.student, own).set('broken'))
    await assertFails(ref(as.student, own).set(1))
    await assertFails(ref(as.student, own).set({ health: 'ok' }))
    await assertFails(ref(as.student, other).set('python_stuck'))
    await assertFails(ref(as.anonymous, own).set('python_stuck'))
  })
})

describe('student nodes', () => {
  it('lets a student write only their own node', async () => {
    const own = `sessions/${LESSON}/students/${STUDENT_ID}/currentCode`
    const other = `sessions/${LESSON}/students/${OTHER_STUDENT_ID}/currentCode`
    await assertSucceeds(ref(as.student, own).set('print(1)'))
    await assertFails(ref(as.student, other).set('x'))
    await assertFails(ref(as.anonymous, own).set('x'))
  })

  it('lets teachers write any student node (rename, reset, check override)', async () => {
    await assertSucceeds(
      ref(as.teacher, `sessions/${LESSON}/students/${STUDENT_ID}/displayName`).set('Sam')
    )
  })

  it.each([
    `attemptLog/${STUDENT_ID}/entry-1`,
    `carryFallbackLog/${STUDENT_ID}/3`,
    `supportRevealLog/${STUDENT_ID}/3/0`,
  ])('keeps %s writable by its student but not another student', async (path) => {
    await assertSucceeds(ref(as.student, `sessions/${LESSON}/${path}`).set({ at: 1 }))
    await assertFails(ref(as.otherStudent, `sessions/${LESSON}/${path}`).set({ at: 1 }))
  })

  it('lets teachers write tutor tile highlights and their log; the student only removes their own', async () => {
    const base = `sessions/${LESSON}/students/${STUDENT_ID}`
    const highlight = { taskId: '3', targetId: 's1', tileId: 'd1', note: null, createdAt: 1 }
    await assertSucceeds(
      ref(as.teacher, `sessions/${LESSON}`).update({
        [`students/${STUDENT_ID}/teacherTileHighlights/h1`]: highlight,
        [`students/${STUDENT_ID}/tileHighlightLog/3/l1`]: { targetId: 's1', tileId: 'd1', at: 1 },
      })
    )
    await assertFails(ref(as.otherStudent, `${base}/teacherTileHighlights/h1`).set(null))
    await assertSucceeds(ref(as.student, `${base}/teacherTileHighlights/h1`).set(null))
  })

  it('never lets a student write their own override record', async () => {
    const path = `sessions/${LESSON}/overrideLog/${STUDENT_ID}/3`
    await assertFails(ref(as.student, path).set({ passed: true }))
    await assertSucceeds(ref(as.teacher, path).set({ passed: true }))
  })
})

describe('side-quests', () => {
  const openPath = (id) => `sessions/${LESSON}/students/${id}/sideQuestOpen`
  const logPath = (id, index = 0) => `sessions/${LESSON}/sideQuestLog/${id}/t2/${index}`

  it('lets a student mark which side-quest is open (0-2) on their own node', async () => {
    await assertSucceeds(ref(as.student, openPath(STUDENT_ID)).set(2))
    await assertSucceeds(ref(as.student, openPath(STUDENT_ID)).set(null))
    await assertFails(ref(as.student, openPath(STUDENT_ID)).set(3))
    await assertFails(ref(as.student, openPath(STUDENT_ID)).set('1'))
    await assertFails(ref(as.student, openPath(OTHER_STUDENT_ID)).set(0))
  })

  it('lets a student log their own side-quest status, and nobody else', async () => {
    const entry = { openedAt: 1, runs: 2, errorRuns: 1, done: true, doneAt: 3 }
    await assertSucceeds(ref(as.student, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID)}/runs`).set(3))
    await assertFails(ref(as.otherStudent, logPath(STUDENT_ID)).set(entry))
    await assertFails(ref(as.anonymous, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/sideQuestLog`).set(null))
  })

  it('refuses a side-quest index above 2, bad values and code', async () => {
    await assertFails(ref(as.student, logPath(STUDENT_ID, 3)).set({ openedAt: 1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ runs: -1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ done: 'yes' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ code: 'print(1)' }))
  })

  describe('sideQuestCode (the tutor live copy)', () => {
    const codePath = (id) => `sessions/${LESSON}/students/${id}/sideQuestCode`
    const record = { taskId: 't2', index: 1, openedAt: 1, updatedAt: 2 }

    it('lets a student write and clear their own live side-quest work', async () => {
      await assertSucceeds(ref(as.student, codePath(STUDENT_ID)).set(record))
      await assertSucceeds(
        ref(as.student, codePath(STUDENT_ID)).update({
          index: 1,
          updatedAt: 3,
          code: 'print(1)',
          output: '1\n',
          runStatus: 'success',
          lastRunAt: 3,
          errorStreak: 0,
        })
      )
      await assertSucceeds(
        ref(as.student, codePath(STUDENT_ID)).update({
          index: 1,
          updatedAt: 4,
          files: { index__dot__html: '<p>hi</p>' },
        })
      )
      await assertSucceeds(ref(as.student, codePath(STUDENT_ID)).set(null))
    })

    it('lets the teacher read and clear it, and nobody else write it', async () => {
      await assertSucceeds(ref(as.student, codePath(STUDENT_ID)).set(record))
      await assertSucceeds(ref(as.teacher, codePath(STUDENT_ID)).get())
      await assertSucceeds(ref(as.teacher, codePath(STUDENT_ID)).set(null))
      await assertFails(ref(as.otherStudent, codePath(STUDENT_ID)).set(record))
      await assertFails(ref(as.anonymous, codePath(STUDENT_ID)).set(record))
    })

    it('refuses a missing index, an index above 2, bad values and unknown fields', async () => {
      await assertFails(ref(as.student, codePath(STUDENT_ID)).set({ taskId: 't2', updatedAt: 1 }))
      await assertFails(ref(as.student, codePath(STUDENT_ID)).set({ ...record, index: 3 }))
      await assertFails(ref(as.student, codePath(STUDENT_ID)).set({ ...record, code: 42 }))
      await assertFails(ref(as.student, codePath(STUDENT_ID)).set({ ...record, errorStreak: -1 }))
      await assertFails(
        ref(as.student, codePath(STUDENT_ID)).set({ ...record, output: 'x'.repeat(20001) })
      )
      await assertFails(ref(as.student, codePath(STUDENT_ID)).set({ ...record, secret: 'x' }))
    })
  })
})

describe('example opens', () => {
  const logPath = (id, index = 0) => `sessions/${LESSON}/exampleOpenLog/${id}/t2/${index}`

  it('lets a student log their own example opens, and nobody else', async () => {
    const entry = { openedAt: 1, lastOpenedAt: 2, opens: 2 }
    await assertSucceeds(ref(as.student, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID, 9)}/opens`).set(1))
    await assertFails(ref(as.otherStudent, logPath(STUDENT_ID)).set(entry))
    await assertFails(ref(as.anonymous, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/exampleOpenLog`).set(null))
  })

  it('refuses an example index above 9, bad values and code', async () => {
    await assertFails(ref(as.student, logPath(STUDENT_ID, 10)).set({ openedAt: 1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ opens: 0 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ openedAt: 'now' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ code: 'print(1)' }))
  })
})

describe('HTML Inspector use', () => {
  const logPath = (id) => `sessions/${LESSON}/students/${id}/inspectorLog/t2`

  it('lets a student record their own Inspector use, and nobody else', async () => {
    const entry = { opens: 1, selects: 3, lastAt: 1 }
    await assertSucceeds(ref(as.student, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID)}/selects`).set(4))
    await assertFails(ref(as.otherStudent, logPath(STUDENT_ID)).set(entry))
    await assertFails(ref(as.anonymous, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.teacher, logPath(STUDENT_ID)).set(null))
  })

  it('refuses negative counts, bad values and page content', async () => {
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ opens: -1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ selects: 'many' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ html: '<p>hi</p>' }))
  })

  it('lets only teachers write the Go Live inspector state', async () => {
    const path = `sessions/${LESSON}/teacherLive/inspector`
    const state = { on: true, selector: 'body > p:nth-of-type(1)', property: 'color' }
    await assertSucceeds(ref(as.teacher, path).set(state))
    await assertFails(ref(as.student, path).set(state))
  })
})

describe('work shown to the class', () => {
  const path = `sessions/${LESSON}/teacherLive`
  const live = { active: true, source: 'student', sourceStudentId: STUDENT_ID }

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled((ctx) => ref(ctx, path).set(live))
  })

  it('lets only the shown child update it', async () => {
    await assertSucceeds(ref(as.student, path).update({ code: 'print(2)', updatedAt: 2 }))
    await assertSucceeds(ref(as.student, path).update({ 'pythonSlowMo/position': 1 }))
    await assertFails(ref(as.otherStudent, path).update({ code: 'x' }))
    await assertFails(ref(as.anonymous, path).update({ code: 'x' }))
  })

  it('does not let that child stop, hand over or change the kind of broadcast', async () => {
    await assertFails(ref(as.student, path).remove())
    await assertFails(ref(as.student, path).update({ active: false }))
    await assertFails(ref(as.student, path).update({ sourceStudentId: OTHER_STUDENT_ID }))
    await assertFails(ref(as.student, path).update({ source: 'teacher' }))
    await assertFails(ref(as.student, path).update({ mode: 'panel' }))
    await assertFails(ref(as.student, path).update({ sourceStudentName: 'Teacher' }))
  })

  it('only lets the child follow the class task, and never sets an answer', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) =>
      ref(ctx, `sessions/${LESSON}/currentTaskId`).set(3)
    )
    await assertFails(ref(as.student, path).update({ taskId: 9 }))
    await assertSucceeds(ref(as.student, path).update({ taskId: 3, lessonType: 'html' }))
    await assertFails(ref(as.student, path).update({ answer: 'x' }))
  })

  it('caps what the child can write', async () => {
    const big = (n) => 'x'.repeat(n + 1)
    await assertFails(ref(as.student, path).update({ code: big(500000) }))
    await assertFails(ref(as.student, path).update({ output: big(200000) }))
    await assertFails(ref(as.student, path).update({ files: { a: big(200000) } }))
    await assertFails(ref(as.student, path).update({ files: big(10) }))
    await assertFails(ref(as.student, path).update({ lessonType: big(40) }))
    await assertFails(ref(as.student, path).update({ checkSuggestion: big(100000) }))
    await assertFails(ref(as.student, path).update({ selection: { file: big(100000) } }))
    await assertFails(ref(as.student, path).update({ 'pythonSlowMo/json': big(400000) }))
    await assertSucceeds(ref(as.teacher, path).update({ code: big(500000) }))
  })

  it('does not let a child start one', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) => ref(ctx, path).remove())
    await assertFails(ref(as.student, path).set(live))
  })
})

describe('Scratch slow-mo use', () => {
  const logPath = (id) => `sessions/${LESSON}/students/${id}/slowMoLog/t2`

  it('lets a student record their own slow-mo use, and nobody else', async () => {
    const entry = { runs: 1, steps: 4, lastAt: 1 }
    await assertSucceeds(ref(as.student, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID)}/steps`).set(5))
    await assertFails(ref(as.otherStudent, logPath(STUDENT_ID)).set(entry))
    await assertFails(ref(as.anonymous, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.teacher, logPath(STUDENT_ID)).set(null))
  })

  it('refuses negative counts, bad values and code', async () => {
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ runs: -1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ steps: 'lots' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ code: '{}' }))
  })
})

describe('Turtle course runs', () => {
  const logPath = (id) => `sessions/${LESSON}/students/${id}/courseLog/t2`

  it('lets a student record their own course runs, and nobody else', async () => {
    const entry = { runs: 2, goalRuns: 1, crashes: 1, pickups: 3, lastGoalReached: true, lastAt: 1 }
    await assertSucceeds(ref(as.student, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID)}/runs`).set(3))
    await assertFails(ref(as.otherStudent, logPath(STUDENT_ID)).set(entry))
    await assertFails(ref(as.anonymous, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.teacher, logPath(STUDENT_ID)).set(null))
  })

  it('refuses negative counts, bad values and code', async () => {
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ runs: -1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ crashes: 'lots' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ lastGoalReached: 'yes' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ code: 'turtle.forward()' }))
  })
})

describe('editor scrubbing use', () => {
  const logPath = (id) => `sessions/${LESSON}/students/${id}/scrubLog/t2`

  it('lets a student record their own scrubbing, and nobody else', async () => {
    const entry = { numbers: 3, colours: 1, lastAt: 1 }
    await assertSucceeds(ref(as.student, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID)}/numbers`).set(4))
    await assertSucceeds(ref(as.student, `${logPath(STUDENT_ID)}/booleans`).set(2))
    await assertFails(ref(as.otherStudent, logPath(STUDENT_ID)).set(entry))
    await assertFails(ref(as.anonymous, logPath(STUDENT_ID)).set(entry))
    await assertSucceeds(ref(as.teacher, logPath(STUDENT_ID)).set(null))
  })

  it('refuses negative counts, bad values and code', async () => {
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ numbers: -1 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ colours: 'lots' }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ booleans: -2 }))
    await assertFails(ref(as.student, logPath(STUDENT_ID)).set({ code: 'print(1)' }))
  })
})

describe('shared workspaces', () => {
  it('only lets teachers approve shares, and requires sharerId and sharedAt', async () => {
    const path = `sessions/${LESSON}/sharedWorkspaces/share-1`
    await assertFails(ref(as.student, path).set({ sharerId: STUDENT_ID, sharedAt: 1 }))
    await assertFails(ref(as.teacher, path).set({ sharerId: STUDENT_ID }))
    await assertSucceeds(ref(as.teacher, path).set({ sharerId: STUDENT_ID, sharedAt: 1 }))
  })

  it('keeps a pending snapshot private to its author and the teacher', async () => {
    const path = `sharedWorkspacePayloads/${LESSON}/pending/${STUDENT_ID}`
    await assertSucceeds(ref(as.student, path).set({ code: 'print(1)' }))
    await assertSucceeds(ref(as.student, path).get())
    await assertSucceeds(ref(as.teacher, path).get())
    await assertFails(ref(as.otherStudent, path).get())
    await assertFails(ref(as.otherStudent, path).set({ code: 'hijack' }))
  })

  it('lets the class read approved payloads but only teachers write them', async () => {
    const path = `sharedWorkspacePayloads/${LESSON}/approved/share-1`
    await assertFails(ref(as.student, path).set({ code: 'x' }))
    await assertSucceeds(ref(as.teacher, path).set({ code: 'print(1)' }))
    await assertSucceeds(ref(as.student, path).get())
    await assertFails(ref(as.anonymous, path).get())
  })
})

describe('class countdown', () => {
  const path = `sessions/${LESSON}/classCountdown`
  const countdown = { startedAt: 1000, endsAt: 61_000, durationMs: 60_000 }

  it('only lets teachers and admins start or clear the countdown', async () => {
    await assertFails(ref(as.student, path).set(countdown))
    await assertSucceeds(ref(as.teacher, path).set(countdown))
    await assertSucceeds(ref(as.admin, path).set(null))
  })

  it('requires numeric startedAt, endsAt and a positive durationMs, and nothing else', async () => {
    await assertFails(ref(as.teacher, path).set({ startedAt: 1000, endsAt: 61_000 }))
    await assertFails(ref(as.teacher, path).set({ ...countdown, durationMs: 0 }))
    await assertFails(ref(as.teacher, path).set({ ...countdown, endsAt: 500 }))
    await assertFails(ref(as.teacher, path).set({ ...countdown, endsAt: 'soon' }))
    await assertFails(ref(as.teacher, path).set({ ...countdown, label: 'x' }))
  })
})

describe('Show it', () => {
  const path = `sessions/${LESSON}/showIt`
  const showIt = { studentIds: ['a', 'b', 'c'], taskId: 't1', startedAt: 1000 }

  it('lets a student say not today for themselves only, as true (#302)', async () => {
    const own = `sessions/${LESSON}/students/${STUDENT_ID}/showItOptOut`
    const other = `sessions/${LESSON}/students/${OTHER_STUDENT_ID}/showItOptOut`
    await assertSucceeds(ref(as.student, own).set(true))
    await assertSucceeds(ref(as.student, own).set(null))
    await assertFails(ref(as.student, own).set(false))
    await assertFails(ref(as.student, own).set('yes'))
    await assertFails(ref(as.student, other).set(true))
  })

  it('only lets teachers and admins start or clear it; signed-in users can read it', async () => {
    await assertFails(ref(as.student, path).set(showIt))
    await assertSucceeds(ref(as.teacher, path).set(showIt))
    await assertSucceeds(ref(as.student, path).get())
    await assertFails(ref(as.anonymous, path).get())
    await assertSucceeds(ref(as.admin, path).set(null))
  })

  it('allows at most three ids, a task and a start time, and nothing else', async () => {
    await assertFails(ref(as.teacher, path).set({ ...showIt, studentIds: ['a', 'b', 'c', 'd'] }))
    await assertFails(ref(as.teacher, path).set({ ...showIt, studentIds: [''] }))
    await assertFails(ref(as.teacher, path).set({ studentIds: ['a'], startedAt: 1 }))
    await assertFails(ref(as.teacher, path).set({ ...showIt, names: ['Jamie'] }))
    await assertSucceeds(ref(as.teacher, path).set({ ...showIt, studentIds: ['a'] }))
  })

  it('lets the tutor choose the view and the build shown, and nothing else', async () => {
    await assertSucceeds(ref(as.teacher, path).set({ ...showIt, view: 'single', index: 2 }))
    await assertSucceeds(ref(as.teacher, path).set({ ...showIt, view: 'side' }))
    await assertFails(ref(as.teacher, path).set({ ...showIt, view: 'grid' }))
    await assertFails(ref(as.teacher, path).set({ ...showIt, view: 'single', index: 3 }))
    await assertFails(ref(as.teacher, path).set({ ...showIt, view: 'single', index: -1 }))
    await assertFails(ref(as.student, path).update({ view: 'single' }))
  })
})

describe('class roster session fields', () => {
  const matchPath = `sessions/${LESSON}/rosterMatches/${STUDENT_ID}`
  const match = { rosterId: 'r1', matchedAt: 1000, matchedBy: 'teacher-1' }

  it('only lets teachers and admins match students, never the student themselves', async () => {
    await assertFails(ref(as.student, matchPath).set(match))
    await assertFails(ref(as.otherStudent, matchPath).set(match))
    await assertSucceeds(ref(as.teacher, matchPath).set(match))
    await assertSucceeds(ref(as.admin, matchPath).set(null))
  })

  it('requires rosterId and matchedAt, and nothing unknown', async () => {
    await assertFails(ref(as.teacher, matchPath).set({ rosterId: 'r1' }))
    await assertFails(ref(as.teacher, matchPath).set({ ...match, rosterId: '' }))
    await assertFails(ref(as.teacher, matchPath).set({ ...match, name: 'Jamie B.' }))
    await assertSucceeds(ref(as.teacher, matchPath).set({ rosterId: 'r1', matchedAt: 1 }))
  })

  it('lets only teachers and admins choose the session class', async () => {
    await assertFails(ref(as.student, `sessions/${LESSON}/classId`).set('maple'))
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/classId`).set('maple'))
    await assertFails(ref(as.teacher, `sessions/${LESSON}/classId`).set('Maple Class'))
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/classChosenAt`).set(1000))
    await assertFails(ref(as.teacher, `sessions/${LESSON}/classChosenAt`).set('now'))
  })
})

describe('typing history', () => {
  const path = `sessions/${LESSON}/typingHistory/${STUDENT_ID}`
  const score = { cpm: 62, accuracy: 0.91, date: 1000 }
  const node = {
    byMode: { type_code: { last: score, best: { ...score, cpm: 75 }, first: score, sessions: 2 } },
    updatedAt: 2000,
  }

  it('only lets teachers and admins push it, never the student themselves', async () => {
    await assertFails(ref(as.student, path).set(node))
    await assertFails(ref(as.otherStudent, path).set(node))
    await assertSucceeds(ref(as.teacher, path).set(node))
    await assertSucceeds(ref(as.admin, path).set(null))
  })

  it('lets the student read their own node', async () => {
    await assertSucceeds(ref(as.teacher, path).set(node))
    await assertSucceeds(ref(as.student, path).get())
  })

  it('accepts numbers only, in the known shape', async () => {
    const withMode = (mode) => ({ byMode: { type_code: mode } })
    await assertFails(ref(as.teacher, path).set({ updatedAt: 1 }))
    await assertFails(ref(as.teacher, path).set(withMode({ last: score, best: score })))
    await assertFails(
      ref(as.teacher, path).set(withMode({ last: score, best: score, first: { cpm: 'fast' } }))
    )
    await assertFails(
      ref(as.teacher, path).set(
        withMode({ last: { ...score, accuracy: 91 }, best: score, first: score })
      )
    )
    await assertFails(ref(as.teacher, path).set({ ...node, name: 'Jamie B.' }))
    await assertFails(
      ref(as.teacher, path).set({
        byMode: { 'Bad Mode': { last: score, best: score, first: score } },
      })
    )
    await assertSucceeds(
      ref(as.teacher, path).set(withMode({ last: score, best: score, first: score }))
    )
  })
})

describe('cross-lesson carry', () => {
  const statusPath = `sessions/${LESSON}/carryStatus/${STUDENT_ID}/3`
  const status = { status: 'found', sourceLessonId: 'python-1-11', sourceTaskId: '5', at: 1000 }
  const inboxPath = (id = STUDENT_ID) => `carryInbox/${LESSON}/${id}/3`
  const entry = {
    kind: 'code',
    payload: JSON.stringify({ code: 'print(1)' }),
    sourceLessonId: 'python-1-11',
    sourceTaskId: '5',
    writtenAt: 1000,
  }

  it('only lets teachers and admins write a carry status, with a known status', async () => {
    await assertFails(ref(as.student, statusPath).set(status))
    await assertSucceeds(ref(as.teacher, statusPath).set(status))
    await assertSucceeds(ref(as.admin, statusPath).set({ ...status, status: 'starter' }))
    await assertFails(ref(as.teacher, statusPath).set({ ...status, status: 'maybe' }))
    await assertFails(ref(as.teacher, statusPath).set({ status: 'none' }))
    await assertFails(ref(as.teacher, statusPath).set({ ...status, name: 'Jamie B.' }))
  })

  it('only lets teachers and admins write the inbox', async () => {
    await assertFails(ref(as.student, inboxPath()).set(entry))
    await assertFails(ref(as.anonymous, inboxPath()).set(entry))
    await assertSucceeds(ref(as.teacher, inboxPath()).set(entry))
    await assertSucceeds(ref(as.admin, `carryInbox/${LESSON}`).remove())
  })

  it('lets a student read only their own inbox entries', async () => {
    // One database() call per disabled context: a second one throws "Cannot call
    // useEmulator() after instance has already been initialized".
    await testEnv.withSecurityRulesDisabled((ctx) =>
      ctx
        .database()
        .ref()
        .update({ [inboxPath()]: entry, [inboxPath(OTHER_STUDENT_ID)]: entry })
    )
    await assertSucceeds(ref(as.student, inboxPath()).get())
    await assertFails(ref(as.student, inboxPath(OTHER_STUDENT_ID)).get())
    await assertFails(ref(as.student, `carryInbox/${LESSON}`).get())
    await assertFails(ref(as.anonymous, inboxPath()).get())
    await assertSucceeds(ref(as.teacher, `carryInbox/${LESSON}`).get())
  })

  it('validates the inbox entry shape and payload size', async () => {
    await assertFails(ref(as.teacher, inboxPath()).set({ ...entry, kind: 'video' }))
    await assertFails(ref(as.teacher, inboxPath()).set({ kind: 'code' }))
    await assertFails(ref(as.teacher, inboxPath()).set({ ...entry, extra: true }))
    await assertFails(ref(as.teacher, inboxPath()).set({ ...entry, payload: 'x'.repeat(1000001) }))
    await assertSucceeds(ref(as.teacher, inboxPath()).set({ ...entry, kind: 'blocks' }))
    // An activity carry slot (src/activities/defineActivity.js `carrySlot`) rides the same inbox.
    await assertSucceeds(
      ref(as.teacher, inboxPath()).set({
        kind: 'activity_slot',
        payload: JSON.stringify({ slotId: 'station', state: { v: 1, scene: {} } }),
        sourceLessonId: '',
        sourceTaskId: '',
        writtenAt: 1000,
      })
    )
    await assertFails(ref(as.student, inboxPath()).set({ ...entry, kind: 'activity_slot' }))
  })
})

describe('live badges', () => {
  const decision = { status: 'awarded', source: 'manual', decidedAt: 1, announce: true }

  it('only lets teachers and admins write badge decisions', async () => {
    const path = `sessions/${LESSON}/badges/${STUDENT_ID}/bug_hunter`
    await assertFails(ref(as.student, path).set(decision))
    await assertFails(ref(as.otherStudent, path).set(decision))
    await assertSucceeds(ref(as.teacher, path).set(decision))
    await assertSucceeds(ref(as.admin, path).set({ ...decision, status: 'revoked' }))
  })

  it('requires a known status and source on a decision', async () => {
    const path = `sessions/${LESSON}/badges/${STUDENT_ID}/bug_hunter`
    await assertFails(ref(as.teacher, path).set({ ...decision, status: 'maybe' }))
    await assertFails(ref(as.teacher, path).set({ ...decision, source: 'student' }))
    await assertFails(ref(as.teacher, path).set({ status: 'awarded', source: 'manual' }))
  })

  it('accepts a catalogue badge snapshot only with an emoji and a short title', async () => {
    const path = `sessions/${LESSON}/badges/${STUDENT_ID}/star_helper`
    const badge = { emoji: '🌟', title: 'Star Helper', blurb: 'Helped out.' }
    await assertSucceeds(ref(as.teacher, path).set({ ...decision, badge }))
    await assertFails(ref(as.teacher, path).set({ ...decision, badge: { title: 'No emoji' } }))
    await assertFails(
      ref(as.teacher, path).set({ ...decision, badge: { ...badge, title: 'x'.repeat(41) } })
    )
    await assertFails(ref(as.student, path).set({ ...decision, badge }))
  })

  it('only lets teachers write badge settings', async () => {
    const path = `sessions/${LESSON}/badgeSettings`
    await assertFails(ref(as.student, path).set({ autoAward: true }))
    await assertSucceeds(ref(as.teacher, path).set({ autoAward: true, soundsOff: false }))
  })
})

describe('student signals', () => {
  const signals = (id) => `sessions/${LESSON}/studentSignals/${id}`

  it.each([
    ['shortcuts/run', { firstUsedAt: 1, context: 'task', taskId: 3 }],
    ['autocomplete', { firstUsedAt: 1, context: 'personal', taskId: null }],
    ['emojiRun', { firstRunAt: 1, context: 'task', taskId: 3 }],
    ['firstEdits/3', { elapsedMs: 4200 }],
    ['completeShown/3', { at: 1, via: 'show' }],
    ['topics/task/3/loops', { openedAt: 1, source: 'student' }],
  ])('lets a student write their own %s once, but not another student', async (sub, value) => {
    await assertFails(ref(as.otherStudent, `${signals(STUDENT_ID)}/${sub}`).set(value))
    await assertSucceeds(ref(as.student, `${signals(STUDENT_ID)}/${sub}`).set(value))
    await assertFails(ref(as.student, `${signals(STUDENT_ID)}/${sub}`).set(value))
  })

  it('lets a student record their own open of a topic the teacher sent', async () => {
    const path = `${signals(STUDENT_ID)}/topics/task/3/loops`
    await assertSucceeds(ref(as.student, path).set({ openedAt: 1, source: 'teacher' }))
    await assertSucceeds(ref(as.student, path).set({ openedAt: 2, source: 'student' }))
    await assertFails(ref(as.student, path).set({ openedAt: 3, source: 'teacher' }))
  })

  it('rejects unknown contexts, sources and complete-shown routes', async () => {
    await assertFails(
      ref(as.student, `${signals(STUDENT_ID)}/topics/elsewhere/3/loops`).set({
        openedAt: 1,
        source: 'student',
      })
    )
    await assertFails(
      ref(as.student, `${signals(STUDENT_ID)}/topics/task/3/loops`).set({
        openedAt: 1,
        source: 'robot',
      })
    )
    await assertFails(
      ref(as.student, `${signals(STUDENT_ID)}/completeShown/3`).set({ at: 1, via: 'magic' })
    )
    await assertFails(ref(as.student, `${signals(STUDENT_ID)}/firstEdits/3`).set({ elapsedMs: -1 }))
  })

  it('lets a student update their own sandbox counters on every run', async () => {
    const path = `${signals(STUDENT_ID)}/sandbox/personal`
    const counters = { timeMs: 0, runs: 1, errorRuns: 0, fixes: 0 }
    await assertSucceeds(ref(as.student, path).set(counters))
    await assertSucceeds(ref(as.student, path).set({ ...counters, runs: 2 }))
    await assertFails(ref(as.otherStudent, path).set(counters))
    await assertFails(ref(as.student, `${signals(STUDENT_ID)}/sandbox/other`).set(counters))
  })

  it('rejects an autocomplete signal with an unknown context', async () => {
    await assertFails(
      ref(as.student, `${signals(STUDENT_ID)}/autocomplete`).set({ firstUsedAt: 1, context: 'x' })
    )
  })

  it('rejects an emoji run signal with an unknown context or no time', async () => {
    const path = `${signals(STUDENT_ID)}/emojiRun`
    await assertFails(ref(as.student, path).set({ firstRunAt: 1, context: 'x' }))
    await assertFails(ref(as.student, path).set({ context: 'task' }))
  })

  it('does not let a student write anywhere else under their signals', async () => {
    await assertFails(ref(as.student, `${signals(STUDENT_ID)}/code`).set('print(1)'))
    await assertFails(ref(as.student, signals(STUDENT_ID)).set({ shortcuts: {} }))
  })

  it('lets teachers write (and clear) signals', async () => {
    await assertSucceeds(
      ref(as.teacher, `${signals(STUDENT_ID)}/firstEdits/3`).set({ elapsedMs: 1 })
    )
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/studentSignals`).set(null))
  })
})

describe('session archive', () => {
  const path = `sessionArchive/${LESSON}/visits/100`

  it('lets only teachers and admins read and write the sandbox archive', async () => {
    await assertFails(ref(as.student, path).set({ enteredAt: 100 }))
    await assertSucceeds(ref(as.teacher, path).set({ enteredAt: 100 }))
    await assertSucceeds(ref(as.teacher, path).get())
    await assertSucceeds(ref(as.admin, `sessionArchive/${LESSON}`).get())
    await assertFails(ref(as.student, path).get())
    await assertFails(ref(as.anonymous, path).get())
    await assertFails(
      ref(as.student, `${path}/studentSnapshots/${STUDENT_ID}`).set({ at: 1, code: 'x' })
    )
  })
})

describe('presentation annotations (liveInk)', () => {
  const root = `liveInk/${LESSON}`
  const pointer = { surface: 'info:3', anchor: 'b0.p1', rx: 0.4, ry: 0.5, t: 1 }
  const stroke = {
    surface: 'explainer:3',
    anchor: 'b0.li2',
    points: [
      [0.1, 0.2],
      [0.3, 0.4],
    ],
    colour: 'var(--colour-error)',
    t: 1,
  }
  const highlight = { surface: 'info:3', anchor: 'b0.p0', quote: 'print', occurrence: 1, t: 1 }

  it('lets signed-in students read the annotations, but not signed-out visitors (#288)', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) => ref(ctx, `${root}/pointer`).set(pointer))
    await assertFails(ref(as.anonymous, root).get())
    await assertSucceeds(ref(as.student, root).get())
  })

  it('lets only teachers and admins write them', async () => {
    await assertSucceeds(ref(as.teacher, `${root}/pointer`).set(pointer))
    await assertSucceeds(ref(as.admin, `${root}/strokes/s1`).set(stroke))
    await assertSucceeds(ref(as.teacher, `${root}/highlights/h1`).set(highlight))
    await assertFails(ref(as.student, `${root}/pointer`).set(pointer))
    await assertFails(ref(as.anonymous, `${root}/highlights/h1`).set(highlight))
    await assertFails(ref(as.student, root).remove())
    await assertSucceeds(ref(as.teacher, root).remove())
  })

  it('rejects malformed pointers, strokes and highlights', async () => {
    await assertFails(ref(as.teacher, `${root}/pointer`).set({ ...pointer, rx: 50 }))
    await assertFails(ref(as.teacher, `${root}/pointer`).set({ ...pointer, extra: true }))
    await assertFails(ref(as.teacher, `${root}/pointer`).set({ surface: 'info:3', rx: 0, ry: 0 }))
    await assertFails(
      ref(as.teacher, `${root}/strokes/s1`).set({ ...stroke, points: [['a', 0.2]] })
    )
    await assertFails(
      ref(as.teacher, `${root}/highlights/h1`).set({ ...highlight, quote: 'x'.repeat(501) })
    )
    await assertFails(ref(as.teacher, `${root}/somethingElse`).set(true))
  })

  it('accepts text-anchored pointers and stroke points, alone or mixed with fractions', async () => {
    const textPointer = { surface: 'info:3', anchor: 'b0.p1', c: 12, dx: 0.25, dy: -0.4, t: 1 }
    await assertSucceeds(ref(as.teacher, `${root}/pointer`).set(textPointer))
    await assertSucceeds(
      ref(as.teacher, `${root}/strokes/s1`).set({
        ...stroke,
        points: [{ c: 3, dx: 0.1, dy: 0.6 }, [0.5, 0.5], { c: 9, dx: -0.2, dy: 0.6 }],
      })
    )
  })

  it('rejects malformed text-anchored pointers and stroke points', async () => {
    const textPointer = { surface: 'info:3', anchor: 'b0.p1', c: 12, dx: 0.25, dy: -0.4, t: 1 }
    await assertFails(ref(as.teacher, `${root}/pointer`).set({ ...textPointer, dx: 500 }))
    await assertFails(ref(as.teacher, `${root}/pointer`).set({ ...textPointer, c: -1 }))
    await assertFails(ref(as.teacher, `${root}/pointer`).set({ ...textPointer, rx: 0.5, ry: 0.5 }))
    const { dy: _dy, ...missingDy } = textPointer
    await assertFails(ref(as.teacher, `${root}/pointer`).set(missingDy))
    await assertFails(
      ref(as.teacher, `${root}/strokes/s1`).set({ ...stroke, points: [{ c: 3, dx: 0.1 }] })
    )
    await assertFails(
      ref(as.teacher, `${root}/strokes/s1`).set({
        ...stroke,
        points: [{ c: 3, dx: 0.1, dy: 0.2, extra: 1 }],
      })
    )
    await assertFails(
      ref(as.teacher, `${root}/strokes/s1`).set({ ...stroke, points: [{ c: 'x', dx: 0, dy: 0 }] })
    )
  })

  it('caps a stroke at 200 points', async () => {
    const points = (count) => Array.from({ length: count }, (_, i) => [i / count, 0.5])
    await assertSucceeds(
      ref(as.teacher, `${root}/strokes/s1`).set({ ...stroke, points: points(200) })
    )
    await assertFails(ref(as.teacher, `${root}/strokes/s2`).set({ ...stroke, points: points(201) }))
    const textPoints = (count) =>
      Array.from({ length: count }, (_, i) => ({ c: i, dx: 0, dy: 0.6 }))
    await assertSucceeds(
      ref(as.teacher, `${root}/strokes/s3`).set({ ...stroke, points: textPoints(200) })
    )
    await assertFails(
      ref(as.teacher, `${root}/strokes/s4`).set({ ...stroke, points: textPoints(201) })
    )
  })
})

describe('shown short answers', () => {
  const path = `sessions/${LESSON}/shownResponses/r1`
  const entry = {
    taskId: 'show-and-tell',
    anonymousId: STUDENT_ID,
    text: 'I made a maze game',
    showName: false,
    shownAt: 1000,
  }

  it('lets teachers show and hide an answer, but not students', async () => {
    await assertSucceeds(ref(as.teacher, path).set(entry))
    await assertSucceeds(ref(as.teacher, `${path}/hiddenAt`).set(2000))
    await assertSucceeds(ref(as.teacher, `${path}/showName`).set(true))
    await assertFails(ref(as.student, `sessions/${LESSON}/shownResponses/r2`).set(entry))
    await assertFails(ref(as.student, `${path}/hiddenAt`).set(3000))
  })

  it('rejects malformed entries', async () => {
    await assertFails(ref(as.teacher, path).set({ ...entry, text: '' }))
    await assertFails(ref(as.teacher, path).set({ ...entry, text: 'x'.repeat(1001) }))
    await assertFails(ref(as.teacher, path).set({ ...entry, showName: 'yes' }))
    await assertFails(ref(as.teacher, path).set({ ...entry, extra: 1 }))
    const { taskId: _taskId, ...noTask } = entry
    await assertFails(ref(as.teacher, path).set(noTask))
  })
})

describe('live class polls', () => {
  const pollPath = `sessions/${LESSON}/polls/p1`
  const poll = {
    question: 'What next?',
    options: ['Games', 'Art'],
    status: 'open',
    showResults: false,
    createdAt: 1000,
  }
  const answerPath = (studentId) => `sessions/${LESSON}/students/${studentId}/pollResponses/p1`

  it('lets teachers launch a poll and name the active poll, but not students', async () => {
    await assertSucceeds(ref(as.teacher, pollPath).set(poll))
    await assertSucceeds(ref(as.teacher, `sessions/${LESSON}/activePollId`).set('p1'))
    await assertFails(ref(as.student, `sessions/${LESSON}/polls/p2`).set(poll))
    await assertFails(ref(as.student, `sessions/${LESSON}/activePollId`).set('p1'))
  })

  it('rejects malformed polls', async () => {
    await assertFails(ref(as.teacher, pollPath).set({ ...poll, status: 'paused' }))
    await assertFails(ref(as.teacher, pollPath).set({ ...poll, question: '' }))
    await assertFails(ref(as.teacher, pollPath).set({ ...poll, extra: 1 }))
    await assertFails(
      ref(as.teacher, pollPath).set({ ...poll, options: ['1', '2', '3', '4', '5', '6', '7'] })
    )
    const { question: _question, ...noQuestion } = poll
    await assertFails(ref(as.teacher, pollPath).set(noQuestion))
  })

  it('lets a student answer an open poll on their own node only', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) => ref(ctx, pollPath).set(poll))
    await assertSucceeds(ref(as.student, answerPath(STUDENT_ID)).set({ choice: 1, answeredAt: 5 }))
    await assertSucceeds(ref(as.student, answerPath(STUDENT_ID)).set({ choice: 0, answeredAt: 6 }))
    await assertFails(
      ref(as.student, answerPath(OTHER_STUDENT_ID)).set({ choice: 1, answeredAt: 5 })
    )
    await assertFails(ref(as.student, answerPath(STUDENT_ID)).set({ choice: 9, answeredAt: 5 }))
    await assertFails(ref(as.student, answerPath(STUDENT_ID)).set({ choice: 'a', answeredAt: 5 }))
    await assertFails(
      ref(as.student, answerPath(STUDENT_ID)).set({ choice: 1, answeredAt: 5, extra: true })
    )
  })

  it('refuses student answers to a closed or missing poll', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) =>
      ref(ctx, pollPath).set({ ...poll, status: 'closed', closedAt: 2000 })
    )
    await assertFails(ref(as.student, answerPath(STUDENT_ID)).set({ choice: 1, answeredAt: 5 }))
    await assertFails(
      ref(as.student, `sessions/${LESSON}/students/${STUDENT_ID}/pollResponses/nope`).set({
        choice: 0,
        answeredAt: 5,
      })
    )
  })
})
