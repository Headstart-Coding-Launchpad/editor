// A Roblox lesson's live class, on the tutor's page: the class code for the LaunchPad panel in
// Roblox Studio, the class's place and lesson under it, the marks for quizzes answered in the panel
// and who is offline. The contract with the panel: docs/architecture/roblox-panel.md.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database'
import { db } from '../../shared/firebase'
import {
  CLASS_CODE_LASTS_MS,
  classCodePath,
  isClassCode,
  isPanelStudent,
  randomClassCode,
  withPanelPresence,
} from '../../shared/roblox/classCode'
import { buildPanelLesson, isRobloxLesson, panelScreen } from '../../shared/roblox/lesson'
import { findTaskById } from '../../shared/taskUtils'
import { gradePanelWork } from '../robloxRows'

const TRIES = 5
const PRESENCE_TICK_MS = 15_000
const CLAIM_AGAIN_MS = 4_000
const LIVE_STATES = ['waiting', 'active', 'sandbox']

const isRefusal = (err) => /permission[_ ]denied/i.test(err?.code ?? err?.message ?? '')

const quietly = (promise, what) =>
  Promise.resolve(promise).catch((err) => console.warn(`[roblox] could not ${what}`, err))

/**
 * The live session with silent panels offline, and `webSession`, the same without the panel
 * children (badge suggestions: the rules read work the panel does not record). Both are the very session given, unless it has a
 * child in the panel.
 */
export function usePanelSession(session, serverTimeOffset) {
  const hasPanel = Object.values(session?.students ?? {}).some(isPanelStudent)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!hasPanel) return undefined
    const timer = setInterval(() => setTick((n) => n + 1), PRESENCE_TICK_MS)
    return () => clearInterval(timer)
  }, [hasPanel])
  return useMemo(() => {
    if (!hasPanel) return { session, webSession: session }
    const web = Object.entries(session.students).filter(([, student]) => !isPanelStudent(student))
    return {
      session: withPanelPresence(session, Date.now() + serverTimeOffset),
      webSession: { ...session, students: Object.fromEntries(web) },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, hasPanel, tick, serverTimeOffset])
}

