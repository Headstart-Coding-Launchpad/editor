import { resolveBadge, suggestionDecision } from '../../badges/badgeDisplay'
import { MINUTE_MS, isClassCountdown } from '../../shared/classCountdown'
import { findSkippedMustSeeTask } from '../../shared/mustSee'
import { classCounts, classPlace, taskClock, whoNeedsYou } from './classFigures'
import { recorderKeys, recorderPresses } from './classRecorderDeck'
import { FAILED, NOT_NOW, TITLE_MAX, done, no } from './deckData'
import { clip, firstNames } from './firstNames'

const COUNTDOWN_MS = 2 * MINUTE_MS
const ASK_MS = 10_000 // how long "SKIPS A MUST-SEE TASK, hold again" waits
const BADGE_QUIET_MS = 20_000 // the badge keys shut by themselves after this
const DOUBLE_MS = 1000 // a badge on the key for less than this cannot be given yet
const EMPTY_MS = 10 * MINUTE_MS // no names once everyone has been gone this long

const keyOf = (suggestion) => `${suggestion.studentId}:${suggestion.badgeId}`

/**
 * The live class on a Stream Deck: what the keys show, and what a press does. `update(input)` on
 * every change of the tutor view calls `show(summary)`; `run({ do, seen })` answers a press. It
 * holds no lesson logic of its own: every action is the function a button on screen calls
 * (`input.actions`, or the presentation window through `input.askWindow`).
 */
