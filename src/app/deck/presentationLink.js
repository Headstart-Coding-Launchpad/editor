import { useEffect } from 'react'
import { useLatestRef } from '../hooks/useLatestRef'
import { FAILED, no } from './deckData'

// The tutor view and the presentation window of one class talk here for the Stream Deck, inside the
// browser: nothing goes to Firebase. The window holds a lock for as long as it is open, so the
// tutor view knows the moment it goes, even if it crashed.
const nameOf = (sessionKey) => `launchpad-deck ${sessionKey}`
const ANSWER_MS = 1500
let asked = 0

/** In the tutor view: hears the window open, close and be clicked in; `ask` has it do something. */
export function watchPresentation(sessionKey, { onOpen, onUsed }) {
  const channel = new BroadcastChannel(nameOf(sessionKey))
  const tell = (message) => channel.postMessage(message)
  const stopped = new AbortController()
  const waiting = new Map()
  let watching = false

  function gone() {
    onOpen(false)
    tell({ is: 'anyone' }) // there may be a second one
  }
  async function waitUntilGone() {
    if (watching || !navigator.locks) return
    watching = true
    try {
      await navigator.locks.request(nameOf(sessionKey), { signal: stopped.signal }, () => {})
    } catch {
      return // stopped
    }
    watching = false
    gone()
  }
  channel.onmessage = ({ data }) => {
    if (data.is === 'here') {
      onOpen(true)
      waitUntilGone()
    } else if (data.is === 'gone') gone()
    else if (data.is === 'used') onUsed()
    else if (data.is === 'did') waiting.get(data.id)?.(data.result)
  }
  tell({ is: 'anyone' })

  return {
    ask(command) {
      const id = `${Date.now()} ${(asked += 1)}`
      return new Promise((resolve) => {
        const answer = (result) => {
          clearTimeout(timer)
          waiting.delete(id)
          resolve(result)
        }
        const timer = setTimeout(() => answer(no('OPEN THE PRESENTATION FIRST')), ANSWER_MS)
        waiting.set(id, answer)
        tell({ is: 'do', id, command })
      })
    },
    stop() {
      stopped.abort()
      channel.close()
    },
  }
}

/** In the presentation window: `act({ do, taskId })` does what the tutor view asks and answers it. */
export function usePresentationDeck(sessionKey, act) {
  const latest = useLatestRef(act)
  useEffect(() => {
    if (!window.BroadcastChannel) return undefined // an old browser: only the deck goes without
    const channel = new BroadcastChannel(nameOf(sessionKey))
    const tell = (message) => channel.postMessage(message)
    const stopped = new AbortController()
    let letGo = null // set while this is the window that answers
    const hold = () => {
      tell({ is: 'here' })
      return new Promise((resolve) => (letGo = resolve))
    }
    if (navigator.locks) {
      navigator.locks.request(nameOf(sessionKey), { signal: stopped.signal }, hold).catch(() => {}) // stopped
    } else hold()
    channel.onmessage = async ({ data }) => {
      if (!letGo) return
      if (data.is === 'anyone') tell({ is: 'here' })
      if (data.is === 'do') {
        const result = await Promise.resolve(latest.current(data.command)).catch((err) => {
          console.warn(`[deck] ${data.command.do} did not work`, err)
          return FAILED
        })
        if (!stopped.signal.aborted) tell({ is: 'did', id: data.id, result })
      }
    }
    const used = () => tell({ is: 'used' })
    window.addEventListener('focus', used)
    return () => {
      window.removeEventListener('focus', used)
      if (letGo) tell({ is: 'gone' })
      stopped.abort()
      letGo?.()
      channel.close()
    }
  }, [sessionKey, latest])
}
