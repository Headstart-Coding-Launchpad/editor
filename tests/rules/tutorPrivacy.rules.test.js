import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import firebase from 'firebase/compat/app'
import 'firebase/compat/firestore'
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

describe('past lesson reports: only the classes a tutor taught', () => {
  const REPORTS = 'lessons/lesson-1/sessionReports'
  const report = (ownerUid, extra = {}) => ({
    lessonId: 'lesson-1',
    startedAt: 1000,
    students: [],
    ...(ownerUid ? { ownerUid } : {}),
    ...extra,
  })

  beforeEach(async () => {
    await seed(`${REPORTS}/a1`, report('tutor-a'))
    await seed(`${REPORTS}/b1`, report('tutor-b'))
    await seed(`${REPORTS}/r1`, report('ryan-uid'))
    await seed(`${REPORTS}/old`, report(null))
  })

  const mine = (ctx, uid) => ctx.firestore().collection(REPORTS).where('ownerUid', '==', uid).get()

  it('lets tutor A read and list only their own reports', async () => {
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a1`).get())
    await assertSucceeds(mine(tutorA(), 'tutor-a'))
    await assertFails(doc(tutorA(), `${REPORTS}/b1`).get())
    await assertFails(doc(tutorA(), `${REPORTS}/r1`).get())
    await assertFails(mine(tutorA(), 'tutor-b'))
    await assertFails(tutorA().firestore().collection(REPORTS).get())
    await assertFails(tutorA().firestore().collectionGroup('sessionReports').get())
  })

  it('keeps reports saved before owners (no ownerUid) to Ryan', async () => {
    await assertFails(doc(tutorA(), `${REPORTS}/old`).get())
    await assertSucceeds(doc(ryan(), `${REPORTS}/old`).get())
  })

  // End Session's first read: nothing saved yet reads as missing, a report that is not theirs is
  // refused, and then theirs goes under its own id (`{sessionId}~{uid}`), never into the other.
  it('lets a tutor tell "none saved yet" from "not yours", and save theirs beside it', async () => {
    const none = await assertSucceeds(doc(tutorA(), `${REPORTS}/none`).get())
    expect(none.exists).toBe(false)
    await assertFails(doc(student(), `${REPORTS}/none`).get())
    await assertFails(doc(tutorA(), `${REPORTS}/old`).get())
    await assertSucceeds(doc(tutorA(), `${REPORTS}/old~tutor-a`).get())
    await assertSucceeds(doc(tutorA(), `${REPORTS}/old~tutor-a`).set(report('tutor-a')))
    await assertSucceeds(doc(tutorA(), `${REPORTS}/old~tutor-a`).set(report('tutor-a', { x: 1 })))
    await assertFails(doc(tutorA(), `${REPORTS}/old`).set(report('tutor-a')))
  })

  it('lets a tutor save a report only as themselves', async () => {
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a2`).set(report('tutor-a')))
    await assertFails(doc(tutorA(), `${REPORTS}/a3`).set(report('tutor-b')))
    await assertFails(doc(student(), `${REPORTS}/s1`).set(report(STUDENT_ID)))
  })

  // A tutor tab still on the build before owners saves with no ownerUid. It must still end its
  // class once these rules are live; the report it leaves is Ryan's only.
  it('lets a tutor tab on the old build save an ownerless report it then cannot read', async () => {
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a4`).set(report(null)))
    await assertFails(doc(tutorA(), `${REPORTS}/a4`).get())
    await assertFails(doc(tutorA(), `${REPORTS}/a4`).set(report('tutor-a')))
    await assertFails(doc(tutorA(), `${REPORTS}/old`).set(report(null)))
  })

  // End Session saved the report but could not end the class; the retry rewrites it with the
  // work done since. The owner may, keeping ownerUid and any teacherFeedback as saved.
  it('lets a tutor rewrite their own saved report, keeping its owner and feedback', async () => {
    const fb = { teacherFeedback: { rating: 4 } }
    await seed(`${REPORTS}/a6`, report('tutor-a', fb))
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a1`).get())
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a1`).set(report('tutor-a', { endedAt: 2000 })))
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a6`).set(report('tutor-a', { ...fb, x: 1 })))
    await assertFails(doc(tutorA(), `${REPORTS}/a1`).set(report('tutor-b', { endedAt: 2000 })))
    await assertFails(doc(tutorA(), `${REPORTS}/a1`).set(report(null, { endedAt: 2000 })))
    await assertFails(doc(tutorA(), `${REPORTS}/a6`).set(report('tutor-a', { endedAt: 2000 })))
    await assertFails(
      doc(tutorA(), `${REPORTS}/a6`).set(report('tutor-a', { teacherFeedback: { rating: 1 } }))
    )
    await assertFails(doc(tutorA(), `${REPORTS}/a1`).set(report('tutor-a', { ...fb, y: 2 })))
    await assertFails(doc(tutorB(), `${REPORTS}/a1`).set(report('tutor-b', { endedAt: 2000 })))
    await assertFails(doc(tutorB(), `${REPORTS}/a1`).set(report('tutor-a', { endedAt: 2000 })))
  })

  it('lets tutor A add feedback to their own report only, never with other changes', async () => {
    const feedback = { teacherFeedback: { rating: 4 }, ownerUid: 'tutor-a' }
    await assertSucceeds(doc(tutorA(), `${REPORTS}/a1`).set(feedback, { merge: true }))
    await assertFails(
      doc(tutorA(), `${REPORTS}/a1`).update({
        students: [{ x: 1 }],
        teacherFeedback: { rating: 2 },
      })
    )
    await assertFails(doc(tutorA(), `${REPORTS}/a1`).update({ ownerUid: 'tutor-b' }))
    await assertFails(
      doc(tutorA(), `${REPORTS}/b1`).set({ teacherFeedback: { rating: 1 } }, { merge: true })
    )
    await assertFails(doc(tutorA(), `${REPORTS}/old`).update({ teacherFeedback: { rating: 1 } }))
    await assertFails(doc(tutorA(), `${REPORTS}/a1`).delete())
  })

  it('lets Ryan read, list, change and delete every report, and save one for a tutor', async () => {
    await assertSucceeds(ryan().firestore().collection(REPORTS).orderBy('startedAt', 'desc').get())
    await assertSucceeds(
      ryan().firestore().collectionGroup('sessionReports').orderBy('startedAt', 'desc').get()
    )
    await assertSucceeds(doc(ryan(), `${REPORTS}/a1`).get())
    await assertSucceeds(
      doc(ryan(), `${REPORTS}/b1`).set({ teacherFeedback: { rating: 5 } }, { merge: true })
    )
    await assertSucceeds(doc(ryan(), `${REPORTS}/a5`).set(report('tutor-a')))
    await assertSucceeds(doc(ryan(), `${REPORTS}/old`).delete())
  })

  it('keeps students out', async () => {
    await assertFails(doc(student(), `${REPORTS}/a1`).get())
    await assertFails(student().firestore().collection(REPORTS).get())
  })
})

