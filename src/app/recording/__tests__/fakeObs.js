import { createHash } from 'node:crypto'

const sha = (text) => createHash('sha256').update(text).digest('base64')
const AUTH = { salt: 'salt', challenge: 'chal' }
const ANSWER = sha(sha('pw' + AUTH.salt) + AUTH.challenge)

/** A pretend OBS (obs-websocket v5, password "pw"). `sent` lists Start/StopRecord requests. */
export function fakeObs() {
  const obs = {
    sockets: [],
    sent: [],
    state: 'STOPPED',
    closed: false, // OBS is not open
    hold: false, // takes a request but does not act on it
    refuse: null, // StartRecord fails with this comment
    mute: false, // says nothing on connecting until hello()
    hello: () => live().tell(0, { authentication: AUTH }),
    /** OBS changes state by itself (or late). */
    output(state, outputPath = 'C:/Videos/loops.mkv') {
      obs.state = state
      const eventData = { outputState: `OBS_WEBSOCKET_OUTPUT_${state}` }
      if (state === 'STOPPED') eventData.outputPath = outputPath
      live()?.tell(5, { eventType: 'RecordStateChanged', eventData })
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
          { outputActive: obs.state !== 'STOPPED', outputPaused: obs.state === 'PAUSED' }
        )
      obs.sent.push(requestType)
      if (obs.hold) return
      if (requestType === 'StartRecord' && obs.refuse)
        return reply({ result: false, code: 700, comment: obs.refuse })
      if (requestType === 'StartRecord') {
        reply({ result: true })
        return obs.output('STARTED')
      }
      reply({ result: true }, { outputPath: 'C:/Videos/loops.mkv' })
      obs.output('STOPPED')
    }
  }
  return obs
}
