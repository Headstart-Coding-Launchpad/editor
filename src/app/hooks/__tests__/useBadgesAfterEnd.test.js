// Badges still waiting when the tutor presses End Session (useBadgesAfterEnd): the suggestions
// survive the ending, and a late award reaches the saved report.
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../shared/lessonService', () => ({ saveReportBadges: vi.fn(async () => {}) }))

import { saveReportBadges } from '../../../shared/lessonService'
import { useBadgesAfterEnd } from '../useBadgesAfterEnd'
import { useBadgeSuggestions } from '../useBadgeSuggestions'

const LESSON = {
  id: 'loops',
  type: 'python',
  title: 'Loops',
  tasks: [
    { id: 1, title: 'Fix it', taskActivity: 'Code Task', check: { type: 'output', value: 'hi' } },
  ],
}
const attempt = (code, passed, at) => ({ submission: code, passed, loggedAt: at, attemptNumber: 1 })
const LIVE = {
  state: 'active',
  createdAt: 5,
  startedAt: 5,
  currentTaskId: 1,
  students: { alex: { displayName: 'Alex' }, sam: { displayName: 'Sam' } },
  attemptLog: {
    alex: {
      1: { a: attempt('x', false, 10), b: attempt('y', false, 11), c: attempt('z', true, 12) },
    },
    sam: {
      1: { a: attempt('x', false, 10), b: attempt('y', false, 11), c: attempt('z', true, 12) },
    },
  },
  // The tutor passed Sam's task: ending wipes this log, and the badge must not appear then.
  overrideLog: { sam: { 1: { taskId: 1, overriddenAt: 11, source: 'teacher' } } },
}
const ENDED = { ...LIVE, state: 'ended', students: null, overrideLog: null }

const awarded = { status: 'awarded', badgeId: 'persistence', taskId: '1', at: 20 }

function setup() {
  const hook = renderHook(
    ({ session }) => {
      const after = useBadgesAfterEnd({
        lessonId: 'loops',
        session,
        lesson: LESSON,
        peerHelp: null,
      })
      const { suggestions } = useBadgeSuggestions({
        session: after.session,
        lesson: after.lesson,
        topics: [],
        peerHelp: after.peerHelp,
      })
      return { after, suggestions, ids: suggestions.map((s) => `${s.studentId}:${s.badgeId}`) }
    },
    { initialProps: { session: LIVE } }
  )
  const end = (session = ENDED) => {
    act(() =>
      hook.result.current.after.hold({
        session: LIVE,
        lesson: LESSON,
        pendingSuggestions: hook.result.current.suggestions,
      })
    )
    hook.rerender({ session })
  }
  return { hook, end }
}

beforeEach(() => vi.clearAllMocks())

describe('useBadgesAfterEnd', () => {
  it('keeps the waiting badges after End Session, and none for work the tutor passed', () => {
    const { hook, end } = setup()
    expect(hook.result.current.ids).toEqual(['alex:persistence'])
    end()
    expect(hook.result.current.ids).toEqual(['alex:persistence'])
  })

  it('tells the rules the class has ended, though it keeps the class as it was', () => {
    const { hook, end } = setup()
    end()
    expect(hook.result.current.after.session).toMatchObject({
      state: 'ended',
      students: LIVE.students,
    })
  })

  it('takes one off once it is decided, and drops them all for a new class', () => {
    const { hook, end } = setup()
    end()
    hook.rerender({
      session: { ...ENDED, badges: { alex: { persistence: { status: 'dismissed', at: 20 } } } },
    })
    expect(hook.result.current.ids).toEqual([])
    hook.rerender({ session: { state: 'active', createdAt: 9, currentTaskId: 1 } })
    expect(hook.result.current.ids).toEqual([])
  })

  const checkReport = () => {
    expect(saveReportBadges).toHaveBeenCalledTimes(1)
    const [lessonId, report] = saveReportBadges.mock.calls[0]
    expect(lessonId).toBe('loops')
    expect(report.badgeSummary.persistence.awarded).toBe(1)
    expect(JSON.stringify(report.students[0])).toContain('persistence')
    expect(JSON.stringify(report.students[1])).not.toContain('persistence')
  }

  it('adds a badge awarded after the end to the saved report', () => {
    const { hook, end } = setup()
    end()
    expect(saveReportBadges).not.toHaveBeenCalled()
    const session = { ...ENDED, badges: { alex: { persistence: awarded } } }
    hook.rerender({ session })
    hook.rerender({ session: { ...session } })
    checkReport()
  })

  it('hands the rebuilt report and its class back, for the open report', () => {
    const { hook, end } = setup()
    end()
    expect(hook.result.current.after.late).toBeNull()
    hook.rerender({ session: { ...ENDED, badges: { alex: { persistence: awarded } } } })
    const { late } = hook.result.current.after
    expect(late.report.badgeSummary.persistence.awarded).toBe(1)
    expect(late.session.badges.alex.persistence).toEqual(awarded)
    expect(late.session.students.alex).toBeDefined()
  })

  it('adds one awarded while the session was still ending', () => {
    const { end } = setup()
    end({ ...ENDED, badges: { alex: { persistence: awarded } } })
    checkReport()
  })

  it('during the class it changes nothing: the live session, no report write', () => {
    const { hook } = setup()
    hook.rerender({ session: { ...LIVE, badges: { alex: { persistence: awarded } } } })
    expect(saveReportBadges).not.toHaveBeenCalled()
  })
})

// A child in the Roblox panel has no web screen, so no badge is offered for them after the end
// either; the report still keeps them.
describe('useBadgesAfterEnd with a panel child', () => {
  it('leaves the panel child out of the held class', () => {
    const { hook } = setup()
    const students = { ...LIVE.students, rob: { displayName: 'Rob', client: 'studio' } }
    act(() =>
      hook.result.current.after.hold({
        session: { ...LIVE, students },
        lesson: LESSON,
        pendingSuggestions: [],
      })
    )
    hook.rerender({ session: ENDED })
    expect(Object.keys(hook.result.current.after.session.students)).not.toContain('rob')
  })
})
