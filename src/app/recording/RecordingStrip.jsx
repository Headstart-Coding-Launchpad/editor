import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { downloadFile } from '../../shared/exportWork/pictures'
import DeckLink from '../deck/DeckLink'
import { useLatestRef } from '../hooks/useLatestRef'
import { onShortcuts } from './keys'
import { createObs } from './obs'
import { ObsFile, ObsNow, ObsSetup } from './ObsLink'
import StripScript, { Hint } from './StripScript'
import {
  canPause as obsCanPause,
  clockSince,
  copyList,
  currentTask,
  cutSpans,
  cuttingFile,
  endStale,
  followObs,
  inFileTime,
  isPaused,
  lastRestart,
  markYourGo,
  restartTask,
  scriptLine,
  startRecording,
  stepLine,
  stopRecording,
  taskStarts,
} from './recording'
import {
  holdRecording,
  isGoing,
  obsSaid,
  readPauseBetween,
  savePauseBetween,
  updateRecording,
  useRecordings,
  writeRecordings,
} from './recordingStore'

/**
 * Every recording control, above the lesson and cropped off in OBS: getting ready, recording with
 * the script, then the times. Its height never changes, so the crop stays right.
 * No `recordingId`: the times of earlier recordings, with nothing below, so it fills the window.
 */
export default function RecordingStrip({ lessonId, recordingId, onClose }) {
  const list = useRecordings(lessonId)
  const [chosenId, setChosenId] = useState(recordingId)
  const width = useWindowWidth()
  const rec = list.find((r) => r.id === chosenId) ?? list.find((r) => r.startedAt)
  const going = !!rec && isGoing(rec)
  const obs = useObs(lessonId, !!recordingId && going)
  const openId = recordingId && going ? rec.id : null
  useEffect(() => (openId ? holdRecording(openId) : undefined), [openId])
  const change = (fn) => updateRecording(lessonId, rec.id, fn)
  const remove = () => {
    writeRecordings(
      lessonId,
      list.filter((r) => r.id !== rec.id)
    )
    if (rec.id === recordingId || list.length === 1) onClose()
    else setChosenId(recordingId)
  }
  if (!rec) return null // just cancelled or deleted
  const common = { rec, change, width, ...obs }

  return (
    <section
      aria-label="Recording controls"
      style={{ ...s.strip, height: recordingId ? STRIP_HEIGHT : '100%' }}
      // Not once it has finished: the times and the file's path are there to select and scroll.
      onMouseDown={recordingId && going ? keepTyping : undefined}
    >
      {recordingId && going && <DeckLink page="recording" rec={rec} state={obs.state} />}
      {recordingId && going && !rec.startedAt && <Waiting {...common} onCancel={remove} />}
      {recordingId && going && rec.startedAt && <Going {...common} />}
      {!(recordingId && going) && (
        <Finished
          key={rec.id}
          rec={inFileTime(endStale(rec))}
          file={cuttingFile(endStale(rec))}
          state={obs.state}
          list={list}
          onChoose={setChosenId}
          onDelete={remove}
          onClose={onClose}
        />
      )}
    </section>
  )
}

const STRIP_HEIGHT = 230
const STOP_ASK_MS = 10000

// A press on the strip leaves the typing where it was, in the lesson's editor.
function keepTyping(e) {
  if (!e.target.closest('input:not([type="checkbox"]), select')) e.preventDefault()
}

const onResize = (listener) => {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}
const useWindowWidth = () => useSyncExternalStore(onResize, () => window.innerWidth)

/** The strip's link to OBS, tried again on its own whenever there is a recording to work. */
function useObs(lessonId, needed) {
  const [obs] = useState(createObs)
  const state = useSyncExternalStore(obs.subscribe, obs.get)
  useEffect(() => obs.close, [obs])
  useEffect(
    () => obs.onOutput((output, lengthMs) => obsSaid(lessonId, output, lengthMs)),
    [obs, lessonId]
  )
  useEffect(() => {
    if (needed && obs.get().saved && !obs.get().linked) obs.relink()
  }, [needed, obs])
  return { obs, state }
}

