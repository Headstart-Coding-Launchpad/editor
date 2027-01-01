// The optional link to OBS on this computer (obs-websocket v5), held by the recording strip.
// Nothing here throws or waits for ever: `problem` says in plain words what went wrong, and `note`
// what OBS would not do that does not stop the recording.

// All in this browser only.
const PASSWORD_KEY = 'headstart_obs_password'
const FOLDER_KEY = 'headstart_obs_folder' // where to save, if he typed one
const THEIRS_KEY = 'headstart_obs_put_back' // OBS's own file name and folder, until they are put back
const WAIT_MS = 5000
const ASK_MS = 2000 // a setting that OBS does not answer about is left alone
const FIRST_LINK_MS = 30000 // Chrome may first ask to allow local network access
const OUTPUTS = 1 << 6 // events asked for: recording started, stopped, paused
const SCENES = 1 << 2 // and, for a live class, which scene it films
const OUTPUT = { STARTED: 'on', RESUMED: 'on', PAUSED: 'paused', STOPPED: 'off' }

const NO_ANSWER =
  'OBS did not answer. Is it open, with its WebSocket server on? If the browser asks to allow local network access, press Allow.'
const WRONG = 'Wrong OBS password. Copy it again from OBS.'
const DROPPED = 'The link to OBS dropped. Check OBS.'
const NO_PAUSE =
  'OBS did not pause, so it is still recording. In OBS, Settings > Output, the recording quality must not be "Same as stream".'
const NO_NAME = 'OBS would not take the lesson name, so it names the file its own way.'
const NO_FOLDER = 'OBS would not save to your folder, so look in its own.'
const NOT_BACK =
  "OBS's own file name or folder could not be put back yet. It is tried again next time OBS links."

