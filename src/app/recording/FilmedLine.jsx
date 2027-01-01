// What the session report says about a class recorded with OBS (filmedTasks.js). Nothing at all
// for a class that was not.

const numbers = (list) => list.flatMap(({ number }) => number ?? []).join(', ')
const names = (list) => list.flatMap(({ title }) => title || []).join(' · ')

function slidesText(slides) {
  if (!slides.length) return ''
  if (numbers(slides)) return `slide ${numbers(slides)} ${names(slides)}`.trim()
  return `${slides.length} slide${slides.length === 1 ? '' : 's'}`
}

/** The line at the top: the tasks and slides with no video. */
export function FilmedLine({ filmed }) {
  if (!filmed) return null
  const { tasks, slides, unsure } = filmed
  const missing = tasks.length + slides.length > 0
  const after = [names(tasks), slidesText(slides)].filter(Boolean).join(' \u00a0|\u00a0 ')
  const check = unsure && <div>The link to OBS dropped, so check the video: this may be wrong.</div>
  return (
    <div data-testid="filmed-line" style={missing || unsure ? s.line : s.calm}>
      <span aria-hidden="true">🎥 </span>
      {missing ? (
        <>
          <b>Not filmed:{numbers(tasks) && ` task ${numbers(tasks)}`}</b> &nbsp;{after}
        </>
      ) : (
        'Every task was filmed'
      )}
      {check}
    </div>
  )
}

/** The mark under a task's name. `filmed` is undefined for a class that was not recorded. */
export function FilmedMark({ filmed }) {
  if (filmed === undefined) return null
  return (
    <div>
      <span style={{ ...s.mark, ...(filmed ? s.yes : s.no) }}>
        {filmed ? 'Filmed' : 'Not filmed'}
      </span>
    </div>
  )
}

const s = {
  line: {
    flexShrink: 0,
    padding: '8px 12px',
    border: '1px solid var(--colour-warning-edge)',
    background: 'var(--colour-warning-bg)',
    color: 'var(--colour-warning-text)',
    borderRadius: 8,
    fontFamily: 'var(--font-body)',
    fontSize: '0.88rem',
    fontWeight: 600,
  },
  calm: { flexShrink: 0, fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: '#6b7280' },
  mark: {
    display: 'inline-block',
    marginTop: 4,
    padding: '2px 8px',
    borderRadius: 12,
    fontSize: '0.72rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  yes: { background: '#dcfce7', color: '#15803d' },
  no: { background: 'var(--colour-warning-bg)', color: 'var(--colour-warning-text)' },
}
