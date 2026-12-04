import { useState } from 'react'
import { collection } from 'firebase/firestore'
import { firestore } from '../shared/firebase'
import { setClassTutors } from '../shared/lessonService'
import { useAdminSnapshot } from './adminSnapshots'

// Admin > Classes: which tutors a class is open to (tutor privacy, Ryan 4 Dec 2026). A tutor
// named in a class's `tutorIds` sees its class list, adds names and saves its students' work and
// typing scores; only admins delete. A class with no tutors is admins only. firestore.rules
// enforces it; the tutor's class picker shows only their classes (useClassList).

const mapTutors = (snap) =>
  snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((account) => account.role === 'teacher')
    .map((account) => ({
      id: account.id,
      name: account.displayName || account.email || account.id,
      handle: account.handle ?? '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

// Tutor accounts (role teacher), from the users collection the Accounts tab reads: the snapshot
// state ({ data, loading, error, retry }).
export function useTutorAccounts() {
  return useAdminSnapshot('tutorAccounts', () => collection(firestore, 'users'), mapTutors)
}

// "Tutors: Sam, Kim", "Tutors: 2" until the accounts load, or "Admins only" for a class with none.
export function classTutorSummary(cls, tutors) {
  const ids = cls.tutorIds ?? []
  if (!ids.length) return 'Admins only'
  if (!tutors) return `Tutors: ${ids.length}`
  const byId = new Map(tutors.map((t) => [t.id, t.name]))
  return `Tutors: ${ids.map((id) => byId.get(id) ?? 'not a tutor account').join(', ')}`
}

export default function ClassTutorsPicker({ cls, accounts }) {
  const [error, setError] = useState(null)
  const ids = cls.tutorIds ?? []
  const tutors = accounts.data
  // Ticked ids with no tutor account (deleted, or no longer a tutor), listed so they can go.
  const strays = tutors ? ids.filter((id) => !tutors.some((t) => t.id === id)) : []

  async function toggle(tutorId) {
    setError(null)
    const next = ids.includes(tutorId) ? ids.filter((id) => id !== tutorId) : [...ids, tutorId]
    try {
      await setClassTutors(cls.id, next)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div style={s.box} data-testid={`class-tutors-${cls.id}`}>
      <p style={s.note}>
        Ticked tutors see this class list, add names and save their students&rsquo; work. Only
        admins delete.
      </p>
      {accounts.error ? (
        <p style={s.error}>
          Could not load the tutor accounts.{' '}
          <button type="button" className="btn-ghost-outline" onClick={accounts.retry}>
            Retry
          </button>
        </p>
      ) : (
        tutors == null && <p style={s.note}>Loading tutors…</p>
      )}
      {tutors?.length === 0 && <p style={s.note}>No tutor accounts yet (Admin &gt; Accounts).</p>}
      {tutors?.map((tutor) => (
        <label key={tutor.id} style={s.row}>
          <input
            type="checkbox"
            checked={ids.includes(tutor.id)}
            onChange={() => toggle(tutor.id)}
          />
          {tutor.name}
          {tutor.handle ? ` (${tutor.handle})` : ''}
        </label>
      ))}
      {strays.map((id) => (
        <label key={id} style={s.row}>
          <input type="checkbox" checked onChange={() => toggle(id)} />
          Removed or not a tutor account ({id})
        </label>
      ))}
      {error && <p style={s.error}>Could not save the tutors: {error}</p>}
    </div>
  )
}

const s = {
  box: {
    gridColumn: '1 / -1',
    padding: '10px 14px',
    margin: '-4px 0 8px',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    background: '#fafafa',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    fontFamily: 'var(--font-body)',
    fontSize: '0.85rem',
  },
  note: { margin: 0, color: '#4b5563' },
  row: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' },
  error: { margin: 0, color: '#dc2626' },
}