/** `actions[name]()` for each shortcut; one that is not there now does nothing. */
function useShortcuts(actions) {
  const latest = useLatestRef(actions)
  useEffect(() => onShortcuts((name) => latest.current[name]?.()), [latest])
}

function Header({ rec, state, line, dark }) {
  const task = currentTask(rec)
  return (
    <header style={{ ...s.head, ...(dark && s.dark) }}>
      <span>
        {state} {`Task ${task.number} of ${rec.tasks.length} · ${task.title}`}
      </span>
      <span>{line && `Line ${line.number} of ${line.of}`}</span>
    </header>
  )
}

function Waiting({ rec, change, width, obs, state, onCancel }) {
  const [starting, setStarting] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [unsure, setUnsure] = useState(false)
  const line = scriptLine(rec)
  const off = starting || cancelling || (state.busy && !state.saved) // or first Link OBS
  // OBS may be paused as we begin (left so by hand), so its file is not growing yet.
  const begin = (aheadMs) =>
    change((r, now) =>
      followObs({ ...startRecording(r, now), obsAhead: aheadMs }, obs.get().output, now)
    )
  const beginWithoutObs = () =>
    change((r, now) => startRecording({ ...r, obs: false, obsStopped: false }, now))
  // With OBS linked, time zero is when OBS says it is recording; if it can't, ObsSetup says why.
  async function start() {
    if (off) return
    if (!state.saved) return beginWithoutObs()
    setStarting(true)
    const recording = await obs.start(
      (ours) => change((r) => ({ ...r, obs: ours, obsStopped: false })),
      { title: rec.lessonTitle, ours: rec.obs, scene: 'Recording' }
    )
    setStarting(false)
    if (recording) begin(recording.aheadMs)
  }
  async function cancel() {
    // OBS may be recording for us (a Start it answered late, or an earlier recording's).
    if (rec.obs) {
      setCancelling(true)
      const stopped = await obs.stop()
      setCancelling(false)
      if (!stopped && !unsure) return setUnsure(true) // a second press cancels all the same
    }
    onCancel()
  }
  const step = (by) => change((r) => stepLine(r, by))
  useShortcuts({ next: () => step(1), back: () => step(-1), record: start })
  return (
    <>
      <Header rec={rec} line={line} state="Not recording yet ·" />
      <StripScript
        line={line}
        lastTask={currentTask(rec).number === rec.tasks.length}
        width={width}
        onStep={step}
        big={{
          label: starting ? 'Starting OBS…' : 'Start recording',
          hint: 'Alt+Shift+R',
          act: start,
          off,
          red: true,
        }}
      />
      <footer style={s.bar}>
        {unsure ? (
          <p role="alert" style={{ ...s.message, ...s.alert }}>
            Could not check that OBS has stopped. Look at OBS, then press Cancel anyway.
          </p>
        ) : (
          <ObsSetup obs={obs} state={state} ours={rec.obs} onStartWithout={beginWithoutObs} />
        )}
        <Button style={s.farRight} disabled={starting || cancelling} onClick={cancel}>
          {unsure ? 'Cancel anyway' : 'Cancel'}
        </Button>
      </footer>
    </>
  )
}

