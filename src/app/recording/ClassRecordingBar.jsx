import { useEffect, useState } from 'react'
import { formatClock } from '../timingRun/timingRun'
import { RECORDS, doing, trouble, whyNot } from './classRecording'
import { clockSince } from './recording'

// What the tutor sees of a live class being recorded (sketch 2, Ryan OK 31 Dec 2026): the status
// and its buttons in the top row, and one line under it when there is something to say or press.

const FORGOT_MS = 2 * 60 * 1000 // paused by hand this long: the banner, and the deck's key flashes

const WAITING = {
  theirGo: 'Their go · not recording',
  childWork: 'Child’s work up · not recording',
  wrongScene: 'Wrong OBS scene · not recording',
}

function useNow(running) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!running) return undefined
    setNow(Date.now()) // or the first second is told by the time the page opened
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [running])
  return now
}

const pausedFor = (rec, now) => Math.max(0, now - rec.marks.at(-1).at)
/** He paused it himself and may have forgotten. */
const forgot = (rec, now) => doing(rec) === 'paused' && pausedFor(rec, now) >= FORGOT_MS

function statusOf(recorder, now) {
  const { rec, state, starting, classState } = recorder
  if (!rec) {
    if (starting) return ['wait', 'Starting OBS…']
    if (classState === 'ended') return ['bad', 'Check OBS: it may still be recording']
    const why = whyNot(recorder)
    if (classState === 'waiting')
      return why ? ['wait', why[0]] : ['ready', 'OBS ready: will record']
    const not = why?.[1] ?? (recorder.childWork && 'child’s work is up')
    return ['wait', not ? `Not recording · ${not}` : 'Not recording']
  }
  const wrong = trouble(recorder)
  if (wrong === 'lost') return ['wait', 'OBS link lost']
  if (wrong === 'stillOn') return ['rec', 'STILL RECORDING']
  if (wrong === 'stillOff') return ['wait', 'Not recording · OBS did not start']
  const is = doing(rec)
  if (RECORDS[is])
    return state.output === 'on'
      ? [
          is === 'demo' ? 'demo' : 'rec',
          `REC ${clockSince(rec, now).padStart(5, '0')} · ${RECORDS[is]}`,
        ]
      : ['wait', 'Starting…']
  if (state.output === 'on') return ['rec', 'Pausing…']
  return ['wait', WAITING[is] ?? `PAUSED ${formatClock(pausedFor(rec, now) / 1000)}`]
}

const SIGNS = { ready: '●', rec: '●', demo: '●', wait: '❚❚', bad: '●' }

/** In the top row, before Class health. No `onGoLive`: he cannot go live now. */
export function ClassRecordingControls({ recorder, onGoLive }) {
  const { rec, state, stopped, starting, classState } = recorder
  const now = useNow(!!rec)
  if (
    classState === 'ended' &&
    !(stopped && !state.busy && (state.output !== 'off' || state.problem))
  )
    return null
  const [tone, words] = statusOf(recorder, now)
  const is = rec && !trouble(recorder) ? doing(rec) : null
  const running = ['active', 'sandbox'].includes(classState)
  const idle = !rec && !starting && !state.busy
  return (
    <>
      <span
        className={`class-rec class-rec--${tone}`} // --demo also hides the Live chip (index.css)
        role="status"
        aria-label="Class recording"
        title={words}
      >
        <span aria-hidden="true">{SIGNS[tone]}</span> {words}
      </span>
      {idle && !state.linked && classState !== 'ended' && (
        <Action onClick={recorder.lookAgain}>Try again</Action>
      )}
      {idle && running && !recorder.childWork && !whyNot(recorder) && (
        <Action onClick={recorder.record}>● Record</Action>
      )}
      {RECORDS[is] && <Action onClick={recorder.pause}>❚❚ Pause</Action>}
      {RECORDS[is] && !(is === 'demo' && rec.live) && (
        <Action main onClick={recorder.yourGo}>
          Your go ▶
        </Action>
      )}
      {is === 'theirGo' && (
        <>
          <Action onClick={recorder.record}>● Record demo</Action>
          {onGoLive && (
            <Action live onClick={() => recorder.goLive(onGoLive)}>
              📡 Go Live
            </Action>
          )}
        </>
      )}
      {is === 'paused' && !forgot(rec, now) && (
        <Action onClick={recorder.record}>● Record again</Action>
      )}
      {is === 'paused' && <Action onClick={recorder.stop}>■ Stop</Action>}
    </>
  )
}

function Action({ main, live, ...props }) {
  const look = main ? 'class-rec__main' : live ? 'class-rec__live' : 'btn-ghost'
  return <button type="button" {...props} className={`${look} teacher-session-controls__action`} />
}

const TROUBLE = {
  lost: 'LaunchPad can’t tell if OBS is recording. Look at OBS.',
  stillOff: 'OBS did not start again, so this is not being recorded.',
}

/** In the timers' row: when recording comes back by itself, or what needs him. */
export function ClassRecordingLine({ recorder }) {
  const { rec, state } = recorder
  const now = useNow(!!rec)
  if (!rec) return null
  const is = doing(rec)
  const wrong = trouble(recorder)
  if (wrong)
    return (
      <div role="alert" className="class-rec-line class-rec-line--alert">
        <span>{TROUBLE[wrong] ?? state.problem}</span>
        <button type="button" className="class-rec-line__again" onClick={recorder.lookAgain}>
          Try again
        </button>
      </div>
    )
  if (forgot(rec, now)) {
    const seconds = Math.floor(pausedFor(rec, now) / 1000)
    return (
      <div role="alert" className="class-rec-line class-rec-line--alert">
        <span>
          Still not recording ({Math.floor(seconds / 60)} min{' '}
          {String(seconds % 60).padStart(2, '0')}).
        </span>
        <button type="button" className="class-rec-line__again" onClick={recorder.record}>
          ● Record again
        </button>
      </div>
    )
  }
  if (is === 'wrongScene')
    return <p className="class-rec-line">Pick “Class” in OBS and it carries on.</p>
  const theirs = rec.base === 'theirGo' && !rec.byHand
  if (is === 'theirGo' || (is === 'childWork' && theirs))
    return (
      <p className="class-rec-line">
        <span>
          Restarts by itself on <strong>Go Live</strong> or <strong>next task</strong>.
        </span>
      </p>
    )
  if (is === 'childWork')
    return (
      <p className="class-rec-line">
        {rec.byHand ? 'You paused it, so it stays paused.' : 'Comes back when you take it down.'}
      </p>
    )
  return null
}
