import { useEffect } from 'react'
import { onDisconnect, onValue, ref, remove, set } from 'firebase/database'
import { db } from '../../shared/firebase'
import { roomPath } from '../../shared/tutorRoom'
import { normaliseHandle } from '../../shared/sessionKey'

// Keeps the tutor's permanent class link pointed at the lesson they have live: written while the
// session is waiting, active or in the sandbox, removed when it ends, the tab closes or the
// connection drops (onDisconnect). Only a tutor with a handle has a room. See
// src/shared/tutorRoom.js.
//
// A dropped connection, or another of the tutor's tabs closing, can remove the room while this
// session is still live, so it is watched and put back. Only an empty room is filled, and only by
// the session that was last seen in it: once another lesson has had the link, an older tab never
// takes it back. Nothing is put back while offline, as a queued
// write would land on top of whatever the room holds by then.
export function useTutorRoom({ handle, lessonId, sessionKey, state }) {
  const clean = normaliseHandle(handle)
  const live = state === 'waiting' || state === 'active' || state === 'sandbox'
  useEffect(() => {
    if (!clean || !lessonId || !live) return undefined
    const roomRef = ref(db, roomPath(clean))
    const quietly = (promise, what) =>
      Promise.resolve(promise).catch((err) => console.warn(`[room] could not ${what}`, err))
    // A refused write is rolled back to an empty room, which must not start another one.
    let writing = false
    const mine = sessionKey ?? lessonId
    let lastOwner = mine
    const open = () => {
      writing = true
      quietly(onDisconnect(roomRef).remove(), 'arm the disconnect cleanup')
      quietly(
        set(roomRef, { lessonId, sessionKey: mine, startedAt: Date.now() }),
        'open the room'
      ).finally(() => {
        writing = false
      })
    }
    open()
    // Listened to afresh on each connection, so the first answer is the database's own.
    let stopWatching = null
    const stop = () => {
      stopWatching?.()
      stopWatching = null
    }
    const unsubscribe = onValue(ref(db, '.info/connected'), (connection) => {
      if (connection.val() !== true) return stop()
      stopWatching ??= onValue(roomRef, (room) => {
        if (room.exists()) lastOwner = room.val()?.sessionKey
        else if (lastOwner === mine && !writing) open()
      })
    })
    return () => {
      // Before the remove, or this tab would put its own room straight back.
      unsubscribe()
      stop()
      quietly(remove(roomRef), 'close the room')
    }
  }, [clean, lessonId, sessionKey, live])
}
