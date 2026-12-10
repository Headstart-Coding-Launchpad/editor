import React, { useEffect, useRef, useState } from 'react'

// The 📹 video call popover, opened from Class tools (ClassToolsMenu): set, change or clear the
// session's call link, and Send to all once one is saved.
export default function VideoCallControl({
  session,
  onUpdateVideoCallLink,
  onBroadcastVideoCallLink,
  open,
  onClose,
}) {
  const [value, setValue] = useState(session?.videoCallLink ?? '')
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [sent, setSent] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setValue(session?.videoCallLink ?? '')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    function onDown(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) onClose()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, onClose])

  // "Send to all" has no confirm step; it flips to "Sent" briefly so the click registers.
  useEffect(() => {
    if (!sent) return
    const t = setTimeout(() => setSent(false), 2000)
    return () => clearTimeout(t)
  }, [sent])

  async function handleBroadcast() {
    try {
      await onBroadcastVideoCallLink()
      setSent(true)
    } catch (err) {
      console.warn('Failed to send the video call to everyone:', err)
    }
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      await onUpdateVideoCallLink(value)
      onClose()
    } catch (err) {
      setError(err.message || 'Could not save that link.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div ref={wrapRef} className="video-call">
      {open && (
        <div className="ui-popover video-call__panel">
          <label className="video-call__label">
            Video call link
            <input
              className="video-call__input"
              type="url"
              autoFocus
              placeholder="https://zoom.us/j/…"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          {error && <span className="video-call__error">{error}</span>}
          <div className="video-call__actions">
            {session.videoCallLink && (
              <button className="video-call__item" disabled={saving} onClick={() => setValue('')}>
                Clear
              </button>
            )}
            <button
              className="video-call__item video-call__save"
              disabled={saving}
              onClick={handleSave}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
          {/* Pops the saved link up for every student, including the waiting room and name
              screen. */}
          {session.videoCallLink && onBroadcastVideoCallLink && session.state !== 'ended' && (
            <button
              className="video-call__item"
              onClick={handleBroadcast}
              disabled={sent}
              title="Pop up the video call link for every student, including the waiting room and name screen"
            >
              {sent ? '✓ Sent' : '📹 Send to all'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
