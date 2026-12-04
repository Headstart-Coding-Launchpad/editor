import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { contexts, createTestEnvironment, STUDENT_ID } from './setup.js'

// Per-tutor live sessions (#337): a class's records are keyed by the session key. Links with no
// tutor use the plain lesson id (Ryan's classes: admins, or the handle `ryan`; a teacher with no
// handle gets nothing, tutor privacy 4 Dec 2026); a tutor's own class is `lessonId~handle` and
// only that tutor (or an admin) can write it.
const LESSON = 'lesson-1'
const KEY_SAM = `${LESSON}~sam`
const KEY_RYAN = `${LESSON}~ryan`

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

// Every node a tutor owns for a class, as [path, value] writes.
const OWNED_NODES = (key) => [
  [`sessions/${key}/state`, 'active'],
  [`sessions/${key}/currentTaskId`, 2],
  [`liveInk/${key}/pointer`, { surface: 'info:1', anchor: 'b0', rx: 0.5, ry: 0.5, t: 1 }],
  [`liveInk/${key}/tutorPointer`, { pane: 'page', rx: 0.5, ry: 0.5, t: 1 }],
  [`carryInbox/${key}/student-1/task-1`, { kind: 'code', payload: 'x = 1' }],
  [`sessionArchive/${key}/visits`, true],
  [`sharedWorkspacePayloads/${key}/approved`, true],
]

describe('a tutor with a handle owns only their own session key', () => {
  it('lets sam write every node of lesson-1~sam', async () => {
    for (const [path, value] of OWNED_NODES(KEY_SAM)) {
      await assertSucceeds(ref(tutor('sam'), path).set(value))
    }
  })

  it('stops sam writing, wiping or restarting ryan’s session, or the plain lesson key', async () => {
    for (const key of [KEY_RYAN, LESSON]) {
      for (const [path, value] of OWNED_NODES(key)) {
        await assertFails(ref(tutor('sam'), path).set(value))
      }
      await assertFails(ref(tutor('sam'), `sessions/${key}`).remove())
      await assertFails(ref(tutor('sam'), `sessions/${key}`).set({ state: 'waiting' }))
    }
  })

  it('lets an admin write any tutor’s session', async () => {
    for (const key of [KEY_SAM, KEY_RYAN, LESSON]) {
      await assertSucceeds(ref(as.admin, `sessions/${key}/state`).set('active'))
    }
  })

  it('does not let a student write a tutor’s session-level fields', async () => {
    await assertFails(ref(as.student, `sessions/${KEY_SAM}/state`).set('ended'))
  })

  it('still lets a student write their own nodes under a tutor’s key', async () => {
    await assertSucceeds(
      ref(as.student, `sessions/${KEY_SAM}/students/${STUDENT_ID}`).set({ displayName: 'Kid' })
    )
    await assertFails(
      ref(as.student, `sessions/${KEY_SAM}/students/someone-else`).set({ displayName: 'x' })
    )
  })
})

describe('links with no tutor are Ryan’s classes', () => {
  // Tutor privacy (Ryan, 4 Dec 2026): a teacher with no handle (link name) gets no class at all.
  it('stops a teacher with no handle writing, wiping or restarting any session', async () => {
    for (const key of [LESSON, KEY_SAM, KEY_RYAN]) {
      for (const [path, value] of OWNED_NODES(key)) {
        await assertFails(ref(tutor(null), path).set(value))
      }
      await assertFails(ref(tutor(null), `sessions/${key}`).remove())
      await assertFails(ref(tutor(null), `sessions/${key}`).set({ state: 'waiting' }))
    }
  })

  it('lets Ryan’s admin account (handle ryan) run the plain lesson key', async () => {
    const ryanAdmin = () =>
      testEnv.authenticatedContext('ryan-uid', { role: 'admin', handle: 'ryan' })
    for (const [path, value] of OWNED_NODES(LESSON)) {
      await assertSucceeds(ref(ryanAdmin(), path).set(value))
    }
    await assertSucceeds(ref(ryanAdmin(), `sessions/${LESSON}`).remove())
  })

  it('keeps the plain lesson key writable by Ryan (handle ryan), and no other handle', async () => {
    for (const [path, value] of OWNED_NODES(LESSON)) {
      await assertSucceeds(ref(tutor('ryan'), path).set(value))
      await assertFails(ref(tutor('sam'), path).set(value))
    }
    for (const [path, value] of OWNED_NODES(KEY_RYAN)) {
      await assertSucceeds(ref(tutor('ryan'), path).set(value))
    }
  })

  it('shuts a handled tutor (not ryan) out of the plain lesson key', async () => {
    await assertFails(ref(tutor('sam'), `sessions/${LESSON}/state`).set('active'))
  })
})

describe('tutor-only reads follow the same ownership', () => {
  it('lets only the owner (or an admin) read peer help and the archive for a tutor key', async () => {
    // One context's database() can only be created once, so seed both nodes with one write.
    await testEnv.withSecurityRulesDisabled((ctx) =>
      ref(ctx, '/').update({
        [`peerHelp/${KEY_SAM}/x`]: true,
        [`sessionArchive/${KEY_SAM}/visits`]: true,
      })
    )
    await assertSucceeds(ref(tutor('sam'), `peerHelp/${KEY_SAM}`).get())
    await assertSucceeds(ref(tutor('sam'), `sessionArchive/${KEY_SAM}`).get())
    await assertFails(ref(tutor('ryan'), `peerHelp/${KEY_SAM}`).get())
    await assertFails(ref(tutor('ryan'), `sessionArchive/${KEY_SAM}`).get())
    await assertSucceeds(ref(as.admin, `peerHelp/${KEY_SAM}`).get())
  })
})

describe('rooms (permanent class links)', () => {
  const room = { lessonId: LESSON, sessionKey: KEY_SAM, startedAt: 1000 }

  it('lets a tutor open and close only their own room, and an admin any', async () => {
    await assertSucceeds(ref(tutor('sam'), 'rooms/sam').set(room))
    await assertSucceeds(ref(tutor('sam'), 'rooms/sam').remove())
    await assertFails(ref(tutor('sam'), 'rooms/ryan').set(room))
    await assertFails(ref(tutor(null), 'rooms/sam').set(room))
    await assertSucceeds(ref(as.admin, 'rooms/ryan').set(room))
  })

  it('lets a signed-in student read a room, but not write one', async () => {
    await testEnv.withSecurityRulesDisabled((ctx) => ref(ctx, 'rooms/sam').set(room))
    await assertSucceeds(ref(as.student, 'rooms/sam').get())
    await assertFails(ref(as.student, 'rooms/sam').set(room))
    await assertFails(ref(as.anonymous, 'rooms/sam').get())
  })

  it('only accepts the room shape', async () => {
    await assertFails(ref(tutor('sam'), 'rooms/sam').set({ lessonId: LESSON }))
    await assertFails(ref(tutor('sam'), 'rooms/sam').set({ ...room, extra: 'x' }))
    await assertFails(ref(tutor('sam'), 'rooms/sam').set({ ...room, lessonId: '' }))
  })
})
