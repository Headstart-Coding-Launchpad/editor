import React from 'react'
import { CalmEnlargeButton, CalmRunButton, CalmStopButton } from './CalmStage.jsx'

/**
 * The calm Scratch screen's Blocks button (ScratchWorkspace): the only control that opens or
 * closes the block palette. A tap on the stage, the script or a dropped block never closes it.
 * While the palette is closed it carries `data-highlight-reveal="category"`, so a tutor's or a
 * task's category highlight pulses this button (src/shared/controlHighlight.js).
 */
export function CalmPaletteToggle({ open, onToggle, highlighted = false }) {
  return (
    <button
      type="button"
      data-testid="scratch-palette-toggle"
      className={highlighted ? 'pane-highlight-pulse' : undefined}
      aria-expanded={open}
      data-highlight-reveal={open ? undefined : 'category'}
      title={open ? 'Close the blocks palette' : 'Open the blocks palette'}
      onClick={onToggle}
      style={{ ...s.toggle, ...(open ? s.toggleOpen : null) }}
    >
      <span aria-hidden="true" style={s.icon}>
        🧱
      </span>
      Blocks
    </button>
  )
}

/**
 * The phone layout (ScratchWorkspace `phoneLayout`, an upright phone): one big Run and Stop above
 * the Blocks/Stage tabs, so Run is in view on the Blocks tab too. Sticky at the top of the
 * workspace.
 */
export function PhoneRunBar({ onRun, onStop }) {
  return (
    <div style={s.runBar}>
      <CalmRunButton onRun={onRun} big />
      <CalmStopButton onStop={onStop} big />
    </div>
  )
}

/** The phone layout's row under the stage: Reset Stage and Enlarge as quiet text buttons. */
export function PhoneStageRow({ onResetStage, onEnlarge, children = null }) {
  return (
    <div style={s.stageRow}>
      <button
        type="button"
        style={s.quiet}
        onClick={onResetStage}
        title="Reset the stage: put sprites back where they started"
      >
        <span aria-hidden="true">↺</span> Reset Stage
      </button>
      <CalmEnlargeButton onEnlarge={onEnlarge} quiet />
      {children}
    </div>
  )
}

const s = {
  runBar: {
    position: 'sticky',
    top: 0,
    zIndex: 2,
    display: 'flex',
    gap: 8,
    alignItems: 'stretch',
    flexShrink: 0,
    paddingBottom: 6,
  },
  stageRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  quiet: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    padding: '6px 10px',
    border: 'none',
    background: 'transparent',
    color: '#5b21b6',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: 15,
    cursor: 'pointer',
  },
  toggle: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    padding: '6px 16px',
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: '#c4b5fd',
    background: '#fff',
    color: '#5b21b6',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: 15,
    cursor: 'pointer',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  toggleOpen: {
    background: '#ede9fe',
    borderColor: '#8b5cf6',
    boxShadow: 'inset 0 0 0 1px #8b5cf6',
  },
  icon: { fontSize: 17, lineHeight: 1 },
}
