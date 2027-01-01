// What the session report says about a class recorded with OBS (filmedTasks.js). Nothing at all
// for a class that was not.

/** ["task 4, 6", "Join two words · Count to ten"], or each number by its name if some have none. */
function wordsFor(list, word) {
  const all = list.length > 0 && list.every(({ number }) => number)
  const name = ({ number, title }) => (all || !number ? title : `${word} ${number} ${title}`)
  return [
    all ? `${word} ${list.map(({ number }) => number).join(', ')}` : '',
    list.map(name).join(' · '),
  ]
}

/** The line at the top: the tasks and slides with no video. */
export function FilmedLine({ filmed }) {
  if (!filmed) return null
  const { tasks, slides, unsure, hasLesson } = filmed
  const missing = tasks.length + slides.length > 0
  const [numbers, names] = wordsFor(tasks, 'task')
  const after = [names, wordsFor(slides, 'slide').join(' ').trim()]
  return (
    <div data-testid="filmed-line" style={missing || unsure ? s.line : s.calm}>
      <span aria-hidden="true">🎥 </span>
      {missing ? (
        <>
          <b>Not filmed:{numbers && ` ${numbers}`}</b> &nbsp;
          {after.filter(Boolean).join(' \u00a0|\u00a0 ')}
        </>
      ) : (
        `Every task ${hasLesson ? '' : 'the class went to '}was filmed`
      )}
      {unsure && <div>The link to OBS dropped, so check the video: this may be wrong.</div>}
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
