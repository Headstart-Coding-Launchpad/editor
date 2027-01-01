import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatAppVersion, getAppBuildInfo } from '../shared/appVersion'

export default function AppVersionFooter({ buildInfo = getAppBuildInfo() }) {
  const [copied, setCopied] = useState(false)
  const label = formatAppVersion(buildInfo)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(label)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (err) {
      console.error('Copy version failed:', err)
    }
  }

  return (
    <footer style={s.footer}>
      <div style={s.bar}>
        <Link to="/admin/whats-new" style={s.link}>
          What's new
        </Link>
        <span>{label}</span>
        <button type="button" style={s.copyBtn} onClick={handleCopy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </footer>
  )
}

const s = {
  footer: {
    borderTop: '1px solid #e5e7eb',
    background: '#fff',
    padding: '8px 32px',
    flexShrink: 0,
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    color: '#6b7280',
  },
  bar: {
    maxWidth: 1100,
    margin: '0 auto',
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
  },
  link: { color: 'var(--colour-primary)', fontWeight: 600 },
  copyBtn: {
    background: 'none',
    border: '1px solid #e5e7eb',
    borderRadius: 4,
    padding: '1px 8px',
    color: 'inherit',
    font: 'inherit',
    cursor: 'pointer',
  },
}
