import { useState } from 'react'

const GOES_ON = 'The lesson times keep going.'
const LEFT_ALONE =
  'This recording did not start it (it was already going, or started later), so Stop leaves it: stop it in OBS.'

/** Under Start recording: link OBS with its password (kept in this browser), then what it says. */
export function ObsSetup({ obs, state, ours, onStartWithout }) {
  const [password, setPassword] = useState('')
  const { saved, linked, busy, output, problem } = state
  function link(e) {
    e.preventDefault()
    obs.link(password)
  }
  if (!saved)
    return (
      <form style={s.box} onSubmit={link}>
        <label>
          OBS password (optional, so Start and Stop work OBS too){' '}
          <input
            type="password"
            autoComplete="off"
            style={s.password}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>{' '}
        <button type="submit" className="btn-ghost-outline" disabled={busy}>
          {busy ? 'Linking…' : 'Link OBS'}
        </button>
        {problem && <Line role="alert">{problem}</Line>}
      </form>
    )
  return (
    <div style={s.box}>
      {problem && <Line role="alert">{problem}</Line>}
      {!problem && !linked && <Line>Looking for OBS…</Line>}
      {!problem && linked && (
        <Line>
          {output === 'off'
            ? 'OBS linked. Start and Stop work it too.'
            : `OBS is already recording. ${ours ? 'Start keeps it going, and Stop stops it.' : 'Start leaves it as it is.'}`}
        </Line>
      )}
      {problem && !busy && (
        <>
          <button type="button" className="btn-primary" onClick={onStartWithout}>
            Start without OBS
          </button>{' '}
          <TryAgain obs={obs} />{' '}
        </>
      )}
      <button type="button" className="btn-ghost-outline" disabled={busy} onClick={obs.forget}>
        Forget OBS
      </button>
    </div>
  )
}

/** While recording: what OBS is doing. Nothing if it was never linked. */
export function ObsNow({ obs, state, ours, stopped }) {
  const { saved, linked, busy, output, problem } = state
  if (!saved && !problem) return null
  if (problem)
    return (
      <div style={s.box}>
        <Line role="alert">{`${problem} ${GOES_ON}`}</Line>
        {saved && !busy && <TryAgain obs={obs} />}
      </div>
    )
  if (!linked) return <Line>Looking for OBS…</Line>
  if (output === 'on')
    return (
      <Line>
        <b>
          OBS recording <span style={s.dot}>●</span>
        </b>{' '}
        {!ours && LEFT_ALONE}
      </Line>
    )
  if (output === 'paused') return <Line role="alert">{`OBS is paused. ${GOES_ON}`}</Line>
  if (ours || stopped) return <Line role="alert">{`OBS has stopped recording. ${GOES_ON}`}</Line>
  return <Line>OBS is not recording.</Line>
}

/** After Stop: where OBS saved the recording, or that it is still going. */
export function ObsFile({ state, ours, file }) {
  const { linked, busy, output, problem } = state
  const going = linked && output !== 'off'
  return (
    <>
      {file && <Line>OBS saved: {file}</Line>}
      {busy && <Line>Stopping OBS…</Line>}
      {ours && !busy && problem && <Line role="alert">{problem} Make sure OBS has stopped.</Line>}
      {!busy && !problem && going && (
        <Line role="alert">OBS is still recording. Stop it in OBS.</Line>
      )}
    </>
  )
}

const Line = ({ role = 'status', children }) => (
  <p role={role} style={role === 'alert' ? s.alert : s.line}>
    {children}
  </p>
)

const TryAgain = ({ obs }) => (
  <button type="button" className="btn-ghost-outline" onClick={obs.relink}>
    Try again
  </button>
)

const s = {
  box: { margin: '16px 0', fontSize: 14 },
  password: { padding: '9px 10px', margin: '6px 0' },
  line: { margin: '8px 0', fontSize: 14, overflowWrap: 'anywhere' },
  alert: { margin: '8px 0', fontSize: 14, fontWeight: 700, color: 'var(--colour-error-text)' },
  dot: { color: '#dc2626' },
}
