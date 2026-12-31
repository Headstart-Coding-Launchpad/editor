// The class code for the LaunchPad panel in Roblox Studio (useRobloxClass): big before Start and in
// the presentation window, a chip in the top row while the class runs. Tutor's screens only.

const spaced = (code) => code.split('').join(' ')

function NoCode({ onRetry }) {
  return (
    <span role="alert">
      No class code. Students on the website can still join.{' '}
      <button type="button" className="btn-ghost-outline" onClick={onRetry}>
        Try again
      </button>
    </span>
  )
}

export function ClassCodeChip({ code, failed = false, onRetry }) {
  if (!code && !failed) return null
  return (
    <span
      style={s.chip}
      data-testid="class-code-chip"
      title="Type this in the panel in Roblox Studio"
    >
      Code{' '}
      {code ? (
        <strong style={s.chipCode}>{spaced(code)}</strong>
      ) : (
        <button type="button" className="btn-ghost-outline" style={s.chipRetry} onClick={onRetry}>
          Try again
        </button>
      )}
    </span>
  )
}

/** `names`: who has joined so far (the tutor's own page only, not the presentation window). */
export function ClassCodeCard({ code, failed = false, onRetry, names = null, fullPage = false }) {
  return (
    <section
      style={fullPage ? { ...s.card, ...s.fullPage } : s.card}
      aria-label="Class code"
      data-testid="class-code-card"
    >
      <p style={s.lead}>
        {names ? 'Read this out, or show it with Present' : 'Type this code in Roblox Studio'}
      </p>
      {code ? (
        <div style={s.tiles} role="img" aria-label={`Class code ${spaced(code)}`}>
          {code.split('').map((letter, index) => (
            <span key={index} style={s.tile}>
              {letter}
            </span>
          ))}
        </div>
      ) : failed ? (
        <NoCode onRetry={onRetry} />
      ) : (
        <p style={s.quiet}>Making a code…</p>
      )}
      {names && (
        <>
          <p style={s.names}>
            {names.length ? `Joined: ${names.join(', ')}` : 'No one has joined yet'}
          </p>
          <p style={s.quiet}>A new code every class. It stops working at End Session.</p>
        </>
      )}
    </section>
  )
}

const s = {
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 10,
    height: 36,
    padding: '0 16px',
    borderRadius: 8,
    background: '#ffffff',
    color: 'var(--colour-muted)',
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.85rem',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  chipCode: {
    fontFamily: 'var(--font-title)',
    fontSize: '1.2rem',
    color: 'var(--colour-primary)',
  },
  chipRetry: { padding: '2px 10px' },
  card: {
    flexShrink: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 14,
    padding: '28px 20px 22px',
    border: '1px solid var(--ui-border)',
    borderRadius: 'var(--radius-card)',
    background: '#ffffff',
    textAlign: 'center',
  },
  fullPage: { minHeight: 'calc(100vh / 1.5)', justifyContent: 'center', border: 'none', zoom: 1.5 },
  lead: { margin: 0, fontWeight: 700, fontSize: '1.15rem', color: 'var(--colour-muted)' },
  tiles: { display: 'flex', gap: 12 },
  tile: {
    width: 'clamp(64px, 12vw, 104px)',
    height: 'clamp(72px, 13vw, 116px)',
    display: 'grid',
    placeItems: 'center',
    borderRadius: 14,
    border: '3px solid var(--colour-primary)',
    background: '#f3eeff',
    color: 'var(--colour-primary)',
    fontFamily: 'var(--font-title)',
    fontWeight: 800,
    fontSize: 'clamp(2.4rem, 7vw, 4.2rem)',
    lineHeight: 1,
  },
  names: { margin: 0, fontSize: '1rem' },
  quiet: { margin: 0, fontSize: '0.88rem', color: 'var(--colour-muted)' },
}
