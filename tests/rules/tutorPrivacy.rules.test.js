import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { createTestEnvironment, STUDENT_ID } from './setup.js'

// Tutor privacy (Ryan, 4 Dec 2026, "Yes tutor privacy"): what a second tutor can reach.
// Ryan is an admin with handle `ryan`; tutor A (sam) and tutor B (kim) are tutors with their own
// link names; a student is signed in anonymously with no role.

let testEnv

beforeAll(async () => {
  testEnv = await createTestEnvironment()
})

afterAll(async () => {
  await testEnv?.cleanup()
})

beforeEach(async () => {
  await testEnv.clearFirestore()
})

// A fresh context per use: a context's firestore() can only be set up once.
const ryan = () => testEnv.authenticatedContext('ryan-uid', { role: 'admin', handle: 'ryan' })
const tutorA = () => testEnv.authenticatedContext('tutor-a', { role: 'teacher', handle: 'sam' })
const tutorB = () => testEnv.authenticatedContext('tutor-b', { role: 'teacher', handle: 'kim' })
const student = () => testEnv.authenticatedContext(STUDENT_ID)

const doc = (ctx, path) => ctx.firestore().doc(path)
const seed = (path, data) =>
  testEnv.withSecurityRulesDisabled((ctx) => ctx.firestore().doc(path).set(data))

describe('class lists, saved work and typing: only the classes Ryan gives a tutor', () => {
  const ENTRY = 'classes/maple/roster/r1'
  const entry = { displayName: 'Jamie B.', createdAt: 1, createdBy: 'tutor-a' }

  beforeEach(async () => {
    await seed('classes/maple', { name: 'Maple', archived: false, tutorIds: ['tutor-a'] })
    await seed('classes/oak', { name: 'Oak', archived: false })
    await seed(ENTRY, entry)
    await seed('classes/oak/roster/r9', { displayName: 'Ava C.', createdAt: 1, createdBy: null })
  })

  it('lets tutor A see and add names in their class, but not rename or delete them', async () => {
    await assertSucceeds(doc(tutorA(), ENTRY).get())
    await assertSucceeds(tutorA().firestore().collection('classes/maple/roster').get())
    await assertSucceeds(doc(tutorA(), 'classes/maple/roster/r2').set(entry))
    await assertFails(doc(tutorA(), ENTRY).update({ displayName: 'Jamie Br.' }))
    await assertFails(doc(tutorA(), ENTRY).delete())
  })

  it('keeps tutor B out of a class they were not given', async () => {
    await assertFails(doc(tutorB(), ENTRY).get())
    await assertFails(tutorB().firestore().collection('classes/maple/roster').get())
    await assertFails(doc(tutorB(), 'classes/maple/roster/r3').set(entry))
    await assertFails(doc(tutorB(), ENTRY).delete())
  })

  it('treats a class with no tutorIds as Ryan only', async () => {
    await assertFails(doc(tutorA(), 'classes/oak/roster/r9').get())
    await assertFails(tutorA().firestore().collection('classes/oak/roster').get())
    await assertSucceeds(doc(ryan(), 'classes/oak/roster/r9').get())
    await assertFails(doc(tutorA(), 'classes/nope/roster/r1').get())
  })

  it('lets Ryan do everything he does today, in every class', async () => {
    for (const cls of ['maple', 'oak']) {
      await assertSucceeds(ryan().firestore().collection(`classes/${cls}/roster`).get())
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new`).set(entry))
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new`).update({ displayName: 'X Y.' }))
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new/work/w1`).set({ kind: 'code' }))
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new/work/w1/chunks/0`).set({}))
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new/typing/t1`).set({ wpm: 9 }))
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new/typing/t1`).delete())
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new/work/w1/chunks/0`).delete())
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new/work/w1`).delete())
      await assertSucceeds(doc(ryan(), `classes/${cls}/roster/new`).delete())
    }
  })

  it.each(['work/python-l1__1', 'work/python-l1__1/chunks/0', 'typing/t1'])(
    '%s: tutor A saves and reads in their class; tutor B and students cannot; only Ryan deletes',
    async (sub) => {
      const path = `${ENTRY}/${sub}`
      await assertSucceeds(doc(tutorA(), path).set({ kind: 'code', code: 'print(1)' }))
      await assertSucceeds(doc(tutorA(), path).set({ kind: 'code', code: 'print(2)' }))
      await assertSucceeds(doc(tutorA(), path).get())
      await assertFails(doc(tutorB(), path).get())
      await assertFails(doc(tutorB(), path).set({ kind: 'code', code: 'x' }))
      await assertFails(doc(student(), path).get())
      await assertFails(doc(student(), path).set({ kind: 'code', code: 'x' }))
      await assertFails(doc(tutorA(), path).delete())
      await assertSucceeds(doc(ryan(), path).delete())
    }
  )

  it('lets tutor A list typing scores newest first in their class only', async () => {
    const q = (ctx, cls, id) =>
      ctx.firestore().collection(`classes/${cls}/roster/${id}/typing`).orderBy('recordedAt', 'desc')
    await assertSucceeds(q(tutorA(), 'maple', 'r1').get())
    await assertFails(q(tutorB(), 'maple', 'r1').get())
    await assertFails(q(tutorA(), 'oak', 'r9').get())
  })

  it('leaves class names public and tutorIds admin-written', async () => {
    await assertSucceeds(doc(student(), 'classes/maple').get())
    await assertFails(doc(tutorA(), 'classes/maple').update({ tutorIds: ['tutor-a', 'tutor-b'] }))
    await assertFails(doc(tutorB(), 'classes/maple').update({ tutorIds: ['tutor-b'] }))
    await assertSucceeds(doc(ryan(), 'classes/maple').update({ tutorIds: ['tutor-a', 'tutor-b'] }))
    await assertSucceeds(doc(tutorB(), ENTRY).get())
  })
})