export function useRobloxClass({ lesson, lessonId, sessionKey, session, uid, serverTimeOffset }) {
  const on = useMemo(() => isRobloxLesson(lesson), [lesson])
  const state = session?.state
  const live = on && !!uid && LIVE_STATES.includes(state)
  const saved = isClassCode(session?.classCode) ? session.classCode : null
  // The code this tab has seen to be the class's own; nothing is shown or published before that.
  const [ready, setReady] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const panelLesson = useMemo(
    () => (on ? JSON.stringify(buildPanelLesson({ ...lesson, id: lessonId })) : null),
    [on, lesson, lessonId]
  )
  const place = JSON.stringify({
    state,
    taskId: session?.currentTaskId ?? 1,
    paused: !!session?.isPaused,
  })
  const latest = useRef(null)
  latest.current = { place, panelLesson, session }
  const published = useRef({})

  // Takes a code that is free, expired or already this class's (then its end is pushed back).
  async function claim(code) {
    const now = Date.now() + serverTimeOffset
    const { place, panelLesson } = latest.current
    const { committed } = await runTransaction(
      ref(db, classCodePath(code)),
      (node) => {
        const mine = node?.sessionKey === sessionKey
        if (node && !mine && node.expiresAt > now) return undefined
        return {
          sessionKey,
          lessonId,
          tutorUid: uid,
          createdAt: mine ? node.createdAt : now,
          expiresAt: now + CLASS_CODE_LASTS_MS,
          live: JSON.parse(place),
          lesson: panelLesson,
        }
      },
      { applyLocally: false }
    )
    if (committed) published.current = { place, panelLesson }
    return committed
  }

  // Puts a new code on the session, unless another of the tutor's tabs got there first.
  async function offer(code) {
    const { committed } = await runTransaction(
      ref(db, `sessions/${sessionKey}/classCode`),
      (current) => ((current ?? null) === saved ? code : undefined),
      { applyLocally: false }
    )
    return committed
  }

  useEffect(() => {
    if (!live || (saved && saved === ready)) return undefined
    let left = false
    let again
    const make = async () => {
      if (saved) {
        try {
          if (await claim(saved)) return setReady(saved)
        } catch (err) {
          // Cut off, not refused: the class keeps its code, and it is claimed again shortly.
          if (!isRefusal(err)) {
            if (!left) again = setTimeout(() => setAttempt((n) => n + 1), CLAIM_AGAIN_MS)
            return undefined
          }
        }
      }
      for (let i = 0; i < TRIES && !left; i++) {
        const code = randomClassCode()
        // A refusal reads as "taken": the next letters may do, and if none do the tutor is told.
        if (!(await claim(code).catch(() => false))) continue
        const offered = left ? false : await offer(code).catch(() => null)
        if (offered) return setReady(code)
        quietly(remove(ref(db, classCodePath(code))), 'remove a spare code')
        // Another tab's code is on its way in the session, which runs this again.
        if (offered === false) return undefined
      }
      if (!left) setFailed(true)
      return undefined
    }
    setFailed(false)
    make()
    return () => {
      left = true
      clearTimeout(again)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, saved, sessionKey, attempt])

  const code = live && saved === ready ? saved : null
  useEffect(() => {
    if (!code) return
    const was = published.current
    published.current = { place, panelLesson }
    const publish = (name, value) =>
      quietly(set(ref(db, `${classCodePath(code)}/${name}`), value), `publish the ${name}`)
    if (was.place !== place) publish('live', JSON.parse(place))
    if (was.panelLesson !== panelLesson) publish('lesson', panelLesson)
  }, [code, place, panelLesson])

  // The class is over (or was started again elsewhere): its code goes, so the panel says so.
  const lastCode = useRef(null)
  const hasSession = !!session
  useEffect(() => {
    if (!on || !hasSession) return
    const old = lastCode.current
    const over = state === 'ended'
    lastCode.current = over ? null : saved
    if (over && saved) {
      const gone = { [classCodePath(saved)]: null, [`sessions/${sessionKey}/classCode`]: null }
      quietly(update(ref(db), gone), 'remove the class code')
    } else if (old && old !== saved) {
      quietly(remove(ref(db, classCodePath(old))), 'remove the old class code')
    }
  }, [on, hasSession, state, saved, sessionKey])

  // Marks the panel children's quiz answers. Each answer is sent once: a refused mark never loops.
  const marked = useRef(new Set())
  useEffect(() => {
    if (!on || !session) return
    const fresh = Object.entries(gradePanelWork(lesson, session, serverTimestamp())).filter(
      ([path]) => {
        const { lastRunAt, currentAnswer } = session.students[path.split('/')[1]]
        const key = `${path}@${lastRunAt}@${currentAnswer}`
        return !marked.current.has(key) && marked.current.add(key)
      }
    )
    if (!fresh.length) return
    quietly(update(ref(db, `sessions/${sessionKey}`), Object.fromEntries(fresh)), 'mark a quiz')
  }, [on, lesson, session, sessionKey])

  function helpSeen(id) {
    if (!isPanelStudent(latest.current.session?.students?.[id])) return
    const at = ref(db, `sessions/${sessionKey}/students/${id}/helpSeenAt`)
    quietly(set(at, serverTimestamp()), 'tell the student you are on it')
  }

  // Points a panel child at a line of their script (makePointer), or stops with null.
  function pointAt(id, pointer) {
    if (!isPanelStudent(latest.current.session?.students?.[id])) return
    const at = ref(db, `sessions/${sessionKey}/students/${id}`)
    quietly(update(at, { teacherPointer: pointer, studentPointer: null }), 'point at a line')
  }

  const task = findTaskById(lesson?.tasks, session?.currentTaskId)
  return {
    on,
    code,
    failed: live && failed && !code,
    retry: () => setAttempt((n) => n + 1),
    helpSeen,
    pointAt,
    // The class is on a Roblox task: tools that need the work on the website are hidden.
    onTask: on && !!task && state !== 'sandbox' && panelScreen(lesson, task) === 'studio',
  }
}
