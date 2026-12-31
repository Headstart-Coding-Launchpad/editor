import { useState } from 'react'
import { decodeFileKey } from '../../../shared/fileKeys'
import { highlightHtml } from '../../../shared/markdown'
import { splitHighlightedLines } from '../../../shared/markdown/codeLines.js'
// The scripts of a child in the Studio panel, as they type them (currentFiles, sent by the panel
// from the lesson's Studio folder only). It goes with the script they have open
// (currentActiveFile) until the tutor picks another tab; picking the open one follows them again.
const tabStyle = (shown) => (shown ? { ...s.tab, ...s.tabShown } : s.tab)
export default function PanelScripts({ student }) {
  const files = Object.entries(student.currentFiles ?? {}).map(([key, code]) => [
    decodeFileKey(key),
    String(code ?? ''),
  ])
  const names = files.map(([name]) => name)
  const active = student.currentActiveFile
  const open = names.includes(active) ? active : null
  const [picked, setPicked] = useState(null)
  // The last one they had open stays while they look at something else.
  const [last, setLast] = useState(open)
  if (open && open !== last) setLast(open)
  const shown = [picked, open, last].find((name) => names.includes(name)) ?? names[0]
  const code = files.find(([name]) => name === shown)?.[1] ?? ''
  // "Start Line › CountdownScript": the tab says the last part, unless two scripts share it.
  const short = (name) => {
    const end = name.split(' › ').at(-1)
    return names.filter((other) => other.split(' › ').at(-1) === end).length > 1 ? name : end
  }
  return (
    <section style={s.pane} aria-label={`${student.displayName}’s scripts`}>
      <div style={s.bar}>
        <div role="tablist" style={s.tabs}>
          {names.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={name === shown}
              aria-label={name === open ? `${short(name)}, open in Studio` : short(name)}
              title={name === open ? `${name}: open in Studio now` : name}
              style={tabStyle(name === shown)}
              onClick={() => setPicked(name === open ? null : name)}
            >
              {name === open && <span style={s.dot} />}
              {short(name)}
            </button>
          ))}
        </div>
        <span style={student.online ? s.live : s.quiet}>
          {student.online ? '● Live, before they check' : 'As they left it'}
        </span>
      </div>
      {active && !open && (
        <p style={s.note}>They have another script open, outside the lesson’s folder.</p>
      )}
      {shown == null ? (
        <p style={s.note}>No scripts in the lesson’s folder yet.</p>
      ) : (
        <pre role="tabpanel" aria-label={shown} tabIndex={0} style={s.code}>
          <code className="hljs md-code-lines__code" style={s.font}>
            {splitHighlightedLines(highlightHtml(code, 'lua')).map((row, index) => (
              <span
                key={index}
                className="md-code-lines__row"
                data-line={index + 1}
                dangerouslySetInnerHTML={{ __html: `${row}\n` }}
              />
            ))}
          </code>
        </pre>
      )}
    </section>
  )
}

const s = {
  pane: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    minHeight: 260,
    maxHeight: 'calc(100vh - 200px)',
    border: '1px solid var(--ui-border)',
    borderRadius: 'var(--radius-card)',
    background: '#fafafa',
    overflow: 'hidden',
  },
  bar: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: 10,
    padding: '6px 10px 0',
    background: '#ececf1',
    borderBottom: '1px solid var(--ui-border)',
  },
  tabs: { flex: 1, minWidth: 0, display: 'flex', gap: 4, overflowX: 'auto' },
  tab: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    padding: '8px 12px',
    border: 'none',
    borderRadius: '8px 8px 0 0',
    background: 'transparent',
    color: 'var(--colour-text)',
    fontFamily: 'var(--font-code)',
    fontSize: '0.85rem',
    cursor: 'pointer',
  },
  tabShown: { background: '#fafafa', color: 'var(--colour-primary)', fontWeight: 700 },
  dot: { width: 8, height: 8, borderRadius: '50%', background: 'var(--colour-success)' },
  live: {
    paddingBottom: 8,
    fontSize: '0.8rem',
    fontWeight: 700,
    color: 'var(--colour-success-text)',
    whiteSpace: 'nowrap',
  },
  quiet: { paddingBottom: 8, fontSize: '0.8rem', color: 'var(--colour-muted)' },
  note: { margin: 0, padding: '10px 14px', fontSize: '0.9rem', color: 'var(--colour-muted)' },
  code: { flex: 1, margin: 0, padding: '12px 4px', overflow: 'auto', lineHeight: 1.6, tabSize: 4 },
  font: { fontFamily: 'var(--font-code)', fontSize: '0.9rem', fontVariantLigatures: 'none' },
}
