// Admin > Lessons: the lesson check badge. `lessons ready-all --write` (CLI) stores
// one lessonChecks/{lessonId} record per lesson; this shows it on each row, in the opened lesson
// and in the list toolbar. A warning only: Launch is never blocked. Before any record exists, or
// when the read is refused (rules not released), no badges show, only one quiet line.
import React, { useMemo, useState } from 'react'
import { collection } from 'firebase/firestore'
import { firestore } from '../shared/firebase'
import {
  LESSON_CHECKS_COLLECTION,
  formatCheckTime,
  getLessonCheckState,
  lessonFingerprint,
} from '../shared/lessonCheck'
import { getLessonLinks } from '../shared/lessonLinks'
import { useAdminSnapshot } from './adminSnapshots'
import { openBuilder } from './builderLinks'
import './lessonCheck.css'

const mapChecks = (snap) => snap.docs.map((d) => ({ lessonId: d.id, ...d.data() }))
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/**
 * { byId: Map lessonId -> { state, record } | null, note, lastCheckedAt }. byId is null (no
 * badges) while loading, on a read error and before any record exists; `note` then says why.
 */
export function useLessonChecks(lessons, enabled = true) {
  const source = useAdminSnapshot(
    enabled ? LESSON_CHECKS_COLLECTION : null,
    () => collection(firestore, LESSON_CHECKS_COLLECTION),
    mapChecks
  )
  const records = source.error ? null : source.data
  return useMemo(() => {
    if (source.error) return { byId: null, note: 'Lesson checks are not available yet.' }
    if (!records) return { byId: null, note: null }
    if (records.length === 0) return { byId: null, note: 'No lesson check has run yet.' }
    const recordById = new Map(records.map((r) => [r.lessonId, r]))
    const byId = new Map()
    for (const lesson of lessons) {
      const record = recordById.get(lesson.id) ?? null
      const state = getLessonCheckState(lesson, record, lessonFingerprint(lesson))
      if (state) byId.set(lesson.id, { state, record })
    }
    // Oldest and newest finished check behind the badges (after --only they differ).
    const times = [...byId.values()].map((c) => Number(c.record?.checkedAt)).filter(Boolean)
    return { byId, note: null, times: [Math.min(...times), Math.max(...times)] }
  }, [records, lessons, source.error])
}

export const isFlagged = (checks, lessonId) => !!checks.byId?.get(lessonId)?.state.flagged

/** The list toolbar: All / Not checked for class, and when the check last ran. */
export function CheckFilter({ checks, total, flaggedOnly, onChange }) {
  if (!checks.byId) {
    return <span className="lesson-check-toolbar lesson-check-note">{checks.note}</span>
  }
  const flagged = [...checks.byId.values()].filter((c) => c.state.flagged).length
  const [from, to] = checks.times.map((ms) => formatCheckTime(ms))
  const when = from === to ? `Last check: ${to}` : `Checked from ${from} to ${to}`
  return (
    <span className="lesson-check-toolbar">
      <span className="lesson-check-filter" role="group" aria-label="Show lessons">
        <button type="button" aria-pressed={!flaggedOnly} onClick={() => onChange(false)}>
          All {total}
        </button>
        <button type="button" aria-pressed={flaggedOnly} onClick={() => onChange(true)}>
          Not checked for class {flagged}
        </button>
      </span>
      {to && <span className="lesson-check-note">{when}</span>}
    </span>
  )
}

/** The level header's count, e.g. "2 not checked for class". */
export function LevelCheckCount({ checks, lessons }) {
  const n = lessons.filter((l) => isFlagged(checks, l.id)).length
  return n ? <span className="lesson-check-count">{n} not checked for class</span> : null
}

/** The row's stamp: a label, never a button. */
export function CheckStamp({ check }) {
  if (!check) return null
  const { kind, reason } = check.state
  if (kind === 'checked') return <Tick />
  if (kind === 'partly') {
    return (
      <>
        <Tick />
        <span className="lesson-check-reason">{reason}</span>
      </>
    )
  }
  if (kind === 'byHand') return <span className="lesson-check lesson-check--byHand">{reason}</span>
  return (
    <>
      <span className={`lesson-check lesson-check--${kind}`}>Not checked for class</span>
      <span className={`lesson-check-reason lesson-check-reason--${kind}`}>{reason}</span>
    </>
  )
}

const Tick = () => (
  <span className="lesson-check-tick" role="img" aria-label="Checked">
    ✓
  </span>
)

const taskLine = (t) => `Task ${t.taskNumber ?? t.taskId} · ${t.title || 'Untitled'}`

const moduleLabel = (u) => (u.module ? ` (${u.module[0].toUpperCase()}${u.module.slice(1)})` : '')
const uncheckedLine = (u) =>
  u.taskId != null ? `${taskLine(u)}${moduleLabel(u)}: ${u.reason}` : u.reason

