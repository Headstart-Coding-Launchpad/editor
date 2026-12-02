import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { quickNoteGroups } from '../../../shared/tutorQuickNotes'

// The tutor's ready messages (src/shared/tutorQuickNotes.js) as one button per group; a message
// is sent at once (onPick) to the tapped spot or selected code, so the items wait for one.
export default function QuickNoteMenus({ language, canSend, onPick }) {
  const [openLabel, setOpenLabel] = useState(null)
  const [pos, setPos] = useState(null)
  const buttonRefs = useRef({})
  const panelRef = useRef(null)
  const groups = quickNoteGroups(language)
  const open = groups.find((group) => group.label === openLabel)

  useEffect(() => {
    if (!openLabel) return undefined
    const onDown = (event) => {
      if (panelRef.current?.contains(event.target)) return
      if (buttonRefs.current[openLabel]?.contains(event.target)) return
      setOpenLabel(null)
    }
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpenLabel(null)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [openLabel])

  // Fixed to the viewport under its button (kept on screen), so the bar's scroll box never clips it.
  useLayoutEffect(() => {
    const button = buttonRefs.current[openLabel]?.getBoundingClientRect()
    if (!button) {
      setPos(null)
      return
    }
    const width = panelRef.current?.offsetWidth ?? 0
    const viewW = window.innerWidth || 1366
    setPos({ top: button.bottom + 4, left: Math.max(8, Math.min(button.left, viewW - width - 8)) })
  }, [openLabel])

  return (
    <div style={s.row} role="group" aria-label="Ready messages">
      {groups.map((group) => (
        <button
          key={group.label}
          ref={(node) => (buttonRefs.current[group.label] = node)}
          type="button"
          className={openLabel === group.label ? 'btn-primary' : 'btn-ghost-outline'}
          style={s.chip}
          aria-label={group.label}
          aria-haspopup="menu"
          aria-expanded={openLabel === group.label}
          onClick={() => setOpenLabel((label) => (label === group.label ? null : group.label))}
        >
          <span aria-hidden="true">
            {group.icon} <span className="quick-note-long">{group.label}</span>
            {group.short && <span className="quick-note-short">{group.short}</span>}
            <span className="quick-note-caret"> ▾</span>
          </span>
        </button>
      ))}
      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={open.label}
          className="ui-popover"
          style={{ ...s.menu, ...(pos ?? { visibility: 'hidden' }) }}
        >
          {!canSend && <div style={s.hint}>Tap a spot or drag across the code first</div>}
          {open.notes.map((note) => (
            <button
              key={note.words}
              type="button"
              role="menuitem"
              className="quick-note-item"
              style={s.item}
              disabled={!canSend}
              onClick={() => {
                setOpenLabel(null)
                onPick(note)
              }}
            >
              <span aria-hidden="true">{note.emoji}</span> {note.words}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const s = {
  row: { display: 'flex', alignItems: 'center', gap: 6 },
  chip: { fontSize: 11.5, padding: '4px 6px', whiteSpace: 'nowrap' },
  menu: {
    position: 'fixed',
    zIndex: 1000,
    display: 'flex',
    flexDirection: 'column',
    minWidth: 220,
    padding: 6,
  },
  hint: { fontSize: 12, color: '#64748b', padding: '4px 8px 6px' },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
    padding: '6px 10px',
    border: 'none',
    borderRadius: 6,
    background: 'transparent',
    color: '#4c1d95',
    font: '600 13px var(--font-body)',
    textAlign: 'left',
  },
}
