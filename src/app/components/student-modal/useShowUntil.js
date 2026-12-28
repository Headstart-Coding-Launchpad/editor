import { useEffect, useState } from 'react'

/** True until `endsAt` (a time in ms, or null for never), re-rendering once when it passes. */
export function useShowUntil(endsAt) {
  const [, tick] = useState(0)
  useEffect(() => {
    const left = (endsAt ?? 0) - Date.now()
    if (left <= 0) return undefined
    const timer = setTimeout(() => tick((n) => n + 1), left + 50)
    return () => clearTimeout(timer)
  }, [endsAt])
  return endsAt != null && Date.now() < endsAt
}
