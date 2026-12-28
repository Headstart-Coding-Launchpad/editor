import { useEffect, useState, useSyncExternalStore } from 'react'
import { useParams } from 'react-router-dom'
import { downloadFile } from '../../shared/exportWork/pictures'
import { createObs } from './obs'
import { ObsFile, ObsNow, ObsSetup } from './ObsLink'
import {
  clockSince,
  copyList,
  currentTask,
  cutSpans,
  cuttingFile,
  endStale,
  lastRestart,
  markYourGo,
  restartTask,
  startRecording,
  stopRecording,
  taskStarts,
} from './recording'
import {
  dropObsClaims,
  isGoing,
  updateRecording,
  useRecordings,
  writeRecordings,
} from './recordingStore'

/** `#/recording/:lessonId`: the pop-out window with every recording control (staff only, App.jsx). */
export default function RecordingControls() {
  const { lessonId } = useParams()
  const list = useRecordings(lessonId)
  const [chosenId, setChosenId] = useState(null)
  const going = list.find(isGoing)
  const shown = going ?? list.find((r) => r.id === chosenId) ?? list[0]
  const obs = useObs(lessonId, !!going)
  const rec = shown && !going ? endStale(shown) : shown
  const remove = () =>
    writeRecordings(
      lessonId,
      list.filter((r) => r.id !== rec.id)
    )

  useEffect(() => {
    document.title = 'Recording controls'
  }, [])

  return (
    <main style={s.page}>
      {!rec && <p>No recording yet. Press Record lesson in the lesson preview.</p>}
      {going && !going.startedAt && <Waiting rec={going} {...obs} onCancel={remove} />}
      {going?.startedAt && <Going key={going.id} rec={going} {...obs} />}
      {rec && !going && <Finished key={rec.id} rec={rec} state={obs.state} onDelete={remove} />}
      {!going && list.length > 1 && (
        <label style={s.note}>
          Recordings of this lesson{' '}
          <select value={rec.id} onChange={(e) => setChosenId(Number(e.target.value))}>
            {list.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.startedAt).toLocaleString('en-GB')}
              </option>
            ))}
          </select>
        </label>
      )}
    </main>
  )
}

/** This window's link to OBS, tried again on its own whenever there is a recording to work. */
function useObs(lessonId, needed) {
  const [obs] = useState(createObs)
  const state = useSyncExternalStore(obs.subscribe, obs.get)
  useEffect(() => obs.close, [obs])
  useEffect(() => obs.onOff(() => dropObsClaims(lessonId)), [obs, lessonId])
  useEffect(() => {
    if (needed && obs.get().saved && !obs.get().linked) obs.relink()
  }, [needed, obs])
  return { obs, state }
}

const WINDOW_TIPS =
  'In OBS, record the lesson window only (Window Capture), or keep this window on another screen. If you close this window, click the lesson window (not inside a preview or game) and press Alt + Shift + R to bring it back.'

function Waiting({ rec, obs, state, onCancel }) {
  const [starting, setStarting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [unsure, setUnsure] = useState(false)
  const change = (fn) => updateRecording(rec.lessonId, rec.id, fn)
  const begin = () => change(startRecording)
  const beginWithoutObs = () =>
    change((r, now) => startRecording({ ...r, obs: false, obsStopped: false }, now))
  // With OBS linked, time zero is when OBS says it is recording; if it can't, ObsSetup says why.
  async function start() {
    if (!state.saved) return begin()
    setStarting(true)
    const recording = await obs.start((ours) =>
      change((r) => ({ ...r, obs: ours, obsStopped: false }))
    )
    setStarting(false)
    if (recording) begin()
  }
  async function cancel() {
    // OBS may be recording for us (a Start it answered late, or an earlier recording's).
    if (rec.obs) {
      setCancelling(true)
      const off = await obs.stop()
      setCancelling(false)
      if (!off && !unsure) return setUnsure(true) // a second press cancels all the same
    }
    onCancel()
    window.close()
  }
  return (
    <>
      <button
        type="button"
        className="btn-primary"
        style={s.start}
        disabled={starting || cancelling || (state.busy && !state.saved)} // or first Link OBS
        onClick={start}
      >
        {starting ? 'Starting OBS…' : 'Start recording'}
      </button>
      <p style={s.task}>Set up OBS, then press Start. Nothing is timed until you do.</p>
      <button
        type="button"
        className="btn-ghost-outline"
        disabled={starting || cancelling}
        onClick={cancel}
      >
        {unsure ? 'Cancel anyway' : 'Cancel'}
      </button>
      {unsure && (
        <p role="alert" style={s.alert}>
          Could not check that OBS has stopped. Look at OBS, then press Cancel anyway.
        </p>
      )}
      <ObsSetup obs={obs} state={state} ours={rec.obs} onStartWithout={beginWithoutObs} />
      <p style={s.note}>{WINDOW_TIPS}</p>
    </>
  )
}

function Going({ rec, obs, state }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    // Closing this window by accident asks first.
    const ask = (e) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => {
      clearInterval(id)
      window.removeEventListener('beforeunload', ask)
    }
  }, [])
  useEffect(
    () =>
      obs.follow((obsFile) => updateRecording(rec.lessonId, rec.id, (r) => ({ ...r, obsFile }))),
    [obs, rec.lessonId, rec.id]
  )
  const task = currentTask(rec)
  const goMs = rec.goes[task.taskId]
  const restart = lastRestart(rec)
  const again = restart?.taskId === task.taskId ? restart.at : null
  const change = (fn) => updateRecording(rec.lessonId, rec.id, fn)

  function stop() {
    const at = Date.now()
    if (!window.confirm('Stop recording?')) return
    change((r) => stopRecording(r, at))
    if (rec.obs) obs.stop()
  }

  return (
    <>
      <p style={s.time} role="timer" aria-label="Recording time">
        <span style={s.dot}>●</span> {clockSince(rec, now)}
      </p>
      <p style={s.task}>{`Task ${task.number} of ${rec.tasks.length} · ${task.title}`}</p>
      <button type="button" className="btn-primary" style={s.go} onClick={() => change(markYourGo)}>
        Mark &quot;your go&quot;
      </button>
      <p style={s.note} role="status">
        {goMs
          ? `Marked at ${clockSince(rec, goMs)}. Press again to move it.`
          : 'Not marked on this task (optional).'}
      </p>
      <button type="button" className="btn-ghost-outline" onClick={() => change(restartTask)}>
        Restart task
      </button>
      <p style={s.note}>
        {again
          ? `Started again at ${clockSince(rec, again)}. The take before that will be cut out.`
          : 'Went wrong? This puts the task back to its start and marks the bad take to cut.'}
      </p>
      <button type="button" className="btn-danger" style={s.stop} onClick={stop}>
        Stop
      </button>
      <ObsNow obs={obs} state={state} ours={rec.obs} stopped={rec.obsStopped} />
      <p style={s.note}>{WINDOW_TIPS} The times keep going.</p>
    </>
  )
}

