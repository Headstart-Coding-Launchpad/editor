import { describe, expect, it, vi } from 'vitest'
import {
  handleFromIdToken,
  signInTestTutor,
  studentLessonHash,
  testTutorSessionKey,
} from './test-tutor.mjs'

// An unsigned ID token shape: header.payload.signature, payload base64url JSON.
const token = (claims) =>
  ['h', Buffer.from(JSON.stringify(claims)).toString('base64url'), 's'].join('.')

describe('the test tutor (lessons screenshot, scripts/hsc-audit)', () => {
  it('reads the link name from the account’s own handle claim', () => {
    expect(handleFromIdToken(token({ role: 'teacher', handle: 'Audit' }))).toBe('audit')
    expect(handleFromIdToken(token({ role: 'teacher' }))).toBe('')
    expect(handleFromIdToken('not a token')).toBe('')
  })

  it('runs its class on its own session key, which its students’ links name', () => {
    expect(testTutorSessionKey('shot-abc', 'audit')).toBe('shot-abc~audit')
    expect(studentLessonHash('shot-abc', 'audit')).toBe('#/lesson/shot-abc?t=audit')
  })

  it('signs in and returns the token and handle', async () => {
    const idToken = token({ role: 'teacher', handle: 'audit' })
    const fetchImpl = vi.fn(async () => ({ json: async () => ({ idToken }) }))
    const out = await signInTestTutor({ apiKey: 'k', email: 'e', password: 'p' }, fetchImpl)
    expect(out).toEqual({ idToken, handle: 'audit' })
  })

  it('stops with a clear message when the account has no link name', async () => {
    const fetchImpl = async () => ({ json: async () => ({ idToken: token({ role: 'teacher' }) }) })
    await expect(
      signInTestTutor({ apiKey: 'k', email: 'e', password: 'p' }, fetchImpl)
    ).rejects.toThrow(/no link name/)
  })
})
