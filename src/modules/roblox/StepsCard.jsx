import { buildPanelSteps } from '../../shared/roblox/lesson'
import { isHttpsUrl } from '../../shared/quizPictureOptions'

// A Roblox task as a card: the same words the LaunchPad panel shows in Studio (buildPanelSteps),
// plus the pictures the panel cannot show. Read-only for everyone: the child does the steps in
// Roblox Studio, on another window. The hint button only opens the hints (✋ Help tells the tutor).
// `tutor` opens the hints and says where the work is, with what the children in the panel have
// ticked beside each step: `ticks` for one child, `counts` ({ ticked: [5, 3, 1], of: 6 }) for all.
// `bare` leaves off the title bar and the frame, inside the tutor's centre card.
export default function StepsCard({
  task,
  tutor = false,
  showTitle = true,
  bare = false,
  ticks,
  counts,
}) {
  const title = showTitle ? task?.title : null
  const { explainer, steps, checkIt, stuck } = buildPanelSteps(task)
  const picture = (src, alt) => isHttpsUrl(src) && <img src={src} alt={alt} style={s.image} />
  const hints = stuck?.map((hint, index) => <li key={index}>{hint}</li>)
  return (
    <section
      style={bare ? null : s.card}
      aria-label="Steps to do in Roblox Studio"
      data-testid="roblox-steps"
    >
      {!bare && (
        <header style={s.header}>
          <span style={s.heading}>{title || 'Do this in Roblox Studio'}</span>
          {title && <span style={s.pill}>Roblox Studio</span>}
        </header>
      )}
      <div style={s.body}>
        {tutor && <p style={s.quiet}>What the student sees, in Roblox Studio</p>}
        {showTitle && explainer && <p style={s.text}>{explainer}</p>}
        {picture(task?.image, task?.title ?? '')}
        <ol style={s.steps}>
          {steps.map((step, index) => (
            <li key={index} style={s.step}>
              <span style={s.number} aria-hidden="true">
                {index + 1}
              </span>
              <div style={s.stepBody}>
                <span>{step.text}</span>
                {step.code && <pre style={s.code}>{step.code}</pre>}
                {picture(task.steps[index].image, step.text)}
              </div>
              {ticks?.[index] && <span style={s.ticked}>✓ Ticked</span>}
              {counts && (
                <span style={s.quiet}>
                  {counts.ticked[index]} of {counts.of} ticked
                </span>
              )}
            </li>
          ))}
        </ol>
        {checkIt && (
          <p style={s.text}>
            <strong>Check it: {checkIt}</strong>
          </p>
        )}
        {hints && (
          <details style={s.stuck} open={tutor}>
            <summary style={s.summary}>{tutor ? 'If they are stuck' : 'Stuck? See a hint'}</summary>
            <ul style={s.hints}>{hints}</ul>
          </details>
        )}
        {tutor && (
          <p style={s.quiet}>
            Their work is in Roblox Studio.{' '}
            {!ticks && 'Open a student who is in the panel to see their scripts. '}
            {task?.check
              ? '“Passed” means the panel checked it. Ticks are the child’s own word.'
              : 'Ticks and “Says done” are the child’s own word.'}
          </p>
        )}
      </div>
    </section>
  )
}

const s = {
  card: {
    border: '1px solid var(--ui-border)',
    borderRadius: 'var(--radius-card)',
    background: '#ffffff',
    overflow: 'hidden',
    flexShrink: 0,
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: '10px 16px',
    background: 'var(--colour-primary)',
    color: 'var(--colour-text-on-primary)',
  },
  heading: { fontFamily: 'var(--font-title)', fontWeight: 700, fontSize: '1.05rem' },
  pill: {
    flexShrink: 0,
    padding: '4px 14px',
    borderRadius: 999,
    background: '#ffffff',
    color: 'var(--colour-primary)',
    fontWeight: 700,
    fontSize: '0.85rem',
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
    padding: 18,
    fontSize: '1.05rem',
    lineHeight: 1.45,
  },
  text: { margin: 0 },
  quiet: { margin: 0, fontSize: '0.85rem', color: 'var(--colour-muted)' },
  ticked: { fontSize: '0.85rem', fontWeight: 700, color: 'var(--colour-success-text)' },
  steps: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  step: { display: 'flex', gap: 12, alignItems: 'flex-start' },
  number: {
    flexShrink: 0,
    width: 28,
    height: 28,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    background: 'var(--colour-primary)',
    color: '#ffffff',
    fontWeight: 700,
    fontSize: '0.9rem',
  },
  stepBody: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 },
  // Typed by hand, as in the panel, so it cannot be selected.
  code: {
    margin: 0,
    padding: '10px 14px',
    borderRadius: 8,
    background: '#1f2430',
    color: '#a7f3c0',
    fontFamily: 'var(--font-code)',
    fontSize: '0.95rem',
    overflowX: 'auto',
    userSelect: 'none',
    tabSize: 4,
  },
  image: { maxWidth: '100%', maxHeight: 260, objectFit: 'contain', alignSelf: 'flex-start' },
  stuck: { borderTop: '1px solid var(--ui-border)' },
  summary: {
    minHeight: 'var(--target-min)',
    lineHeight: 'var(--target-min)',
    cursor: 'pointer',
    fontWeight: 700,
    color: 'var(--colour-primary)',
  },
  hints: { margin: 0, paddingLeft: 22 },
}
