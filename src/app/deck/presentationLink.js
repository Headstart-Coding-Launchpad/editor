import { useEffect } from 'react'
import { useLatestRef } from '../hooks/useLatestRef'
import { FAILED, no } from './deckData'

// The tutor view and the presentation window of one class talk here for the Stream Deck, inside the
// browser: nothing goes to Firebase. The window holds a lock for as long as it is open, so the
// tutor view knows the moment it goes, even if it crashed.
const nameOf = (sessionKey) => `launchpad-deck ${sessionKey}`
const HEARD_MS = 1500 // a window that is there says so at once, then has
const DONE_MS = 10_000 // this long to finish: on slow wifi a Go Live takes a while
let asked = 0

/** In the tutor view: hears the window open, close and be clicked in; `ask` has it do something. */
export function watchPresentation(sessionKey, { onOpen, onUsed }) {
  const channel = new BroadcastChannel(nameOf(sessionKey))
  const tell = (message) => channel.postMessage(message)
  const stopped = new AbortController()
  const waiting = new Map() // the presses it is doing: id -> { answer(result), giveUp(ms, say) }
  let watching = false

  function gone() {
    onOpen(false)
    waiting.forEach(({ answer }) => answer(no('NO ANSWER')))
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
    else if (data.is === 'did') waiting.get(data.id)?.answer(data.result)
    else if (data.is === 'heard') waiting.get(data.id)?.giveUp(DONE_MS, 'NO ANSWER')
  }
  tell({ is: 'anyone' })

  return {
    ask(command) {
      const id = `${Date.now()} ${(asked += 1)}`
      return new Promise((resolve) => {
        let timer
        const answer = (result) => {
          clearTimeout(timer)
          waiting.delete(id)
          resolve(result)
        }
        const giveUp = (ms, say) => {
          clearTimeout(timer)
          timer = setTimeout(() => answer(no(say)), ms)
        }
        waiting.set(id, { answer, giveUp })
        giveUp(HEARD_MS, 'OPEN THE PRESENTATION FIRST')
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
        tell({ is: 'heard', id: data.id })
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
