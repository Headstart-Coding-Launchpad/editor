import React, { useState } from 'react'

// The Student View's Tools menu (sketch OK'd 17 Dec 2026): up to six plain actions
// ({ key, icon, label, onClick, disabled?, title?, tone? }), then More, which unfolds every other
// tool below them in StudentModal's columns of headed sections ({ key, heading?, region?, body }).
export default function ToolsMenu({ actions, columns, headingStyles }) {
  const [more, setMore] = useState(actions.length === 0)
  return (
    <>
      {actions.length > 0 && (
        <div style={s.list} data-testid="student-modal-quick-tools">
          {actions.map((action) => (
            <button
              key={action.key}
              type="button"
              style={action.tone === 'pass' ? s.pass : s.item}
              disabled={action.disabled}
              title={action.title}
              onClick={action.onClick}
            >
              <span aria-hidden="true" style={s.icon}>
                {action.icon}
              </span>
              {action.label}
            </button>
          ))}
          {columns.length > 0 && (
            <button
              type="button"
              style={s.more}
              aria-label="More tools"
              aria-expanded={more}
              onClick={() => setMore((open) => !open)}
            >
              More <span aria-hidden="true">{more ? '▾' : '▸'}</span>
            </button>
          )}
        </div>
      )}
      {more && columns.length > 0 && (
        <div
          style={{ ...s.grid, gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
          data-testid="student-modal-tools"
        >
          {columns.map((column, c) => (
            <div key={c} style={s.column}>
              {column.map((section, i) => {
                const heading = section.heading && (
                  <div style={i === 0 ? headingStyles.first : headingStyles.next}>
                    {section.heading}
                  </div>
                )
                return section.region ? (
                  <section key={section.key} aria-label={section.region} style={s.column}>
                    {heading}
                    {section.body}
                  </section>
                ) : (
                  <React.Fragment key={section.key}>
                    {heading}
                    {section.body}
                  </React.Fragment>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

const item = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  minHeight: 38,
  padding: '0 12px',
  border: 'none',
  borderRadius: 8,
  background: '#f3edff',
  color: '#4c1d95',
  fontFamily: 'var(--font-body)',
  fontWeight: 600,
  fontSize: 15,
  textAlign: 'left',
  cursor: 'pointer',
}

const s = {
  list: { display: 'flex', flexDirection: 'column', gap: 4, width: 280, maxWidth: '100%' },
  item,
  pass: { ...item, background: '#e6f9ec', color: 'var(--colour-success-text)' },
  icon: { width: 20, textAlign: 'center', flexShrink: 0 },
  more: { ...item, marginTop: 4, background: '#fff', border: '1px dashed #c4b5fd' },
  grid: {
    display: 'grid',
    gap: 12,
    marginTop: 10,
    width: 'min(796px, calc(100vw - 72px))',
    color: 'var(--colour-text)',
  },
  column: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
}
