import React from 'react'
import Logo from '../../shared/brand/Logo'

export default function LoadingScreen({ message, compact = false }) {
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
    </div>
  )
}
