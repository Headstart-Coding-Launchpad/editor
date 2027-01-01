import { RECORDS, doing, trouble, whyNot } from '../recording/classRecording'
import { NOT_NOW, done, no } from './deckData'
import { clockOf } from './recordingDeck'

// Recording the live class on a Stream Deck: the same functions as the buttons in the top row
// (useClassRecorder). Only fields the rules already allow, so `since` and `canPause` say why it is
// paused: paused by hand has `since` (when), their go has not, and with `canPause` false nothing he
// presses starts it (a child's work is up).

/** What the class page says of it. Nothing for a tutor who has not linked OBS. */
export function recorderKeys({ recorder, recording, serverTimeOffset }) {
  if (!recorder) return {}
  const { rec } = recorder
  if (!rec) {
    const why = whyNot(recorder)
    return { obs: why ? 'problem' : 'on', rec: { state: recording ? 'on' : 'off' } }
  }
  const is = doing(rec)
  const offset = serverTimeOffset ?? 0
  const clock = clockOf(rec, offset)
  if (is === 'paused' && clock.state === 'paused') clock.since = rec.marks.at(-1).at + offset
  return {
    obs: trouble(recorder) || is === 'wrongScene' ? 'problem' : 'on',
    canPause: !!RECORDS[is] || ['paused', 'theirGo'].includes(is),
    rec: clock,
  }
}

export function recorderPresses(input) {
  // `when` is what must be true of the recording for the press to mean anything.
  const press = (when, act) => () => {
    const { recorder, session } = input()
    if (!recorder) return no('OBS IS NOT LINKED')
    const is = recorder.rec ? doing(recorder.rec) : session.state === 'waiting' ? 'waiting' : 'none'
    if (!when.includes(is) || (is === 'none' && recorder.childWork)) return NOT_NOW
    act(recorder, is)
    return done()
  }
  const recorded = Object.keys(RECORDS)
  return [
    [
      'rec.start',
      press(['waiting', 'none'], (r, is) => (is === 'waiting' ? r.startClass() : r.record())),
    ],
    ['rec.pause', press(recorded, (r) => r.pause())],
    ['rec.resume', press(['paused', 'theirGo'], (r) => r.record())],
    ['go', press(recorded, (r) => r.yourGo())],
  ]
}
