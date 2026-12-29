import React from 'react'

export function CollapseTabButton({
  onClick,
  direction = 'right',
  title = 'Collapse panel',
  ariaLabel = title,
  style,
  highlighted = false,
}) {
  return (
    <button
      type="button"
      className={highlighted ? 'pane-highlight-pulse' : undefined}
      style={{ ...s.tabButton, ...style }}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
    >
      {direction === 'left' ? '<' : direction === 'up' ? '^' : direction === 'down' ? 'v' : '>'}
    </button>
  )
}

export function CollapsedPanelRail({
  onClick,
  label = 'Panel',
  direction = 'left',
  orientation = 'vertical',
  title = `Show ${label}`,
  ariaLabel = title,
  style,
  highlighted = false,
  // Something waiting inside the folded panel (an emoji in a filled circle); say it in `ariaLabel`.
  mark = null,
}) {
  const chevron =
    direction === 'left' ? '<' : direction === 'up' ? '^' : direction === 'down' ? 'v' : '>'
  return (
    <button
      type="button"
      className={highlighted ? 'pane-highlight-pulse' : undefined}
      style={{ ...(orientation === 'horizontal' ? s.railHorizontal : s.rail), ...style }}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
    >
      <span style={s.railChevron}>{chevron}</span>
      {mark && (
        <span className="motion-pop-in" style={s.railMark} aria-hidden="true">
          {mark}
        </span>
      )}
      <span style={orientation === 'horizontal' ? s.railLabelHorizontal : s.railLabel}>
        {label}
      </span>
    </button>
  )
}

export function AnimatedPanelShell({ animate = false, children }) {
  if (!animate) return children

  return (
    <div className="preview-slide-open" style={s.panelShell}>
      {children}
    </div>
  )
}

const s = {
  tabButton: {
    width: 34,
    alignSelf: 'stretch',
    border: 0,
    borderRadius: 6,
    background: 'transparent',
    color: '#6b5b7d',
    cursor: 'pointer',
    fontSize: 18,
    lineHeight: 1,
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    boxShadow: 'none',
  },
  // Tinted with a purple edge, not plain white: a folded panel (e.g. OUTPUT before the first
  // Run) was easy to miss as a blank strip.
  rail: {
    width: '100%',
    height: '100%',
    border: '1.5px solid var(--ui-border-strong)',
    borderRadius: 8,
    background: 'var(--ui-surface-tint)',
    color: 'var(--colour-primary)',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '10px 0',
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
  },
  railChevron: {
    fontSize: 24,
    lineHeight: 1,
  },
  // The tutor hint's blue (CheckFeedbackBanner's 💡).
  railMark: {
    width: 32,
    height: 32,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '50%',
    background: '#1e40af',
    boxShadow: '0 0 0 3px #bfdbfe',
    fontSize: 18,
    lineHeight: 1,
  },
  railLabel: {
    writingMode: 'vertical-rl',
    transform: 'rotate(180deg)',
    fontSize: '0.85rem',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  },
  railHorizontal: {
    width: '100%',
    height: 'auto',
    border: '1.5px solid var(--ui-border-strong)',
    borderRadius: 8,
    background: 'var(--ui-surface-tint)',
    color: 'var(--colour-primary)',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '10px 12px',
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
  },
  railLabelHorizontal: {
    fontSize: '0.78rem',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  },
  panelShell: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
  },
}