export function createClassDeck({ show }) {
  let input = null
  let clock = null
  let moving = false
  let asking = null // the task a must-see question is about
  let onKey = null // the child he went on to with Needs you
  let waiting = [] // everyone who needs him, most urgent first, as { id, urgency }
  let giving = null // while the badge keys are open: { skipped, key, since }
  const given = new Set() // decided from here, until the suggestion goes
  const memory = {}
  const refs = new Map()
  const timers = {}

  const isLive = () => ['active', 'sandbox'].includes(input.session.state)
  const namesOk = () => input.names && !input.recording && !timers.empty?.over
  const suggestions = () => input.suggestions.filter((s) => !given.has(keyOf(s)))

  // A made-up number for the deck; which child or badge it is, only this tab knows.
  function refOf(what) {
    if (!refs.has(what)) refs.set(what, `r${refs.size + 1}`)
    return refs.get(what)
  }

  function setTimer(name, ms, then) {
    clearTimeout(timers[name]?.id)
    const timer = { over: false }
    timer.id = setTimeout(() => {
      timer.over = true
      then?.()
      refresh()
    }, ms)
    timers[name] = timer
  }
  function clearTimer(name) {
    clearTimeout(timers[name]?.id)
    delete timers[name]
  }

  function liveState() {
    const { active, source } = input.session.teacherLive ?? {}
    if (active) return source === 'student' ? 'child' : 'on'
    return input.windowOpen ? 'off' : 'noWindow'
  }

  function whoIsOnTheKey(next) {
    const at = next.findIndex(({ id }) => id === onKey)
    const was = new Map(waiting.map(({ id, urgency }) => [id, urgency]))
    // Someone above the child he went on to has only just started to need him, or needs him more.
    const news = next.slice(0, at).some(({ id, urgency }) => !(was.get(id) <= urgency))
    if (at < 0 || news) onKey = null
    waiting = next
    return onKey ?? next[0]?.id
  }

  function badgeOnTheKey() {
    if (!giving) return null
    const suggestion = suggestions().find((s) => !giving.skipped.has(keyOf(s)))
    if (!suggestion || !namesOk()) {
      closeBadges()
      return null
    }
    if (giving.key !== keyOf(suggestion)) {
      Object.assign(giving, { key: keyOf(suggestion), since: Date.now() })
    }
    return suggestion
  }
  function openBadges() {
    giving = { skipped: new Set() }
    setTimer('badges', BADGE_QUIET_MS, () => (giving = null))
  }
  function closeBadges() {
    giving = null
    clearTimer('badges')
  }

  function summary() {
    const { session, students } = input
    const { number, task, next, back } = classPlace(input)
    const counts = classCounts(input)
    if (counts.here) clearTimer('empty')
    else if (!timers.empty) setTimer('empty', EMPTY_MS)
    const time = taskClock(input, task)
    // The two clocks drift by a few milliseconds all lesson: not a new time to send.
    if (!time || !clock || Math.abs(time.endsAt - clock.endsAt) > 1000) clock = time
    if (asking && String(asking) !== String(session.currentTaskId)) asking = null
    const child = whoIsOnTheKey(whoNeedsYou(input, counts.hasCheck, memory))
    const badge = badgeOnTheKey()
    const names = namesOk() ? firstNames(students) : null
    const live = new Set(input.suggestions.map(keyOf))
    given.forEach((key) => live.has(key) || given.delete(key))
    return {
      kind: 'class',
      state: session.state,
      task: { number, of: input.tasks.length, ...clock },
      ...(next && { next: next.number }),
      ...(back && { back: back.number }),
      counts: { ...counts, needs: waiting.length, badges: suggestions().length },
      ...(child && names && { needs: { ref: refOf(child), name: names.get(child) } }),
      ...(badge &&
        names && {
          badge: {
            ref: refOf(keyOf(badge)),
            title: clip(resolveBadge(badge.badgeId).title, TITLE_MAX),
            name: names.get(badge.studentId) ?? 'Someone',
          },
        }),
      ...(isClassCountdown(session.classCountdown) && {
        countdownEndsAt: session.classCountdown.endsAt,
      }),
      live: liveState(),
      ...(asking && { asking: 'mustSee' }),
      rec: { state: input.recording ? 'on' : 'off' }, // names off, whatever is being recorded
      ...recorderKeys(input),
    }
  }
  const refresh = () => show(summary())

  async function move(by, seen) {
    const [from, answer] = String(seen).split(' ')
    const { number, next, back } = classPlace(input)
    if (from !== String(number)) return no('CLASS HAS MOVED')
    const target = by > 0 ? next : back
    if (moving) return no() // the second press of a double one
    if (!target) return NOT_NOW
    const { session, tasks, actions } = input
    const taskId = session.currentTaskId
    const { active, source, publisher } = session.teacherLive ?? {}
    moving = true
    try {
      // The tutor view ends a Go Live that came from the presentation window when it moves the
      // class; that window's own Next and Previous keep it going (and never ask about must-see).
      if (active && source === 'teacher' && publisher !== 'dashboard') {
        return await input.askWindow({ do: by > 0 ? 'task.next' : 'task.back', taskId })
      }
      const skips = findSkippedMustSeeTask(tasks, taskId, target.id, session.taskStartTimes)
      if (skips && !(asking && answer === 'mustSee')) {
        asking = taskId
        setTimer('asking', ASK_MS, () => (asking = null))
        return done()
      }
      asking = null
      return (await actions.moveTo(target.id, { skipMustSeeCheck: !!skips })) ? done() : NOT_NOW
    } finally {
      moving = false
    }
  }

  async function decide(seen, award) {
    const suggestion = badgeOnTheKey()
    if (!suggestion || seen !== refOf(giving.key)) return no('BADGE HAS CHANGED')
    if (Date.now() - giving.since < DOUBLE_MS) return no() // the second press of a double one
    const { key, skipped } = giving
    setTimer('badges', BADGE_QUIET_MS, () => (giving = null))
    if (!award) {
      skipped.add(key)
      return done()
    }
    given.add(key)
    refresh() // the next one is on the key before the database has answered
    try {
      const { studentId, badgeId } = suggestion
      const announce = !input.announceOff.has(key)
      const decision = suggestionDecision(suggestion, 'awarded', { announce })
      const result = await input.actions.decideBadge(studentId, badgeId, decision)
      return result?.committed === false ? no('ALREADY DECIDED') : done()
    } catch (err) {
      given.delete(key)
      throw err
    }
  }

  const PRESSES = new Map([
    ['task.next', (seen) => move(1, seen)],
    ['task.back', (seen) => move(-1, seen)],
    [
      'needs.next',
      () => {
        if (!waiting.length) return no()
        const at = waiting.findIndex(({ id }) => id === onKey)
        onKey = waiting[(Math.max(at, 0) + 1) % waiting.length].id
        return done()
      },
    ],
    [
      'badges.open',
      () => {
        if (!namesOk()) return no(input.recording ? 'NOT WHILE RECORDING' : 'NAMES ARE OFF')
        if (!suggestions().length) return no()
        openBadges()
        return done()
      },
    ],
    ['badges.close', () => (closeBadges(), done())],
    ['badges.award', (seen) => decide(seen, true)],
    ['badges.notNow', (seen) => decide(seen, false)],
    [
      'countdown.start',
      async () => {
        if (!isLive() || input.session.classCountdown) return NOT_NOW
        await input.actions.startClassCountdown(COUNTDOWN_MS)
        return done()
      },
    ],
    [
      'countdown.add',
      async () => {
        if (!isLive() || !input.session.classCountdown) return NOT_NOW
        await input.actions.addClassCountdownTime(MINUTE_MS)
        return done()
      },
    ],
    [
      'countdown.clear',
      async () => {
        await input.actions.clearClassCountdown()
        return done()
      },
    ],
    [
      'live.start',
      () => {
        const live = liveState()
        if (live === 'on') return done()
        if (live === 'child') return no("A CHILD'S WORK IS LIVE")
        if (live === 'noWindow') return no('OPEN THE PRESENTATION FIRST')
        if (input.session.state !== 'active' || input.inSandbox) return NOT_NOW
        return input.askWindow({ do: 'live.start', taskId: input.session.currentTaskId })
      },
    ],
    [
      'live.stop',
      async () => {
        const live = liveState()
        if (live === 'child') return no("A CHILD'S WORK IS LIVE")
        if (live === 'on') await input.actions.setTeacherLive(null) // as both Stop buttons do
        return done()
      },
    ],
    [
      'nudge',
      async () => {
        if (!classCounts(input).away) return no('NOBODY IS AWAY')
        await input.actions.nudgeAwayStudents()
        return done('NUDGED')
      },
    ],
    ...recorderPresses(() => input),
  ])

  return {
    update(next) {
      input = next
      refresh()
    },
    async run({ do: what, seen }) {
      try {
        return (await PRESSES.get(what)?.(seen)) ?? no()
      } catch (err) {
        console.warn(`[deck] ${what} did not work`, err)
        return FAILED
      } finally {
        refresh()
      }
    },
    stop: () => Object.keys(timers).forEach(clearTimer),
  }
}
