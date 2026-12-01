import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { onFlushPendingWork } from '../../shared/flushPendingWork.js'

/**
 * Saves the last second of Scratch edits, which would otherwise still be waiting on the debounce:
 * when the page is hidden or closing, when their reader asks (flushPendingWork), and as a broadcast
 * starts (`readOnly` with no save callback: a layout effect, so it runs before the broadcast's
 * blocks load over the child's).
 */
export function useFlushPendingSave({
  readOnly,
  onStateChange,
  onStateChangeRef,
  pendingSyncRef,
  syncTimerRef,
  emit,
}) {
  const ownSaveRef = useRef(onStateChange) // the last callback this workspace saved through
  if (onStateChange) ownSaveRef.current = onStateChange
  const flush = useCallback(() => {
    if (!pendingSyncRef.current) return
    clearTimeout(syncTimerRef.current)
    emit()
  }, [pendingSyncRef, syncTimerRef, emit])
  useEffect(() => {
    const onHidden = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHidden)
    const stopListening = onFlushPendingWork(flush)
    return () => {
      stopListening()
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [flush])
  useLayoutEffect(() => {
    if (!readOnly || onStateChangeRef.current) return
    onStateChangeRef.current = ownSaveRef.current
    flush()
    onStateChangeRef.current = undefined
  }, [readOnly, onStateChangeRef, flush])
}
