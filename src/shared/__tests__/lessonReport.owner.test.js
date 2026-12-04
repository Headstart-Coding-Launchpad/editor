// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildSessionReport, reportOwnerUid } from '../lessonReport'

describe('reportOwnerUid (tutor privacy)', () => {
  it('makes a report the tutor’s who ends it', () => {
    expect(reportOwnerUid({ role: 'teacher', uid: 'tutor-a', sessionOwnerUid: 'tutor-a' })).toBe(
      'tutor-a'
    )
    // Never someone else's: firestore.rules lets a tutor save only their own.
    expect(reportOwnerUid({ role: 'teacher', uid: 'tutor-a', sessionOwnerUid: 'ryan-uid' })).toBe(
      'tutor-a'
    )
  })

  it('keeps a report an admin ends for a tutor’s class with that tutor', () => {
    expect(reportOwnerUid({ role: 'admin', uid: 'ryan-uid', sessionOwnerUid: 'tutor-a' })).toBe(
      'tutor-a'
    )
    expect(reportOwnerUid({ role: 'admin', uid: 'ryan-uid', sessionOwnerUid: null })).toBe(
      'ryan-uid'
    )
  })
})

describe('buildSessionReport ownerUid', () => {
  const session = { startedAt: 1000, endedAt: 2000, students: {} }
  const lesson = { id: 'demo', title: 'Demo', tasks: [] }

  it('records the owner on the saved report', () => {
    expect(buildSessionReport({ session, lesson, ownerUid: 'tutor-a' }).ownerUid).toBe('tutor-a')
  })

  it('leaves it out when there is none', () => {
    expect(buildSessionReport({ session, lesson })).not.toHaveProperty('ownerUid')
  })
})