function Going({ rec, change, width, obs, state }) {
  const now = useNow()
  // Stop pressed once: when. Restart task or another task since then is carrying on, as Keep going
  // is (both add a visit), so nothing is left to be stored after the stop time.
  const [asked, setAsked] = useState(null)
  const stopAt = asked?.visits === rec.visits.length ? asked.at : null
  useEffect(() => {
    if (!stopAt) return undefined
    const id = setTimeout(() => setAsked(null), STOP_ASK_MS) // not answered: he carried on
    return () => clearTimeout(id)
  }, [stopAt])
  const [pauseBetween, setPauseBetween] = useState(readPauseBetween)
  useEffect(
    () =>
      obs.follow((obsFile) => updateRecording(rec.lessonId, rec.id, (r) => ({ ...r, obsFile }))),
    [obs, rec.lessonId, rec.id]
  )
  const task = currentTask(rec)
  const line = scriptLine(rec)
  const canPause = obsCanPause(rec, state)
  const paused = canPause && state.output === 'paused'

  // Moving to another task pauses by itself, to read the script and set up.
  const lastTaskId = useRef(task.taskId)
  useEffect(() => {
    if (lastTaskId.current === task.taskId) return
    lastTaskId.current = task.taskId
    if (canPause && pauseBetween) obs.pause()
  }, [task.taskId, canPause, pauseBetween, obs])

  const step = (by) => change((r) => stepLine(r, by))
  const go = () => change(markYourGo)
  const restart = () => change(restartTask)
  const pauseOrRecord = () => (paused ? obs.resume() : obs.pause())
  useShortcuts({
    next: () => step(1),
    back: () => step(-1),
    record: canPause ? pauseOrRecord : undefined,
    go: isPaused(rec) ? undefined : go,
    restart,
    stop, // a Stream Deck's, held down: it does not ask again
  })
  function stop() {
    change((r, now) => stopRecording(r, stopAt ?? now))
    if (rec.obs) obs.stop()
  }

  return (
    <>
      <Header rec={rec} line={line} state={isPaused(rec) ? 'PAUSED ·' : ''} dark={isPaused(rec)} />
      <StripScript
        line={line}
        lastTask={task.number === rec.tasks.length}
        width={width}
        onStep={step}
        big={paused && { label: '● Record', hint: 'Alt+Shift+R', act: obs.resume, red: true }}
      />
      <footer style={s.bar}>
        <p style={{ ...s.time, ...(isPaused(rec) && s.timePaused) }}>
          <span aria-hidden="true" style={isPaused(rec) ? undefined : s.dot}>
            {isPaused(rec) ? '❚❚' : '●'}
          </span>{' '}
          <span role="timer" aria-label="Recording time">
            {clockSince(rec, now)}
          </span>
        </p>
        {state.saved && (
          <Button keys="Alt+Shift+R" hidden={!canPause || paused} onClick={obs.pause}>
            ❚❚ Pause
          </Button>
        )}
        <Button keys="Alt+Shift+G" hidden={isPaused(rec)} onClick={go}>
          Your go
        </Button>
        <Button keys="Alt+Shift+T" onClick={restart}>
          ↺ Restart task
        </Button>
        {state.saved && (
          <label style={s.tick}>
            <input
              type="checkbox"
              checked={pauseBetween}
              onChange={(e) => {
                setPauseBetween(e.target.checked)
                savePauseBetween(e.target.checked)
              }}
            />{' '}
            Pause between tasks
          </label>
        )}
        <div style={s.message}>
          <ObsNow obs={obs} state={state} rec={rec} />
          <p role="status" aria-label="This task" style={s.line}>
            {taskNews(rec, task)}
          </p>
        </div>
        {/* Stop asks first, here and not in a dialog, which would be on film. The answer that keeps
            going sits where Stop was, so a double press never stops. */}
        {stopAt ? (
          <>
            <Button className="" style={{ ...s.farRight, ...s.stop, ...s.stopNow }} onClick={stop}>
              Stop now
            </Button>
            <Button onClick={() => setAsked(null)}>Keep going</Button>
          </>
        ) : (
          <Button
            className=""
            style={{ ...s.farRight, ...s.stop }}
            onClick={() => setAsked({ at: Date.now(), visits: rec.visits.length })}
          >
            ■ Stop
          </Button>
        )}
      </footer>
    </>
  )
}

/** What was last done on this task: "your go" marked, or started again. */
function taskNews(rec, task) {
  const goMs = rec.goes[task.taskId]
  const restart = lastRestart(rec)
  if (goMs) return `“Your go” at ${clockSince(rec, goMs)}. Press again to move it.`
  if (restart?.taskId !== task.taskId) return ''
  return `Started again at ${clockSince(rec, restart.at)}. The take before is cut out.`
}

function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    // Closing or reloading the window by accident asks first.
    const ask = (e) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => {
      clearInterval(id)
      window.removeEventListener('beforeunload', ask)
    }
  }, [])
  return now
}

