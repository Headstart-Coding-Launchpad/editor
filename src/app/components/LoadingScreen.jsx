import React, { useEffect, useState } from 'react'
import Logo from '../../shared/brand/Logo'

const SLOW_AFTER_MS = 10000

export default function LoadingScreen({ message, compact = false }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div
      className={compact ? 'hsc-loading hsc-loading--compact' : 'sv-centre-screen hsc-loading'}
      role="status"
      aria-live="polite"
    >
      {!compact && <Logo tone="light" height={44} className="hsc-loading__logo" />}
      <div className="hsc-loading__spinner" aria-hidden="true">
        <span />
        <span />
      </div>
      <p className="hsc-loading__message">{message}</p>
      {slow && (
        <>
          <p className="hsc-loading__message">This is taking a while.</p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </>
      )}
    </div>
  )
}
