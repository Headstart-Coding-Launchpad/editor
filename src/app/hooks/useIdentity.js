import { useState, useEffect, useCallback, useRef } from 'react'
import { beforeAuthStateChanged, onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import { auth } from '../../shared/firebase'
import { IDENTITY_KEY as STORAGE_KEY, adoptIdentity, otherIds } from '../../shared/carryOver'

const MAX_SIGN_IN_ATTEMPTS = 3
const RETRY_DELAY_MS = 800
const ATTEMPT_TIMEOUT_MS = 8000 // Firebase's own wait is 30s

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// A request given up on can still answer later. Once one anonymous account is signed in, Firebase
// is told to refuse any other, so a late answer can't swap the child's id mid-lesson.
let guarded = false
function keepFirstAccount() {
  if (guarded) return
  guarded = true
  beforeAuthStateChanged(auth, (next) => {
    const now = auth.currentUser
    if (now?.isAnonymous && next?.isAnonymous && next.uid !== now.uid) {
      throw new Error('Late anonymous sign-in ignored')
    }
  })
}

function signInOnce() {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      keepFirstAccount()
      reject(new Error('Sign-in timed out'))
    }, ATTEMPT_TIMEOUT_MS)
  })
  return Promise.race([signInAnonymously(auth), timeout]).finally(() => clearTimeout(timer))
}

// Retries signInAnonymously a few times with a short, linearly-increasing delay before
// giving up. A blocked/failed anonymous sign-in (privacy settings, an ad blocker, a
// transient network blip) previously fell back to a local-only UUID on the first error —
// that UUID has no backing Firebase Auth session, so every subsequent Realtime Database
// write (which requires auth.uid === $anonymousId) is silently rejected. Retrying first
// gives a transient failure a real chance to resolve before that fallback is taken.
async function signInWithRetry() {
  let lastErr = null
  for (let attempt = 1; attempt <= MAX_SIGN_IN_ATTEMPTS; attempt++) {
    try {
      const cred = await signInOnce()
      return cred.user.uid
    } catch (err) {
      // An earlier, timed-out request may have signed us in by now.
      if (auth.currentUser) return auth.currentUser.uid
      lastErr = err
      if (attempt < MAX_SIGN_IN_ATTEMPTS) await wait(RETRY_DELAY_MS * attempt)
    }
  }
  throw lastErr
}

export function useIdentity() {
  const [identity, setIdentity] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [authUid, setAuthUid] = useState(null)
  const [authError, setAuthError] = useState(false)
  const [signInAttempt, setSignInAttempt] = useState(0)
  const fallbackUid = useRef(null) // the made-up uid used while sign-in is blocked

  // Ensure an anonymous Firebase Auth session exists and capture the stable UID.
  // browserLocalPersistence (set in firebase.js) makes this UID persistent across
  // page reloads so it can serve as the stable student key in the Realtime Database.
  useEffect(() => {
    let cancelled = false
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setAuthUid(user.uid)
        setAuthError(false)
      } else {
        signInWithRetry()
          .then((uid) => {
            if (cancelled) return
            setAuthUid(uid)
            setAuthError(false)
          })
          .catch((err) => {
            if (cancelled) return
            console.warn('Anonymous sign-in failed after retries; falling back to local UUID:', err)
            fallbackUid.current = crypto.randomUUID()
            setAuthUid(fallbackUid.current)
            setAuthError(true)
          })
      }
    })
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [signInAttempt])

  // Re-subscribes to auth state, which re-triggers the sign-in (and its retries) above.
  const retrySignIn = useCallback(() => {
    setAuthError(false)
    setSignInAttempt((n) => n + 1)
  }, [])

  // Load identity from localStorage once the Firebase UID is known.
  // If the stored anonymousId differs from the Firebase UID (legacy UUID, or a new anonymous
  // session), migrate it so database writes pass the per-student auth rules, and file the saved
  // work under the new id so it is still found. A made-up fallback uid changes nothing.
  useEffect(() => {
    if (authUid == null) return
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      let parsed = null
      try {
        parsed = JSON.parse(raw)
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
      if (parsed) {
        const blocked = authUid === fallbackUid.current
        setIdentity(blocked ? parsed : adoptIdentity(localStorage, parsed, authUid))
      }
    } catch (err) {
      console.warn('Could not read the saved identity:', err)
    }
    setLoaded(true)
  }, [authUid])

  function save(id) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(id))
    setIdentity(id)
  }

  /** Create a fresh identity (new session or first ever visit). */
  function createIdentity(displayName, sessionTimestamp) {
    const kept = authUid === fallbackUid.current && identity?.anonymousId
    const anonymousId = kept || authUid
    const oldIds = otherIds(identity, anonymousId)
    const id = {
      anonymousId,
      ...(oldIds.length && { oldIds }),
      displayName,
      lastSessionTimestamp: sessionTimestamp,
    }
    save(id)
    return id
  }

  /** Update only the session timestamp (called after joining an existing session). */
  function updateTimestamp(sessionTimestamp) {
    if (!identity) return
    const updated = { ...identity, lastSessionTimestamp: sessionTimestamp }
    save(updated)
  }

  /** Update only the display name (teacher rename). */
  function updateDisplayName(displayName) {
    if (!identity) return
    const updated = { ...identity, displayName }
    save(updated)
  }

  return {
    identity,
    loaded,
    authError,
    retrySignIn,
    createIdentity,
    updateTimestamp,
    updateDisplayName,
  }
}
