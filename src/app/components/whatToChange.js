// Helpers for the calm code screen's "What to change" box (WhatToChangeBox.jsx).

/** The folded box's preview: "+ " and the first added line of change rows ({ type, text }); with
 * `orChange`, the first changed line (no "+") when none is added (an idea that swaps a line). */
export function firstAddedLine(rows, orChange = false) {
  const shows = (item) => item?.type === 'add' || (orChange && item?.type === 'change')
  const row = (rows ?? []).find((item) => shows(item) && String(item.text).trim())
  return row ? `${row.type === 'add' ? '+ ' : ''}${String(row.text).trim()}` : ''
}

// The header action ("Show all the code"): a quiet link-style button, still 44px tall to tap.
export const whatToChangeLinkStyle = {
  flexShrink: 0,
  minHeight: 44,
  padding: '0 6px',
  border: 'none',
  background: 'transparent',
  color: '#1d4ed8',
  fontFamily: 'var(--font-body)',
  fontWeight: 600,
  fontSize: 14,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
}