const NAME = { parameterCategory: 'Output', parameterName: 'FilenameFormatting' }
const isScene = (name, wanted) => name?.trim().toLowerCase() === wanted.toLowerCase()
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** OBS's file name setting for a lesson: its title, safe for a file, then the date and time. */
export function fileNameFor(title) {
  const safe = (title ?? '').replace(/[\\/:*?"<>|%\p{Cc}\s]+/gu, ' ')
  return `${safe.trim().slice(0, 80).trim() || 'Lesson'} %CCYY-%MM-%DD %hh-%mm-%ss`
}

export const readFolder = () => localStorage.getItem(FOLDER_KEY) ?? ''
export function saveFolder(typed) {
  if (typed.trim()) localStorage.setItem(FOLDER_KEY, typed.trim())
  else localStorage.removeItem(FOLDER_KEY)
}

async function sha(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
}

/**
 * `state`: saved (a password is kept), linked, busy, output ('on' | 'paused' | 'off'), problem, note
 * and, only with `watchScene`, the name of the scene OBS films.
 */
export function createObs({ watchScene = false } = {}) {
  let password = localStorage.getItem(PASSWORD_KEY)
  let state = {
    saved: password != null,
    linked: false,
    busy: false,
    output: 'off',
    problem: null,
    note: null,
    scene: null,
  }
  let socket = null
  let onFile = null
  let lastFile = false
  let linking = null
  let jobs = 0
  let claim = null // set while OBS has been asked to record and has not said yes or no
  const listeners = new Set()
  const outputListeners = new Set()
  const waiting = new Map() // questions to OBS not answered yet, by id
  let asked = 0
  let puttingBack = null
  let changing = false
  /** OBS said what it is doing; `lengthMs` (only when asked) is how much it has recorded. */
  function told(output, lengthMs) {
    outputListeners.forEach((listener) => listener(output, lengthMs))
    if (output === 'off' && !claim) putBack()
  }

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

  /** Asks OBS something and waits: its answer, or null if it says no, nothing, or is not linked. */
  function ask(requestType, requestData) {
    return new Promise((resolve) => {
      const requestId = `${requestType} ${(asked += 1)}`
      const answer = (data) => {
        clearTimeout(timer)
        waiting.delete(requestId)
        resolve(data)
      }
      const timer = setTimeout(() => answer(null), ASK_MS)
      waiting.set(requestId, answer)
      if (socket && state.linked) send(6, { requestType, requestId, requestData })
      else answer(null)
    })
  }

  const theirs = () => JSON.parse(localStorage.getItem(THEIRS_KEY) ?? '{}')
  // Remembers OBS's own setting (unless one is still waiting to be put back), then sets ours.
  async function borrow(key, own, set) {
    if (own === undefined) return false
    localStorage.setItem(THEIRS_KEY, JSON.stringify({ [key]: own, ...theirs() }))
    return !!(await set())
  }

  const setName = (parameterValue) => ask('SetProfileParameter', { ...NAME, parameterValue })
  const setFolder = (recordDirectory) => ask('SetRecordDirectory', { recordDirectory })

  /** The next file is named after the lesson, and goes to his folder if he typed one. */
  async function nameFile(title) {
    await puttingBack
    const notes = []
    const name = await ask('GetProfileParameter', NAME)
    const named = await borrow('name', name?.parameterValue, () => setName(fileNameFor(title)))
    if (!named) notes.push(NO_NAME)
    const folder = readFolder()
    if (folder) {
      const own = (await ask('GetRecordDirectory'))?.recordDirectory
      if (!(await borrow('folder', own, () => setFolder(folder)))) notes.push(NO_FOLDER)
    }
    set({ note: notes.join(' ') || null })
  }

  /** OBS's own file name and folder again, once it is not recording (it refuses while it is). */
  function putBack() {
    const own = theirs()
    if (puttingBack || !Object.keys(own).length) return
    const again = async (change) => (await change()) ?? (await wait(1000), await change())
    puttingBack = (async () => {
      const left = { ...own }
      if ('name' in own && (await again(() => setName(own.name)))) delete left.name
      if ('folder' in own && (await again(() => setFolder(own.folder)))) delete left.folder
      if (Object.keys(left).length) localStorage.setItem(THEIRS_KEY, JSON.stringify(left))
      else localStorage.removeItem(THEIRS_KEY)
      if (Object.keys(left).length) set({ note: NOT_BACK })
      puttingBack = null
    })()
  }

  /** Films the scene with this name, if OBS has one. Never while OBS is recording. */
  async function toScene(wanted) {
    const has = await ask('GetSceneList')
    const scene = has?.scenes?.find(({ sceneName }) => isScene(sceneName, wanted))
    if (!scene || isScene(has.currentProgramSceneName, wanted) || state.output !== 'off') return
    if (!(await ask('SetCurrentProgramScene', { sceneName: scene.sceneName }))) return
    const now = await ask('GetCurrentProgramScene') // he may have changed it again
    if (now) set({ scene: now.currentProgramSceneName })
  }

  function close() {
    const old = socket
    socket = null
    old?.close()
    waiting.forEach((answer) => answer(null))
    set({ linked: false, output: 'off' })
  }

  function heard(d) {
    const output = OUTPUT[d.eventData.outputState.replace('OBS_WEBSOCKET_OUTPUT_', '')]
    if (!output) return // starting, stopping
    if (output === 'on' && state.output === 'off' && lastFile) onFile = null
    if (d.eventData.outputPath) onFile?.(d.eventData.outputPath)
    set({ output, problem: null })
    told(output)
  }

  function answered({ requestType, requestId, requestStatus, responseData }) {
    // A setting OBS refuses is a note, never a problem.
    if (waiting.has(requestId)) {
      const data = requestStatus.result ? (responseData ?? {}) : null
      return waiting.get(requestId)(data)
    }
    if (requestType === 'StartRecord') {
      if (!requestStatus.result) claim?.(false)
      claim = null
    }
    if (requestType === 'GetCurrentProgramScene') {
      set({ scene: responseData?.currentProgramSceneName ?? null })
    } else if (!requestStatus.result) {
      set({ problem: `OBS said no: ${requestStatus.comment || `error ${requestStatus.code}`}.` })
    } else if (requestType === 'GetRecordStatus') {
      localStorage.setItem(PASSWORD_KEY, password)
      const { outputActive, outputPaused } = responseData
      const output = outputPaused ? 'paused' : outputActive ? 'on' : 'off'
      set({ saved: true, linked: true, output })
      told(output, output === 'off' ? undefined : responseData.outputDuration)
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
          const identify = {
            rpcVersion: 1,
            eventSubscriptions: watchScene ? OUTPUTS | SCENES : OUTPUTS,
          }
          if (d.authentication) {
            const secret = await sha(password + d.authentication.salt)
            identify.authentication = await sha(secret + d.authentication.challenge)
          }
          if (ws === socket) send(1, identify)
        } else if (op === 2) {
          if (watchScene) request('GetCurrentProgramScene') // first, so it is known once linked
          request('GetRecordStatus')
        } else if (op === 5 && d.eventType === 'CurrentProgramSceneChanged')
          set({ scene: d.eventData.sceneName })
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

  /** Asks OBS to leave `from`, once, and waits until it has. */
  async function change(requestType, from) {
    if (changing || state.output !== from) return
    changing = true
    set({ problem: null })
    request(requestType)
    await until(() => state.output !== from)
    if (state.output !== from) set({ problem: null }) // it was already done, so it said no
    changing = false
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
    toScene,
    /** Calls `listener(output, lengthMs)` each time OBS says what it is doing. */
    onOutput(listener) {
      outputListeners.add(listener)
      return () => outputListeners.delete(listener)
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
     * Once OBS is recording, `{ aheadMs }`: how much its file already holds (0 for a new one,
     * undefined if it won't say); null if it is not. One already going is left as it is, but
     * `ours` that is paused goes on again. `setOurs(true)` as OBS is asked (it may start late, or
     * this window close first), then false if it says no. A new one films `scene` if OBS has it.
     */
    async start(setOurs, { title, ours, scene } = {}) {
      let aheadMs = 0
      await busy(async () => {
        if (state.output !== 'off') {
          if (ours) await change('ResumeRecord', 'paused')
          aheadMs = (await ask('GetRecordStatus'))?.outputDuration
          return
        }
        if (scene) await toScene(scene)
        await nameFile(title)
        if (state.output !== 'off' || !state.linked) return
        claim = setOurs
        setOurs(true)
        set({ problem: null })
        request('StartRecord')
        await until(() => state.output !== 'off')
        if (state.output !== 'off') return
        if (state.problem === NO_ANSWER && readFolder())
          set({ problem: `OBS did not start. Is there a folder ${readFolder()}? Look at OBS.` })
        if (state.linked) putBack()
      })
      return state.output === 'off' ? null : { aheadMs }
    },
    /** Pauses the recording, or says that OBS did not. */
    async pause() {
      await busy(() => change('PauseRecord', 'on'))
      if (state.output === 'on' && state.problem === NO_ANSWER) set({ problem: NO_PAUSE })
    },
    resume: () => busy(() => change('ResumeRecord', 'paused')),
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
