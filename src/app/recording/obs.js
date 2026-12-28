// The optional link to OBS on this computer (obs-websocket v5), held by the recording pop-out.
// Nothing here throws or waits for ever: `problem` says in plain words what went wrong.

const PASSWORD_KEY = 'headstart_obs_password' // this browser only
const WAIT_MS = 5000
const FIRST_LINK_MS = 30000 // Chrome may first ask to allow local network access
const OUTPUTS = 1 << 6 // the only events asked for: recording started, stopped, paused
const OUTPUT = { STARTED: 'on', RESUMED: 'on', PAUSED: 'paused', STOPPED: 'off' }

const NO_ANSWER =
  'OBS did not answer. Is it open, with its WebSocket server on? If the browser asks to allow local network access, press Allow.'
const WRONG = 'Wrong OBS password. Copy it again from OBS.'
const DROPPED = 'The link to OBS dropped. Check OBS.'

async function sha(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
}

/** `state`: saved (a password is kept), linked, busy, output ('on' | 'paused' | 'off'), problem. */
export function createObs() {
  let password = localStorage.getItem(PASSWORD_KEY)
  let state = { saved: password != null, linked: false, busy: false, output: 'off', problem: null }
  let socket = null
  let onFile = null
  let lastFile = false
  let linking = null
  let jobs = 0
  let claim = null // set while OBS has been asked to record and has not said yes or no
  const listeners = new Set()
  const offListeners = new Set()
  const seenOff = () => offListeners.forEach((listener) => listener())

  function set(change) {
    state = { ...state, ...change }
    listeners.forEach((listener) => listener())
  }
  function subscribe(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  /** Waits until `done()` or a problem; no answer in time is a problem too. */
  const until = (done, ms = WAIT_MS) =>
    new Promise((resolve) => {
      const timer = setTimeout(() => set({ problem: NO_ANSWER }), ms)
      const check = () => {
        if (!done() && !state.problem) return
        clearTimeout(timer)
        listeners.delete(check)
        resolve()
      }
      listeners.add(check)
      check()
    })

  const send = (op, d) => socket?.send(JSON.stringify({ op, d }))
  const request = (requestType) => send(6, { requestType, requestId: requestType })

  function close() {
    const old = socket
    socket = null
    old?.close()
    set({ linked: false, output: 'off' })
  }

  function heard(d) {
    const output = OUTPUT[d.eventData.outputState.replace('OBS_WEBSOCKET_OUTPUT_', '')]
    if (!output) return // starting, stopping
    if (output === 'on' && state.output === 'off' && lastFile) onFile = null
    if (d.eventData.outputPath) onFile?.(d.eventData.outputPath)
    set({ output, problem: null })
    if (output === 'off') seenOff()
  }

  function answered({ requestType, requestStatus, responseData }) {
    if (requestType === 'StartRecord') {
      if (!requestStatus.result) claim?.(false)
      claim = null
    }
    if (!requestStatus.result) {
      set({ problem: `OBS said no: ${requestStatus.comment || `error ${requestStatus.code}`}.` })
    } else if (requestType === 'GetRecordStatus') {
      localStorage.setItem(PASSWORD_KEY, password)
      const { outputActive, outputPaused } = responseData
      const output = outputPaused ? 'paused' : outputActive ? 'on' : 'off'
      set({ saved: true, linked: true, output })
      if (output === 'off') seenOff()
    } else if (responseData?.outputPath) onFile?.(responseData.outputPath)
  }

  async function connect(ms) {
    close()
    set({ problem: null })
    try {
      const ws = (socket = new WebSocket('ws://127.0.0.1:4455'))
      ws.onmessage = async ({ data }) => {
        const { op, d } = JSON.parse(data)
        if (ws !== socket) return
        if (op === 0) {
          const identify = { rpcVersion: 1, eventSubscriptions: OUTPUTS }
          if (d.authentication) {
            const secret = await sha(password + d.authentication.salt)
            identify.authentication = await sha(secret + d.authentication.challenge)
          }
          if (ws === socket) send(1, identify)
        } else if (op === 2) request('GetRecordStatus')
        else if (op === 5 && d.eventType === 'RecordStateChanged') heard(d)
        else if (op === 7) answered(d)
      }
      ws.onclose = ({ code }) => {
        if (ws !== socket) return
        const problem = code === 4009 ? WRONG : state.linked ? DROPPED : NO_ANSWER
        if (code === 4009) forget()
        socket = null
        set({ linked: false, problem })
      }
    } catch {
      set({ problem: NO_ANSWER })
    }
    await until(() => state.linked, ms)
    if (!state.linked) close()
  }

  function forget() {
    localStorage.removeItem(PASSWORD_KEY)
    password = null
    close()
    set({ saved: false, problem: null })
  }

  /** Links first if needed (one try at a time), then does the job. */
  async function busy(job, ms) {
    jobs += 1
    set({ busy: true })
    if (!state.linked) {
      linking ??= connect(ms).finally(() => (linking = null))
      await linking
    }
    if (state.linked) await job?.()
    jobs -= 1
    set({ busy: jobs > 0 })
  }

  return {
    get: () => state,
    subscribe,
    close,
    forget,
    /** Calls `listener` each time OBS is found not recording. */
    onOff(listener) {
      offListeners.add(listener)
      return () => offListeners.delete(listener)
    },
    link(typed) {
      password = typed
      return busy(null, FIRST_LINK_MS)
    },
    /** Links again from nothing after a problem, so what OBS is doing is asked afresh. */
    relink() {
      if (state.problem) close()
      return busy()
    },
    /**
     * True once OBS is recording. One already going is left as it is. `setOurs(true)` as OBS is
     * asked (it may start late, or this window close first), then false if it says no.
     */
    async start(setOurs) {
      await busy(async () => {
        if (state.output !== 'off') return
        claim = setOurs
        setOurs(true)
        set({ problem: null })
        request('StartRecord')
        await until(() => state.output !== 'off')
      })
      return state.output !== 'off'
    },
    /** True only once OBS is known not to be recording, with no Start still unanswered. */
    async stop() {
      await busy(async () => {
        if (state.output === 'off') return
        set({ problem: null })
        request('StopRecord')
        await until(() => state.output === 'off')
      })
      return state.linked && state.output === 'off' && !claim
    },
    /** Gives `listener` each file OBS saves; once let go, only one already being recorded. */
    follow(listener) {
      onFile = listener
      lastFile = false
      return () => (lastFile = true)
    },
  }
}
