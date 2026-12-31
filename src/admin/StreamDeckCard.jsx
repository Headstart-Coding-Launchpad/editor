import { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { linkDeck, setNamesOnKeys, unlinkDecks } from '../app/deck/linking'
import { useDeckLink } from '../app/deck/useDeckLink'
import { AdminBadge } from './AdminUi'

const WRONG = 'That code is wrong or has run out. Try the one on your deck now.'
const OFFLINE = 'That did not work. Check your connection and try again.'

// "k7qp m4xd" is as good as "K7QP-M4XD".
function tidy(typed) {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4, 8)}` : code
}

/** Admin > Accounts: links this account's own Stream Deck (docs/architecture/stream-deck.md). */
export default function StreamDeckCard() {
  const { user } = useAuth()
  const link = useDeckLink(user?.uid ?? null)
  const [code, setCode] = useState('')
  const [linking, setLinking] = useState(false)
  const [problem, setProblem] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setLinking(true)
    try {
      const ok = await linkDeck(user.uid, code)
      setProblem(ok ? null : WRONG)
      if (ok) setCode('')
    } catch {
      setProblem(OFFLINE)
    } finally {
      setLinking(false)
    }
  }
  function save(change) {
    setProblem(null)
    change.catch(() => setProblem(OFFLINE))
  }

  // While linking, Firebase already shows the link here that its rules may yet refuse.
  const linked = !!link && !linking
  return (
    <section style={s.card} aria-label="Stream Deck">
      <h2 style={s.title}>Stream Deck</h2>
      {linked && (
        <>
          <AdminBadge style={s.linked}>✓ Linked</AdminBadge>
          <span style={s.since}>since {dayOf(link.decks)}</span>
          <label style={s.names}>
            <input
              type="checkbox"
              style={s.tick}
              checked={link.names}
              onChange={(e) => save(setNamesOnKeys(user.uid, e.target.checked))}
            />
            First names on keys
          </label>
          <button
            type="button"
            className="btn-ghost-outline"
            style={s.unlink}
            onClick={() => save(unlinkDecks(user.uid, link.decks))}
          >
            Unlink
          </button>
        </>
      )}
      {!linked && link !== undefined && (
        <form style={s.form} onSubmit={submit}>
          <label htmlFor="deck-code">Code on your deck</label>
          <input
            id="deck-code"
            value={code}
            onChange={(e) => {
              setCode(tidy(e.target.value))
              setProblem(null)
            }}
            placeholder="XXXX-XXXX"
            autoComplete="off"
            spellCheck={false}
            required
            aria-invalid={problem === WRONG}
          />
          <button type="submit" className="btn-primary" style={s.link} disabled={linking}>
            {linking ? 'Linking…' : 'Link'}
          </button>
        </form>
      )}
      {problem && (
        <p role="alert" style={s.problem}>
          {problem}
        </p>
      )}
    </section>
  )
}

const dayOf = (decks) =>
  new Date(Math.max(...Object.values(decks).map((deck) => deck.pairedAt))).toLocaleDateString(
    'en-GB',
    { day: 'numeric', month: 'short' }
  )

const s = {
  card: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '10px 14px',
    minHeight: 68,
    padding: '14px 18px',
    background: 'var(--ui-surface)',
    border: '1px solid var(--ui-border-neutral)',
    borderRadius: 'var(--ui-radius)',
    boxShadow: 'var(--ui-shadow-soft)',
    fontFamily: 'var(--font-body)',
    fontSize: '0.9rem',
    color: 'var(--colour-text)',
  },
  title: { margin: '0 20px 0 0', fontFamily: 'var(--font-title)', fontSize: '1.1rem' },
  form: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px 14px' },
  link: { padding: '8px 30px', fontSize: '0.9rem' },
  linked: { padding: '4px 12px', background: '#dcfce7', color: '#15803d', fontSize: '0.82rem' },
  since: { color: '#6b7280', fontSize: '0.85rem' },
  names: { display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto', cursor: 'pointer' },
  tick: { width: 16, height: 16, margin: 0, accentColor: 'var(--colour-primary)' },
  unlink: { padding: '6px 16px', fontSize: '0.85rem' },
  problem: { margin: 0, color: '#dc2626', fontSize: '0.85rem' },
}
