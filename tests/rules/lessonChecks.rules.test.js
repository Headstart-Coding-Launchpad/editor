import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { contexts, createTestEnvironment } from './setup.js'

// Lesson check records (firestore.rules `lessonChecks/{lessonId}`): written only by the CLI's
// `lessons ready-all --write` with the Admin SDK; tutors and admins read; admins delete.

let testEnv
let as

beforeAll(async () => {
  testEnv = await createTestEnvironment()
  as = contexts(testEnv)
})

afterAll(async () => {
  await testEnv?.cleanup()
})

const RECORD = {
  lessonId: 'counting-comets',
  result: 'not_ready',
  checkedAt: 1764474000000,
  fingerprint: 'abc123',
  lessonVersion: 4,
  taskCount: 7,
  passedCount: 6,
  failed: [{ taskId: 3, taskNumber: 3, title: 'Count to ten', reason: 'Marked wrong.' }],
  unchecked: [],
  checker: 'lessons ready-all',
}
const PATH = 'lessonChecks/counting-comets'
const doc = (ctx, path = PATH) => ctx.firestore().doc(path)

beforeEach(async () => {
  await testEnv.clearFirestore()
  // As the CLI writes it: the Admin SDK, which the rules do not govern.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await doc(ctx).set(RECORD)
  })
})

describe('lesson check rules', () => {
  it('lets tutors and admins read a record and list them all', async () => {
    await assertSucceeds(doc(as.teacher).get())
    await assertSucceeds(doc(as.admin).get())
    await assertSucceeds(as.teacher.firestore().collection('lessonChecks').get())
    await assertSucceeds(as.admin.firestore().collection('lessonChecks').get())
  })

  it('never lets students or signed-out visitors read one', async () => {
    await assertFails(doc(as.student).get())
    await assertFails(doc(as.anonymous).get())
    await assertFails(as.student.firestore().collection('lessonChecks').get())
  })

  it('lets nobody create or change a record from the app, admins included', async () => {
    // A fresh context per call: one context's firestore() can only be started once.
    for (const role of ['admin', 'teacher', 'student', 'anonymous']) {
      await assertFails(doc(as[role], 'lessonChecks/new-lesson').set(RECORD))
      await assertFails(doc(as[role]).update({ result: 'ready' }))
      await assertFails(doc(as[role]).set({ ...RECORD, result: 'ready' }))
    }
  })

  it('lets an admin delete a record (deleting its lesson), and nobody else', async () => {
    await assertFails(doc(as.teacher).delete())
    await assertFails(doc(as.student).delete())
    await assertFails(doc(as.anonymous).delete())
    await assertSucceeds(doc(as.admin).delete())
  })
})
