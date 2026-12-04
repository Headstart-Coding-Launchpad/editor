// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { reportOwnerUid } from '../lessonReport'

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
