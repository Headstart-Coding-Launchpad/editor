// What a run owns while several scripts go at once.

// Every script holds the same variables object, so a load or a tutor's edit changes it in place.
export function replaceVariables(target, values) {
  for (const name of Object.keys(target)) delete target[name]
  Object.assign(target, values)
}

// Loops started by a broadcast or a clone outlive the script that started them.
export function detach(signal, scripts) {
  signal.detached = (signal.detached ?? 0) + 1
  scripts.catch((err) => signal.onError?.(err)).finally(() => (signal.detached -= 1))
}

// The signal for a run started by a click. Loops still going from the last run stay on theirs, so
// they are not stopped. Key scripts still running from an idle stage join the run: their blocks
// count, and their "before the run" positions stand.
export function startClickRun(previous, keySignals, createSignal) {
  let signal = previous
  if (previous && !previous.stopped && previous.detached > 0) previous.executedBlocks = new Set()
  else {
    if (previous) previous.stopped = true
    signal = createSignal()
  }
  const joining = [...keySignals].filter((key) => key.startedRun)
  for (const key of joining) {
    for (const type of key.executedBlocks) signal.executedBlocks.add(type)
    key.executedBlocks = signal.executedBlocks
  }
  return { signal, joinsKeyRun: joining.length > 0 }
}
