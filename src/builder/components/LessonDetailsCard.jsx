import { useEffect, useRef, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { firestore } from '../../shared/firebase'
import { slugifyClassId } from '../../shared/lessonForks'
import { s as meta } from './lesson-meta/styles'
import { useLessonLevels } from './lesson-meta/useLessonLevels'

const idTaken = async (id) => (await getDoc(doc(firestore, 'lessons', id))).exists()

// A new lesson's title, ID and level, open in the Builder's empty area (sketch OK'd 17 Dec 2026).
// The same fields as Lesson Details (the tab on the left), which keeps every other setting. The ID
// follows the title (made as Admin's class ids are) until typed, and again once emptied; a typed
// ID keeps the Lesson Details rule (a-z, 0-9, dashes). An advisory check against lessons/<id> as
// it settles: a made ID takes the next free -2, -3…; a taken typed one keeps Done off. The card
// never touches Save, which behaves as it always has.
export default function LessonDetailsCard({ lesson, onUpdate, onDone }) {
  const { availableLevels, levelRef, setLevel } = useLessonLevels(lesson, onUpdate)
  const idTyped = useRef(!!lesson.id)
  // An ID the lesson came in with (a loaded or restored lesson) is its own, not a clash.
  const ownId = useRef(lesson.id || null)
  const [checked, setChecked] = useState({ id: null, taken: false })
  const id = lesson.id ?? ''

  useEffect(() => {
    if (!id) return undefined
    let cancelled = false
    const check = async () => {
      let free = id
      for (let n = 2; !cancelled && free !== ownId.current && (await idTaken(free)); n += 1) {
        if (idTyped.current) return !cancelled && setChecked({ id, taken: true })
        free = `${id}-${n}`
      }
      if (cancelled) return
      if (free === id) setChecked({ id, taken: false })
      else onUpdate((prev) => (prev.id === id ? { ...prev, id: free } : prev))
    }
    // A failed check says so and lets Done through.
    const failed = () => !cancelled && setChecked({ id, taken: false, failed: true })
    const timer = setTimeout(() => check().catch(failed), 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [id, onUpdate])

  const setTitle = (title) =>
    onUpdate((prev) => ({
      ...prev,
      title,
      ...(idTyped.current ? null : { id: slugifyClassId(title) }),
    }))
  const setId = (value) => {
    const next = value.toLowerCase().replace(/[^a-z0-9-]/g, '')
    idTyped.current = next !== ''
    onUpdate((prev) => ({ ...prev, id: next }))
  }
  const taken = checked.id === id && checked.taken
  return (
    <section aria-label="Lesson details" style={s.card}>
      <div style={s.head}>
        <span style={s.title}>Lesson details</span>
        <span style={s.sub}>fill these in first</span>
        <button
          type="button"
          className="btn-ghost-outline"
          style={s.done}
          disabled={!lesson.title?.trim() || !id || checked.id !== id || taken}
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
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="made from the title, e.g. score-game"
          />
          {taken && <span style={s.taken}>Another lesson already has this ID</span>}
          {checked.id === id && checked.failed && (
            <span style={s.taken}>Could not check this ID</span>
          )}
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
  taken: { color: '#b91c1c', fontWeight: 600 },
  note: {
    margin: '10px 0 0',
    fontFamily: 'var(--font-body)',
    fontSize: '0.75rem',
    color: '#9ca3af',
  },
}