describe('lesson notes: tutors write them, only Ryan reads, changes or deletes them', () => {
  const NOTES = 'lessons/lesson-1/feedback'
  const note = (by) => ({
    lessonId: 'lesson-1',
    taskId: 3,
    text: 'The hint gives it away',
    teacherEmail: `${by}@example.test`,
    submittedAt: 1000,
  })

  beforeEach(async () => {
    await seed(`${NOTES}/b1`, note('kim'))
  })

  it('lets tutor A write a note (the Feedback button and the after-class step use addDoc)', async () => {
    await assertSucceeds(tutorA().firestore().collection(NOTES).add(note('sam')))
    await assertSucceeds(
      tutorA()
        .firestore()
        .collection(NOTES)
        .add({ ...note('sam'), reportId: '1000', source: 'after_class' })
    )
  })

  it('keeps tutor A out of every note, their own included', async () => {
    await assertFails(doc(tutorA(), `${NOTES}/b1`).get())
    await assertFails(tutorA().firestore().collection(NOTES).get())
    await assertFails(doc(tutorA(), `${NOTES}/b1`).set(note('sam')))
    await assertFails(doc(tutorA(), `${NOTES}/b1`).update({ resolved: true }))
    await assertFails(doc(tutorA(), `${NOTES}/b1`).delete())
  })

  it('lets Ryan read, resolve and delete notes', async () => {
    await assertSucceeds(ryan().firestore().collectionGroup('feedback').get())
    await assertSucceeds(doc(ryan(), `${NOTES}/b1`).update({ resolved: true }))
    await assertSucceeds(doc(ryan(), `${NOTES}/b1`).delete())
  })

  it('keeps students out', async () => {
    await assertFails(student().firestore().collection(NOTES).add(note('kid')))
    await assertFails(doc(student(), `${NOTES}/b1`).get())
  })
})

describe('share links and platform feedback: no switching off or overwriting another’s', () => {
  const DAY_MS = 24 * 60 * 60 * 1000
  const share = (createdBy) => ({
    createdAt: new Date(Date.now() - DAY_MS),
    createdBy,
    expiresAt: new Date(Date.now() + 29 * DAY_MS),
    revoked: false,
    kind: 'python',
    title: 'Work',
    payload: '{}',
  })
  // Revoking sets revokedAt to the request time; a server timestamp, as shareService does.
  const revoke = (ctx, id) =>
    doc(ctx, `sharedWork/${id}`).update({
      revoked: true,
      revokedAt: firebase.firestore.FieldValue.serverTimestamp(),
    })

  beforeEach(async () => {
    await seed('sharedWork/a', share('tutor-a'))
    await seed('sharedWork/b', share('tutor-b'))
    await seed('sharedWork/r', share('ryan-uid'))
    await seed('platformFeedback/b1', { text: 'Run button sticks', teacherEmail: 'kim@x.test' })
  })

  it('lets tutor A switch off only their own share links', async () => {
    await assertSucceeds(revoke(tutorA(), 'a'))
    await assertFails(revoke(tutorA(), 'b'))
    await assertFails(revoke(tutorA(), 'r'))
  })

  it('lets Ryan switch off any share link', async () => {
    await assertSucceeds(revoke(ryan(), 'b'))
    await assertSucceeds(revoke(ryan(), 'a'))
  })

  it('lets tutors send platform feedback but not read, overwrite or delete any', async () => {
    await assertSucceeds(
      tutorA().firestore().collection('platformFeedback').add({ text: 'Idea', teacherEmail: 's' })
    )
    await assertFails(doc(tutorA(), 'platformFeedback/b1').set({ text: 'gone' }))
    await assertFails(doc(tutorA(), 'platformFeedback/b1').update({ text: 'gone' }))
    await assertFails(doc(tutorA(), 'platformFeedback/b1').delete())
    await assertFails(doc(tutorA(), 'platformFeedback/b1').get())
    await assertSucceeds(doc(ryan(), 'platformFeedback/b1').update({ archived: true }))
    await assertFails(student().firestore().collection('platformFeedback').add({ text: 'x' }))
  })
})