function Finished({ rec, state, onDelete }) {
  const [copied, setCopied] = useState(null)
  const copy = () =>
    navigator.clipboard.writeText(copyList(rec)).then(
      () => setCopied('Copied'),
      () => setCopied('Could not copy')
    )
  const cuts = cutSpans(rec)
  const download = () => {
    const stamp = new Date(rec.startedAt).toLocaleString('sv-SE').replace(/:/g, '-')
    downloadFile(`${rec.lessonId} ${stamp} tasks.json`, cuttingFile(rec), 'application/json')
  }
  return (
    <>
      <h1 style={s.title}>Recording finished · {clockSince(rec, rec.stoppedAt)}</h1>
      <ObsFile state={state} ours={rec.obs} file={rec.obsFile} />
      <table style={s.table}>
        <thead>
          <tr>
            <th style={s.cell}>Task</th>
            <th style={s.cell}>Starts</th>
            <th style={s.cell}>&quot;Your go&quot;</th>
          </tr>
        </thead>
        <tbody>
          {taskStarts(rec).map((t) => (
            <tr key={t.taskId}>
              <td style={s.cell}>{`${t.number} · ${t.title}`}</td>
              <td style={s.cell}>
                <b>{clockSince(rec, t.startMs)}</b>
              </td>
              <td style={s.cell}>{t.goMs ? clockSince(rec, t.goMs) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {cuts.length > 0 && (
        <div style={s.cuts}>
          <b>Cut out (you restarted the task)</b>
          {cuts.map((c) => (
            <div key={c.startMs}>
              {`${c.number} · ${c.title}, ${clockSince(rec, c.startMs)} to ${clockSince(rec, c.endMs)}`}
            </div>
          ))}
        </div>
      )}
      <div style={s.row}>
        <button type="button" className="btn-primary" onClick={download}>
          ⬇ Download for cutting
        </button>
        <button type="button" className="btn-ghost-outline" onClick={copy}>
          {copied ?? 'Copy list'}
        </button>
        <button
          type="button"
          className="btn-ghost-outline"
          onClick={() => window.confirm('Delete these times for good?') && onDelete()}
        >
          Delete
        </button>
      </div>
      <p style={s.note}>
        Times count from when you pressed Start. The download also has the clock time, to line up
        with your OBS file. Kept on this computer until you delete it.
      </p>
    </>
  )
}

const s = {
  page: { height: '100%', overflow: 'auto', padding: 20, background: '#fff' },
  time: { margin: 0, fontSize: 44, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  dot: { color: '#dc2626', fontSize: 28 },
  start: { width: '100%', marginBottom: 14, padding: '36px 18px', fontSize: 28 },
  task: { margin: '4px 0 16px', fontSize: 18, fontWeight: 600 },
  go: { width: '100%', padding: 18, fontSize: 20 },
  stop: { display: 'block', margin: '28px 0 0 auto' }, // well away from Restart task, which asks nothing
  alert: { margin: '8px 0', fontSize: 14, fontWeight: 700, color: 'var(--colour-error-text)' },
  cuts: { marginTop: 14, fontSize: 14, lineHeight: 1.6 },
  note: { margin: '10px 0 16px', fontSize: 14, color: 'var(--colour-text-muted, #64748b)' },
  title: { margin: '0 0 12px', fontSize: 22 },
  table: { width: '100%', borderCollapse: 'collapse' },
  cell: { padding: '8px 6px', textAlign: 'left', borderBottom: '1px solid #e5e7eb' },
  row: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 },
}
