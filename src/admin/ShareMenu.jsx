// Admin > Lessons: a lesson's Share Links button and its panel of join / solo links (moved out
// of LessonPanel.jsx unchanged).
import React, { useLayoutEffect, useRef, useState } from 'react'
import { getLessonLinks } from '../shared/lessonLinks'
import { useAuth } from '../auth/useAuth'

export default function ShareMenu({
  lessonId,
  open,
  copiedLink,
  onToggle,
  onClose,
  onCopy,
  buttonStyle,
}) {
  // The tutor's handle: their join link carries it so students land in their own live class.
  const tutorHandle = useAuth()?.handle ?? ''
  const buttonRef = useRef(null)
  const panelRef = useRef(null)
  const [panelPosition, setPanelPosition] = useState(null)

  useLayoutEffect(() => {
    if (!open) {
      setPanelPosition(null)
      return undefined
    }

    function updatePanelPosition() {
      const button = buttonRef.current
      if (!button) return

      const rect = button.getBoundingClientRect()
      const margin = 12
      const gap = 8
      const panelWidth = panelRef.current?.offsetWidth || 360
      const panelHeight = panelRef.current?.offsetHeight || 0
      const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin)
      const left = Math.min(Math.max(margin, rect.right - panelWidth), maxLeft)
      const belowTop = rect.bottom + gap
      const top =
        panelHeight && belowTop + panelHeight > window.innerHeight - margin
          ? Math.max(margin, rect.top - panelHeight - gap)
          : belowTop

      setPanelPosition({ top, left })
    }

    updatePanelPosition()
    window.addEventListener('resize', updatePanelPosition)
    window.addEventListener('scroll', updatePanelPosition, true)
    return () => {
      window.removeEventListener('resize', updatePanelPosition)
      window.removeEventListener('scroll', updatePanelPosition, true)
    }
  }, [open])

  return (
    <div className="teacher-share" style={{ position: 'relative' }}>
      <button
        ref={buttonRef}
        className="btn-ghost-outline"
        style={buttonStyle}
        onClick={onToggle}
        aria-expanded={open}
      >
        Share Links
      </button>
      {open && (
        <>
          <div className="teacher-share__overlay" onClick={onClose} />
          <div
            ref={panelRef}
            className="teacher-share__panel"
            style={{
              position: 'fixed',
              top: panelPosition?.top ?? 0,
              left: panelPosition?.left ?? 0,
              right: 'auto',
              minWidth: 320,
              maxWidth: 'calc(100vw - 24px)',
              visibility: panelPosition ? 'visible' : 'hidden',
            }}
          >
            <span className="teacher-share__title">Share lesson links</span>
            {['join', 'solo'].map((type) => (
              <div key={type} className="teacher-share__row">
                <div className="teacher-share__info">
                  <span className="teacher-share__type">
                    {type === 'join' ? 'Lesson Link (live or solo)' : 'Solo-Only Link'}
                  </span>
                  <span className="teacher-share__url">
                    {getLessonLinks(lessonId, tutorHandle)[type]}
                  </span>
                </div>
                <button
                  className="btn-secondary teacher-share__copy-btn"
                  onClick={() => onCopy(lessonId, type)}
                >
                  {copiedLink?.id === lessonId && copiedLink?.type === type ? 'Copied!' : 'Copy'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
