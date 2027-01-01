import { createHash } from 'node:crypto'

const sha = (text) => createHash('sha256').update(text).digest('base64')
const AUTH = { salt: 'salt', challenge: 'chal' }
const ANSWER = sha(sha('pw' + AUTH.salt) + AUTH.challenge)
const SETTINGS = {
  GetProfileParameter: (own) => ({ parameterValue: own.name }),
  SetProfileParameter: (own, { parameterValue }) => void (own.name = parameterValue),
  GetRecordDirectory: (own) => ({ recordDirectory: own.folder }),
  SetRecordDirectory: (own, { recordDirectory }) => void (own.folder = recordDirectory),
}

/**
 * A pretend OBS (obs-websocket v5, password "pw"). `sent` lists the Start, Stop, Pause and Resume
 * requests; `settings` is its own file name and folder.
 */
export function fakeObs() {
  const obs = {
    sockets: [],
    sent: [],
    state: 'STOPPED',
    closed: false, // OBS is not open
    hold: false, // takes a request but does not act on it
    refuse: null, // StartRecord fails with this comment
    cannot: [], // setting requests this OBS version does not know
    cannotPause: false, // its quality is "Same as stream": it says yes and goes on
    lengthMs: 0, // how much it has recorded, when asked
    scene: 'Class', // what it films
    scenes: ['Desktop', 'Class'], // the scenes it has
    switched: [], // the scenes it was asked to film
    silent: [], // requests it never answers
    settings: { name: '%CCYY own', folder: 'C:/Videos' },
    used: null, // its settings as it started its last recording
    mute: false, // says nothing on connecting until hello()
    hello: () => live().tell(0, { authentication: AUTH }),
    /** OBS changes state by itself (or late). */
    output(state, outputPath = 'C:/Videos/loops.mkv') {
      obs.state = state
      const eventData = { outputState: `OBS_WEBSOCKET_OUTPUT_${state}` }
      if (state === 'STOPPED') eventData.outputPath = outputPath
      live()?.tell(5, { eventType: 'RecordStateChanged', eventData })
    },
    toScene(sceneName) {
      obs.scene = sceneName
      live()?.tell(5, { eventType: 'CurrentProgramSceneChanged', eventData: { sceneName } })
    },
    drop: () => live().shut(1006),
  }
  const live = () => obs.sockets.findLast((s) => s.open)

  obs.WebSocket = class {
    constructor() {
      obs.sockets.push(this)
      this.open = !obs.closed
      queueMicrotask(() => {
        if (!this.open) this.onclose?.({ code: 1006 })
        else if (!obs.mute) obs.hello()
      })
    }
    tell(op, d) {
      if (this.open) this.onmessage?.({ data: JSON.stringify({ op, d }) })
    }
    shut(code) {
      this.open = false
      this.onclose?.({ code })
    }
    close() {
      this.open = false
    }
    send(raw) {
      const { op, d } = JSON.parse(raw)
      if (op === 1) return d.authentication === ANSWER ? this.tell(2, {}) : this.shut(4009)
      const { requestType, requestId } = d
      const reply = (requestStatus, responseData) =>
        this.tell(7, { requestType, requestId, requestStatus, responseData })
      if (requestType === 'GetRecordStatus')
        return reply(
          { result: true },
          {
            outputActive: obs.state !== 'STOPPED',
            outputPaused: obs.state === 'PAUSED',
            outputDuration: obs.lengthMs,
          }
        )
      if (requestType === 'GetCurrentProgramScene')
        return reply({ result: true }, { currentProgramSceneName: obs.scene })
      if (obs.silent.includes(requestType)) return
      if (requestType === 'GetSceneList')
        return reply(
          { result: true },
          {
            currentProgramSceneName: obs.scene,
            scenes: obs.scenes.map((sceneName, sceneIndex) => ({ sceneIndex, sceneName })),
          }
        )
      if (requestType === 'SetCurrentProgramScene') {
        const { sceneName } = d.requestData
        obs.switched.push(sceneName)
        if (obs.cannot.includes(requestType) || !obs.scenes.includes(sceneName))
          return reply({ result: false, code: 600 })
        reply({ result: true })
        return obs.toScene(sceneName)
      }
      if (SETTINGS[requestType]) {
        if (obs.cannot.includes(requestType)) return reply({ result: false, code: 204 })
        // Like the real one: the folder cannot change while it records.
        if (requestType === 'SetRecordDirectory' && obs.state !== 'STOPPED')
          return reply({ result: false, code: 500 })
        return reply({ result: true }, SETTINGS[requestType](obs.settings, d.requestData))
      }
      obs.sent.push(requestType)
      if (obs.hold) return
      if (requestType === 'StartRecord' && obs.refuse)
        return reply({ result: false, code: 700, comment: obs.refuse })
      if (requestType === 'StartRecord') {
        obs.used = { ...obs.settings }
        reply({ result: true })
        return obs.output('STARTED')
      }
      if (requestType === 'PauseRecord' && obs.cannotPause) return reply({ result: true })
      if (requestType === 'PauseRecord' || requestType === 'ResumeRecord') {
        reply({ result: true })
        return obs.output(requestType === 'PauseRecord' ? 'PAUSED' : 'RESUMED')
      }
      reply({ result: true }, { outputPath: 'C:/Videos/loops.mkv' })
      obs.output('STOPPED')
    }
  }
  return obs
}
