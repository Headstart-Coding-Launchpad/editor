// A workspace may hold its last edits back for a moment (Scratch debounces them). Whoever is
// about to read that work calls flushPendingWork() first, so it is reported now.
const flushers = new Set()

export function onFlushPendingWork(flush) {
  flushers.add(flush)
  return () => flushers.delete(flush)
}

export function flushPendingWork() {
  for (const flush of flushers) flush()
}
