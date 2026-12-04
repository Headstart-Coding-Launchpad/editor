import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot } from 'firebase/firestore'
import { firestore } from '../../shared/firebase'
import { CLASS_COLLECTION, classOpenTo } from '../../shared/lessonForks'
import { subscribeRoster } from '../../shared/roster/rosterService'

// The live roster of one class ([{ id, displayName, … }], sorted by name), for the tutor's
// Match students panel and the Admin roster editor. Empty while there is no class.
export function useClassRoster(classId) {
  const [state, setState] = useState({ classId: null, roster: [], loading: false, error: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!classId) {
      setState({ classId: null, roster: [], loading: false, error: null })
      return undefined
    }
    // A retry keeps the refusal showing until it is answered (see below).
    setState((prev) =>
      prev.classId === classId && attempt
        ? prev
        : { classId, roster: [], loading: true, error: null }
    )
    return subscribeRoster(
      classId,
      (roster) => setState({ classId, roster, loading: false, error: null }),
      (error) => setState({ classId, roster: [], loading: false, error })
    )
  }, [classId, attempt])

  // Refused (a tutor the class isn't given to, tutor privacy): try again on the class record's
  // first snapshot (a grant may have landed since) and each change after, so a grant opens the
  // list without a reload. The record is public.
  const refused = state.classId === classId && state.error?.code === 'permission-denied'
  useEffect(() => {
    if (!refused) return undefined
    const retry = () => setAttempt((n) => n + 1)
    return onSnapshot(doc(firestore, CLASS_COLLECTION, classId), retry, () => {})
  }, [refused, classId])

  // Never hand back the previous class's roster while the next one loads.
  return state.classId === (classId || null)
    ? state
    : { classId: classId || null, roster: [], loading: !!classId, error: null }
}

// The active (unarchived) class records open to this tutor (signed-in `uid` and `role`; see
// classOpenTo), sorted by name, for a stock lesson's class picker; null until known. `classes` is publicly readable
// (firestore.rules); read only while `enabled`.
export function useClassList(enabled, uid = null, role = null) {
  const isAdmin = role === 'admin'
  const [classes, setClasses] = useState(null) // null: not known yet, or the listener failed
  useEffect(() => {
    if (!enabled) return undefined
    return onSnapshot(
      collection(firestore, CLASS_COLLECTION),
      (snap) =>
        setClasses(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((cls) => !cls.archived && classOpenTo(cls, { uid, isAdmin }))
            .map((cls) => ({ id: cls.id, name: String(cls.name ?? cls.id) }))
            .sort((a, b) => a.name.localeCompare(b.name))
        ),
      () => setClasses(null)
    )
  }, [enabled, uid, isAdmin])
  return classes
}