// The card's words for each state; null when the lesson needs no card (a quiet tick).
function cardFor(lesson, { state, record }) {
  const failed = record?.failed ?? []
  const unchecked = record?.unchecked ?? []
  const preview = getLessonLinks(lesson.id).preview
  if (state.kind === 'failed') {
    const tasks = failed.filter((f) => f.taskId != null)
    const fix = tasks[0]
    const others = []
    if (record.passedCount) others.push(`The other ${plural(record.passedCount, 'task')} passed.`)
    const cannot = unchecked
      .filter((u) => u.taskId != null)
      .map((u) => `${u.taskNumber ?? u.taskId}${moduleLabel(u)}`)
    if (cannot.length) others.push(`Not fully checked: task ${cannot.join(', ')}.`)
    others.push('After a fix, the next check will look at it again.')
    return {
      title: tasks.length
        ? `${plural(tasks.length, 'task')} failed the check`
        : 'The lesson has a problem',
      items: failed.map((f) => ({
        head: f.taskId != null ? taskLine(f) : null,
        lines: [f.reason, f.childSees ? `The child would see: "${f.childSees}"` : null],
      })),
      footer: others.join(' '),
      action: {
        label: fix ? `Fix task ${fix.taskNumber ?? fix.taskId} in Builder` : 'Fix it in Builder',
        onClick: () => openBuilder({ load: lesson.id, task: fix?.taskId }),
      },
    }
  }
  if (['changed', 'never', 'unfinished'].includes(state.kind)) {
    const stuck = state.kind === 'unfinished'
    const was = {
      not_ready: `${plural(failed.length, 'problem')} found.`,
      ready: 'all tasks passed.',
    }
    const before = `${stuck ? 'Earlier result' : 'Result before the edit'}: ${was[record?.result] ?? 'nothing failed, some tasks were not tried.'}`
    const [title, ...lines] = stuck
      ? [
          'The last check could not finish',
          'The checker had trouble trying this lesson, so its earlier result no longer counts.',
          'The next check will try it again.',
        ]
      : record
        ? [
            'Changed since it was last checked',
            'The lesson was edited after the last check, so that result no longer counts.',
            'The next check will look at it again.',
          ]
        : ['Not checked yet', 'The checker has not looked at this lesson yet.']
    return {
      title,
      items: [{ lines }],
      footer: record?.result ? before : null,
      action: { label: '▶ Preview it yourself', href: preview },
      timeLabel: record ? 'Last checked' : null,
    }
  }
  if (state.kind === 'partly' || state.kind === 'byHand') {
    const n = unchecked.length
    const things = plural(n, unchecked.every((u) => u.taskId != null) ? 'task' : 'thing')
    return {
      title:
        state.kind === 'partly'
          ? `Passed. ${things} ${n === 1 ? 'needs' : 'need'} your eyes`
          : 'Check by hand: the checker could not try this lesson',
      items: [{ lines: unchecked.map(uncheckedLine) }],
      footer:
        state.kind === 'partly'
          ? `Everything the checker can try passed (${plural(record.passedCount, 'task')}).`
          : null,
      action: { label: '▶ Preview the lesson', href: preview },
    }
  }
  return null
}

/** True when the opened lesson shows a result card (it then holds the one primary action). */
export const hasCheckCard = (check) => !!check && check.state.kind !== 'checked'

/** The opened lesson's result card with its one primary action. */
export function LessonCheckCard({ lesson, check }) {
  if (!hasCheckCard(check)) return null
  const card = cardFor(lesson, check)
  const time = formatCheckTime(Number(check.record?.checkedAt))
  const titleId = `lesson-check-${lesson.id}`
  return (
    <section
      className={`lesson-check-card lesson-check-card--${check.state.kind}`}
      aria-labelledby={titleId}
    >
      <div className="lesson-check-card__main">
        <div>
          <h4 id={titleId} className="lesson-check-card__title">
            {card.title}
          </h4>
          {card.items.map((item, i) => (
            <div key={i} className="lesson-check-card__item">
              {item.head && <div className="lesson-check-card__head">{item.head}</div>}
              {item.lines.filter(Boolean).map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          ))}
        </div>
        <div className="lesson-check-card__side">
          {time && (
            <span className="lesson-check-note">
              {card.timeLabel ?? 'Checked'} {time}
            </span>
          )}
          {card.action.href ? (
            <a
              className="btn-primary lesson-check-card__action"
              href={card.action.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {card.action.label}
            </a>
          ) : (
            <button
              type="button"
              className="btn-primary lesson-check-card__action"
              onClick={card.action.onClick}
            >
              <span aria-hidden="true">✎ </span>
              {card.action.label}
            </button>
          )}
        </div>
      </div>
      {card.footer && <div className="lesson-check-card__footer">{card.footer}</div>}
    </section>
  )
}

/** "More: share, fork, delete": the opened lesson's rarer actions, closed until asked for. */
export function MoreActions({ label, children }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="lesson-check-more">
      <button
        type="button"
        className="btn-ghost-outline lesson-check-more__toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {label} {open ? '▴' : '▾'}
      </button>
      {open && <div className="lesson-check-more__body">{children}</div>}
    </div>
  )
}
