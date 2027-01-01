import React, { useState } from 'react'
import { AdminSection } from '../AdminUi'
import { RELEASE_NOTES } from '../releaseNotes'
import historyText from './history.md?raw'
import latestText from './latest.md?raw'
import { parseNotes } from './parseNotes'

// Loaded only when the page opens (AdminPortal imports it lazily), notes included.
const LATEST = parseNotes(latestText).map(({ head: [version, when], items }) => ({
  title: `Version ${version}`,
  date: when,
  items: items.map(([tag, what, todo]) => ({ tag, what, todo })),
}))
const HISTORY = parseNotes(historyText).map(({ head: [date, title], items }) => ({
  title,
  date,
  items: items.map(([name, what, todo]) => ({ name, what, todo })),
}))

export default function WhatsNewPage() {
  const [onlyTodo, setOnlyTodo] = useState(false)

  function renderSections(sections) {
    return sections.map(({ title, date, items }) => {
      const shown = onlyTodo ? items.filter((item) => item.todo) : items
      if (!shown.length) return null
      return (
        <section key={`${date} ${title}`}>
          <h4 style={s.sectionTitle}>{title}</h4>
          <p style={s.date}>{date}</p>
          <ul style={s.card}>
            {shown.map(({ tag, name, what, todo }) => (
              <li key={`${name} ${what}`} style={s.item}>
                {name && <strong>{name}</strong>}
                <p style={s.what}>
                  {tag && <span style={s.tag}>{tag}</span>} {what}
                </p>
                {todo && (
                  <p style={s.todo}>
                    <b>You need to:</b> {todo}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )
    })
  }

  return (
    <AdminSection
      title="What's new in LaunchPad"
      subtitle="Newest first, back to May."
      style={s.page}
    >
      <label style={s.filter}>
        <input type="checkbox" checked={onlyTodo} onChange={(e) => setOnlyTodo(e.target.checked)} />
        Only show things I need to do
      </label>
      <h3 style={s.bigTitle}>Latest versions</h3>
      {renderSections(LATEST)}
      <h3 style={s.bigTitle}>The whole story, back to May</h3>
      {renderSections(HISTORY)}
      {!onlyTodo && (
        <p style={s.date}>
          Version milestones:{' '}
          {RELEASE_NOTES.map((r) => `v${r.version} ${r.title} (${r.date})`).join(', ')}
        </p>
      )}
      <p style={s.date}>
        Dates are when the work was written, so some went live a little later. Put together from the
        project history, not by testing each item. Many recent changes have not been tried on a real
        tablet or in a real class.
      </p>
    </AdminSection>
  )
}

const s = {
  page: { maxWidth: 760, margin: '0 auto', fontFamily: 'var(--font-body)', lineHeight: 1.5 },
  filter: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' },
  bigTitle: {
    margin: '12px 0 0',
    fontFamily: 'var(--font-title)',
    fontSize: '1.3rem',
    color: 'var(--colour-primary)',
  },
  sectionTitle: { margin: 0, fontFamily: 'var(--font-title)', fontSize: '1.05rem' },
  date: { margin: '0 0 6px', fontSize: '0.85rem', color: '#6b7280' },
  card: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 10,
  },
  item: { padding: '10px 16px', borderBottom: '1px solid #f3f4f6', fontSize: '0.92rem' },
  what: { margin: '2px 0 0', color: '#4b5563' },
  tag: {
    fontSize: '0.75rem',
    fontWeight: 700,
    color: 'var(--colour-primary)',
    border: '1px solid #e5e7eb',
    borderRadius: 4,
    padding: '1px 6px',
  },
  todo: { margin: '6px 0 0', background: '#fff4cc', borderRadius: 6, padding: '4px 10px' },
}
