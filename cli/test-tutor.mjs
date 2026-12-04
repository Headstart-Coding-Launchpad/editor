// The test tutor (AUDIT_TUTOR_EMAIL / AUDIT_TUTOR_PASSWORD) that `lessons screenshot` session
// views and scripts/hsc-audit sign in as. Every tutor runs their own class on `lessonId~handle`
// (per-tutor sessions, src/shared/sessionKey.js; tutor privacy: no handle, no class), so its
// students need `?t=<handle>` and cleanup removes the session-key nodes. The handle is read from
// the account's own claim in its ID token, never hard-coded.
import { normaliseHandle, sessionKeyOf } from '../src/shared/sessionKey.js'

/** The `handle` claim inside a Firebase ID token, normalised, or '' when it has none. */
export function handleFromIdToken(idToken) {
  try {
    const payload = String(idToken).split('.')[1]
    return normaliseHandle(JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).handle)
  } catch {
    return ''
  }
}

/** Every top-level Realtime Database node keyed by session key (`$lessonId`), from the rules. */
export function lessonKeyedNodes(rulesText) {
  const rules = JSON.parse(rulesText.replace(/^\s*\/\/.*$/gm, '')).rules
  return Object.entries(rules)
    .filter(([, v]) => v && typeof v === 'object' && '$lessonId' in v)
    .map(([k]) => k)
}

/** The Realtime Database key of the test tutor's class on `lessonId`. */
export function testTutorSessionKey(lessonId, handle) {
  return sessionKeyOf(lessonId, handle)
}

/** The student link (hash route) into the test tutor's class. */
export function studentLessonHash(lessonId, handle) {
  return `#/lesson/${lessonId}?t=${normaliseHandle(handle)}`
}

/** Signs in over REST: `{ idToken, handle }`. Throws when the login fails or has no link name. */
export async function signInTestTutor({ apiKey, email, password }, fetchImpl = fetch) {
  const res = await fetchImpl(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  ).then((r) => r.json())
  if (!res.idToken) throw new Error(`Test tutor sign-in failed: ${res.error?.message}`)
  const handle = handleFromIdToken(res.idToken)
  if (!handle) {
    throw new Error(
      'The test tutor has no link name (handle claim), so it cannot run a class. Give it one in Admin > Accounts.'
    )
  }
  return { idToken: res.idToken, handle }
}
