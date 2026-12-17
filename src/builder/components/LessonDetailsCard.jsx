import { useRef } from 'react'
import { slugifyClassId } from '../../shared/lessonForks'
import { s as meta } from './lesson-meta/styles'
import { useLessonLevels } from './lesson-meta/useLessonLevels'

// A new lesson's title, ID and level, open in the Builder's empty area (sketch OK'd 17 Dec 2026).
// The same fields as Lesson Details (the tab on the left), which keeps every other setting. The ID
// follows the title (made as Admin's class ids are) until it is typed; a typed ID keeps the
// Lesson Details rule: lowercase letters, digits and dashes.
export default function LessonDetailsCard({ lesson, onUpdate, onDone }) {
  const { availableLevels, levelRef, setLevel } = useLessonLevels(lesson, onUpdate)
  const idTyped = useRef(!!lesson.id)
  const setTitle = (title) =>
    onUpdate((prev) => ({
      ...prev,
      title,
      ...(idTyped.current ? null : { id: slugifyClassId(title) }),
    }))
  const setId = (value) => {
    idTyped.current = true
    onUpdate((prev) => ({ ...prev, id: value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))
  }
  return (
    <section aria-label="Lesson details" style={s.card}>
      <div style={s.head}>
        <span style={s.title}>Lesson details</span>
        <span style={s.sub}>fill these in first</span>
        <button
          type="button"
          className="btn-ghost-outline"
          style={s.done}
          disabled={!lesson.title?.trim() || !lesson.id}
          onClick={onDone}
        >
          Done
        </button>
      </div>
      <div style={s.row}>
        <label style={s.wide}>
          Lesson title
          <input
            style={meta.input}
            value={lesson.title ?? ''}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Score Game"
            autoFocus
          />
        </label>
        <label style={s.field}>
          Lesson ID (letters and dashes)
          <input
            style={meta.input}
            value={lesson.id ?? ''}
            onChange={(e) => setId(e.target.value)}
            placeholder="made from the title, e.g. score-game"
          />
        </label>
        <label style={s.field}>
          Level
          <select
            style={meta.input}
            value={levelRef?.id ?? ''}
            onChange={(e) => setLevel(e.target.value)}
          >
            <option value="">Pick a level…</option>
            {availableLevels.map((level) => (
              <option key={level.id} value={level.id}>
                {level.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p style={s.note}>More lesson settings are still in the tab on the left.</p>
    </section>
  )
}

const label = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontFamily: 'var(--font-body)',
  fontSize: '0.78rem',
  fontWeight: 700,
  color: 'var(--colour-text)',
}

const s = {
  card: {
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: '14px 18px',
    boxShadow: '0 2px 10px rgba(98,34,204,0.08)',
  },
  head: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 },
  title: { fontFamily: 'var(--font-title)', fontWeight: 700, color: 'var(--colour-primary)' },
  sub: { fontFamily: 'var(--font-body)', fontSize: '0.8rem', color: '#6b7280', flex: 1 },
  done: { fontSize: '0.8rem', padding: '4px 12px' },
  row: { display: 'flex', gap: 14 },
  wide: { ...label, flex: 2 },
  field: { ...label, flex: 1 },
  note: {
    margin: '10px 0 0',
    fontFamily: 'var(--font-body)',
    fontSize: '0.75rem',
    color: '#9ca3af',
  },
}
