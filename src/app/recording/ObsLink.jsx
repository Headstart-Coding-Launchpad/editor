import { useState } from 'react'
import { readFolder, saveFolder } from './obs'
import { isPaused } from './recording'

const GOES_ON = 'The lesson times keep going.'

/** Under Start recording: link OBS with its password, where to save, then what OBS says. */
export function ObsSetup({ obs, state, ours, onStartWithout }) {
  const [password, setPassword] = useState('')
  const [folder, setFolder] = useState(readFolder)
  const { saved, linked, busy, output, problem } = state
  function link(e) {
    e.preventDefault()
    obs.link(password)
  }
  const whereToSave = (
    <label style={s.label}>
      Save to folder{' '}
      <input
        type="text"
        placeholder="OBS's own"
        spellCheck={false}
        style={{ ...s.input, width: saved ? 320 : 190 }}
        value={folder}
        onChange={(e) => {
          setFolder(e.target.value)
          saveFolder(e.target.value)
        }}
      />
    </label>
  )
  if (!saved)
    return (
      <form style={s.row} onSubmit={link}>
        <label style={s.label}>
          OBS password (optional){' '}
          <input
            type="password"
            autoComplete="off"
            style={{ ...s.input, width: 130 }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {whereToSave}
        <button type="submit" className="btn-ghost-outline" style={s.button} disabled={busy}>
          {busy ? 'Linking…' : 'Link OBS'}
        </button>
        <Line role={problem ? 'alert' : 'status'}>
          {problem ?? 'Linked, Start and Stop work OBS too, and it can pause.'}
        </Line>
      </form>
    )
  return (
    <div style={s.row}>
      {whereToSave}
      {problem && !busy && (
        <>
          <button type="button" className="btn-primary" style={s.button} onClick={onStartWithout}>
            Start without OBS
          </button>
          <TryAgain obs={obs} />
        </>
      )}
      <button
        type="button"
        className="btn-ghost-outline"
        style={s.button}
        disabled={busy}
        onClick={obs.forget}
      >
        Forget OBS
      </button>
      <Line role={problem ? 'alert' : 'status'}>
        {problem ??
          (!linked
            ? 'Looking for OBS…'
            : output === 'off'
              ? 'OBS linked. Start and Stop work it too.'
              : `OBS is already recording. ${ours ? 'Start keeps it going, and Stop stops it.' : 'Start leaves it as it is.'}`)}
      </Line>
    </div>
  )
}

/** While recording: what OBS is doing. Nothing if it was never linked. */
export function ObsNow({ obs, state, rec }) {
  const { saved, linked, busy, problem, note } = state
  if (!saved && !problem) return null
  if (problem)
    return (
      <Line role="alert">
        {problem} {isPaused(rec) ? 'The clock is still paused.' : GOES_ON}{' '}
        {saved && !busy && <TryAgain obs={obs} />}
      </Line>
    )
  if (!linked) return <Line>Looking for OBS…</Line>
  const { role, words } = obsNews(state.output, rec)
  return (
    <>
      <Line role={role}>{words}</Line>
      {rec.unsure && <Line role="alert">{UNSURE}</Line>}
      {note && <Line>{note}</Line>}
    </>
  )
}

const UNSURE =
  'OBS paused or restarted while it was not linked, so the times may not match its file.'

function obsNews(output, { obs: ours, obsStopped }) {
  const leftAlone =
    !ours && 'It was already going, or started by hand, so pause and stop it in OBS.'
  if (output === 'on') return { words: ['OBS recording. ', leftAlone] }
  if (output === 'paused')
    return ours
      ? { words: 'OBS is paused.' }
      : { role: 'alert', words: ['OBS is paused. ', leftAlone] }
  if (ours || obsStopped) return { role: 'alert', words: `OBS has stopped recording. ${GOES_ON}` }
  return { words: 'OBS is not recording.' }
}

/** After Stop: where OBS saved the recording, or that it is still going. */
export function ObsFile({ state, rec }) {
  const { linked, busy, output, problem, note } = state
  const going = linked && output !== 'off'
  return (
    <>
      {rec.obsFile && <Line>OBS saved: {rec.obsFile}</Line>}
      {busy && <Line>Stopping OBS…</Line>}
      {rec.obs && !busy && problem && (
        <Line role="alert">{problem} Make sure OBS has stopped.</Line>
      )}
      {!busy && !problem && going && (
        <Line role="alert">OBS is still recording. Stop it in OBS.</Line>
      )}
      {rec.unsure && <Line role="alert">{UNSURE}</Line>}
      {note && <Line>{note}</Line>}
    </>
  )
}

const Line = ({ role = 'status', children }) => (
  <p role={role} style={role === 'alert' ? s.alert : s.line}>
    {children}
  </p>
)

const TryAgain = ({ obs }) => (
  <button type="button" className="btn-ghost-outline" style={s.button} onClick={obs.relink}>
    Try again
  </button>
)

const line = { minWidth: 0, margin: 0, fontSize: 13, lineHeight: 1.25, overflowWrap: 'anywhere' }
const s = {
  row: { flex: 1, display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, maxHeight: 50 },
  label: { flex: 'none', fontSize: 14 },
  input: { padding: '6px 8px', fontSize: 14 },
  button: { flex: 'none', padding: '4px 12px', fontSize: 14 },
  line,
  alert: { ...line, fontWeight: 700, color: 'var(--colour-error-text)' },
}