function Finished({ rec, file, state, list, onChoose, onDelete, onClose }) {
  const [copied, setCopied] = useState(null)
  const copy = () =>
    navigator.clipboard.writeText(copyList(rec)).then(
      () => setCopied('Copied'),
      () => setCopied('Could not copy')
    )
  const cuts = cutSpans(rec)
  const download = () => {
    const stamp = new Date(rec.startedAt).toLocaleString('sv-SE').replace(/:/g, '-')
    downloadFile(`${rec.lessonId} ${stamp} tasks.json`, file, 'application/json')
  }
  return (
    <>
      <header style={s.head}>
        <span>Recording finished · {clockSince(rec, rec.stoppedAt)}</span>
        {list.length > 1 && (
          <label>
            Recordings of this lesson{' '}
            <select value={rec.id} onChange={(e) => onChoose(Number(e.target.value))}>
              {list
                .filter((r) => r.startedAt)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {new Date(r.startedAt).toLocaleString('en-GB')}
                  </option>
                ))}
            </select>
          </label>
        )}
      </header>
      <div style={s.times}>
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
        <div style={s.notes}>
          <ObsFile state={state} rec={rec} />
          {cuts.length > 0 && (
            <>
              <b>Cut out (you restarted the task)</b>
              {cuts.map((c) => (
                <div key={c.startMs}>
                  {`${c.number} · ${c.title}, ${clockSince(rec, c.startMs)} to ${clockSince(rec, c.endMs)}`}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <footer style={s.bar}>
        <button type="button" className="btn-primary" onClick={download}>
          ⬇ Download for cutting
        </button>
        <Button onClick={copy}>{copied ?? 'Copy list'}</Button>
        <Button onClick={() => window.confirm('Delete these times for good?') && onDelete()}>
          Delete
        </Button>
        <p style={{ ...s.message, ...s.line }}>
          Times are places in the recording. Kept on this computer until you delete them.
        </p>
        <Button style={s.farRight} onClick={onClose}>
          Back to the preview
        </Button>
      </footer>
    </>
  )
}

/** A bottom row button; `hidden` keeps its place, so the others never move. */
function Button({ keys, hidden, style, children, ...rest }) {
  const look = { ...s.button, ...style, ...(hidden && { visibility: 'hidden' }) }
  return (
    <button type="button" className="btn-ghost-outline" style={look} {...rest}>
      {children}
      {keys && <Hint keys={keys} style={s.hint} />}
    </button>
  )
}

const s = {
  strip: {
    flex: 'none',
    display: 'grid',
    gridTemplateRows: '34px minmax(0, 1fr) 52px',
    overflow: 'hidden',
    background: '#fff',
    color: '#222',
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
    padding: '0 16px',
    background: '#6b21a8',
    color: '#fff',
    fontSize: 15,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  },
  dark: { background: '#92400e' },
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '0 14px',
    borderTop: '1px solid #e5e5ea',
    minWidth: 0,
  },
  button: { flex: 'none', padding: '4px 14px', fontSize: 14, lineHeight: 1.2 },
  hint: { fontSize: 11 },
  farRight: { marginLeft: 'auto' },
  stop: { border: '1px solid #dc2626', background: '#fff', color: '#dc2626', fontWeight: 600 },
  stopNow: { background: '#dc2626', color: '#fff' },
  time: {
    flex: 'none',
    minWidth: 96,
    margin: 0,
    fontSize: 24,
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums',
  },
  timePaused: { color: '#6b7280' },
  dot: { color: '#dc2626', fontSize: 18 },
  tick: { flex: 'none', fontSize: 14, whiteSpace: 'nowrap' },
  message: { flex: 1, minWidth: 0, maxHeight: 50, margin: 0, overflow: 'auto', fontSize: 13 },
  line: { margin: 0, fontSize: 13, lineHeight: 1.25 },
  alert: { fontWeight: 700, color: 'var(--colour-error-text)' },
  times: { display: 'flex', gap: 24, minHeight: 0, padding: '6px 16px', overflow: 'auto' },
  table: { flex: 1, height: 'fit-content', borderCollapse: 'collapse', fontSize: 14 },
  cell: { padding: '3px 6px', textAlign: 'left', borderBottom: '1px solid #e5e7eb' },
  notes: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.5 },
}
