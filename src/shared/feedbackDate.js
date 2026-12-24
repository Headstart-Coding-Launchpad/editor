// A feedback item's `submittedAt` as milliseconds, or null when there is no readable date.
// The app and CLI write Date.now(); Timestamps and date strings are read too.
export function feedbackMillis(value) {
  const seconds = value?.seconds ?? value?._seconds
  const millis =
    typeof value === 'string'
      ? Date.parse(value)
      : (value?.toMillis?.() ?? (seconds != null ? seconds * 1000 : value))
  return Number.isFinite(millis) ? millis : null
}

export function formatFeedbackDate(value) {
  const millis = feedbackMillis(value)
  return millis == null ? 'No date' : new Date(millis).toLocaleString()
}

export function newestFeedbackFirst(a, b) {
  return (feedbackMillis(b.submittedAt) ?? 0) - (feedbackMillis(a.submittedAt) ?? 0)
}
