import Logo from '../../shared/brand/Logo'

// The purple card every entry screen shares (Head Start header, F logo, title, optional
// description, white body): LandingPage (join), LoginPage, ChoiceScreen, NameEntry,
// WaitingRoom, JoinSessionPrompt and LessonNotFound. Per-screen variation is props:
//   overlay    — over the lesson rather than a full page (JoinSessionPrompt)
//   pageStyle  — the full page's padding/scroll (LandingPage, LoginPage, ChoiceScreen, LessonNotFound)
//   cardStyle  — width/radius/shadow (LandingPage, LoginPage, ChoiceScreen, WaitingRoom, JoinSessionPrompt)
//   titleStyle — NameEntry's larger title
//   bodyStyle  — centred vs left-aligned body
//   cardClassName — ChoiceScreen passes null: no global .card class, so no 1px border
export default function EntryScreenCard({
  title,
  description,
  overlay = false,
  pageStyle,
  cardStyle,
  titleStyle,
  bodyStyle,
  cardClassName = 'card',
  children,
}) {
  return (
    <div
      style={overlay ? s.overlay : { ...s.page, ...pageStyle }}
      className={overlay ? undefined : 'entry-page'}
    >
      {/* entry-*: two columns on a landscape phone (index.css), not over a lesson (overlay). */}
      <div
        style={{ ...s.card, ...cardStyle }}
        className={[cardClassName, !overlay && 'entry-card'].filter(Boolean).join(' ') || undefined}
      >
        <div style={s.header} className="entry-card__header">
          <Logo height={34} />
          <h1 style={{ ...s.title, ...titleStyle }}>{title}</h1>
          {description && <p style={s.description}>{description}</p>}
        </div>
        <div style={{ ...s.body, ...bodyStyle }} className="entry-card__body">
          {children}
        </div>
      </div>
    </div>
  )
}

const s = {
  page: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    background: 'linear-gradient(135deg, #d3c0f9 0%, #b89df5 100%)',
  },
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  card: {
    width: 400,
    maxWidth: '100%',
    overflow: 'hidden',
    borderRadius: 18,
    boxShadow: '0 8px 30px rgba(98, 34, 204, 0.18), 0 4px 10px rgba(0, 0, 0, 0.06)',
  },
  header: {
    background: 'var(--colour-primary)',
    padding: '24px 28px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  title: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '1.4rem',
    color: '#fff',
    margin: 0,
  },
  description: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.95rem',
    lineHeight: 1.5,
    color: 'rgba(255, 255, 255, 0.86)',
    marginTop: 2,
  },
  body: {
    padding: '24px 28px 28px',
    background: '#fff',
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
}

// Body layout shared by the screens that centre their content.
export const centredBody = {
  padding: '28px',
  gap: 12,
  alignItems: 'center',
  textAlign: 'center',
}

// The quiet "no thanks" link under a primary action (NameEntry's solo link,
// JoinSessionPrompt's decline link).
export const ghostLink = {
  background: 'none',
  border: 'none',
  fontFamily: 'var(--font-body)',
  fontSize: '0.9rem',
  // Muted but readable (the old #9ca3af was under 3:1 on white).
  color: 'var(--colour-muted)',
  cursor: 'pointer',
  textDecoration: 'underline',
  padding: 0,
}
