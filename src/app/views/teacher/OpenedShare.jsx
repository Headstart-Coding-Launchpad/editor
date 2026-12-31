import SharedWorkspaceViewer from '../../components/SharedWorkspaceViewer'

/**
 * The tutor's own read-only look at an approved share, or why it would not open. No
 * onCopyToMyEditor: a tutor has no editor of their own to copy into.
 */
export default function OpenedShare({ lesson, share, error, onClose, onDismissError }) {
  if (share)
    return (
      <div style={s.overlay}>
        <div style={s.modal}>
          <SharedWorkspaceViewer
            lesson={lesson}
            entry={share.entry}
            snapshot={share.snapshot}
            onClose={onClose}
          />
        </div>
      </div>
    )
  if (!error) return null
  return (
    <div style={s.toast} role="alert">
      {error}
      <button
        type="button"
        className="btn-ghost-outline"
        style={s.dismiss}
        onClick={onDismissError}
      >
        ✕
      </button>
    </div>
  )
}

const s = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.45)',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modal: {
    background: '#fff',
    borderRadius: 12,
    width: 'min(1100px, 92vw)',
    height: '85vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
  },
  toast: {
    position: 'fixed',
    right: 16,
    bottom: 16,
    zIndex: 1200,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 14px',
    borderRadius: 10,
    background: '#fff',
    border: '1px solid var(--colour-error, #dc2626)',
    boxShadow: '0 12px 32px rgba(0,0,0,0.22)',
    fontFamily: 'var(--font-body)',
    fontSize: 13,
  },
  dismiss: { fontSize: 12, padding: '2px 6px' },
}
