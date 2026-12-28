// What scripts running together share, and the registry of every running script.

// Every script holds the same variables object, so a load or a tutor's edit changes it in place.
export function replaceVariables(target, values) {
  for (const name of Object.keys(target)) delete target[name]
  Object.assign(target, values)
}

// As in Scratch, starting a script that is already running restarts it: the old thread stops,
// and with it the receivers it was waiting for (its children). `onRestart` runs when that
// happens, to take down what the old one left on screen.
export function createThreads(onRestart) {
  const live = new Map() // key (sprite and hat) → thread
  let cloneSeq = 0
  return {
    onRestart,
    clones: new Map(),
    deletedClones: new Set(),
    nextCloneSeq: () => ++cloneSeq,
    start(key, parent, body) {
      const old = live.get(key)
      if (old) old.stopped = true
      // A script that restarts one of its own parents takes that one's place.
      for (let up = parent; up; up = up.parent) if (up === old) parent = old.parent
      const thread = { stopped: false, parent }
      live.set(key, thread)
      if (old) onRestart?.()
      return body(thread).finally(() => live.get(key) === thread && live.delete(key))
    },
    stopAll() {
      for (const thread of live.values()) thread.stopped = true
      live.clear()
    },
  }
}

export const isStopped = (thread) => !!thread && (thread.stopped || isStopped(thread.parent))

function follow(signal, name, holder, key) {
  Object.defineProperty(signal, name, {
    enumerable: true,
    get: () => holder[key],
    set: (value) => {
      holder[key] = value
    },
  })
}

// Every run's signal reads the stage as it is now, and shares the registry and the clones, so a
// loop still going from an earlier run is not left looking at old values.
export function shareStage(signal, threads, input, backdropRef) {
  signal.threads = threads
  signal.clones = threads.clones
  signal.deletedClones = threads.deletedClones
  signal.keysPressed = input.keysPressed
  for (const name of ['mouseDown', 'mouseX', 'mouseY']) follow(signal, name, input, name)
  follow(signal, 'backdrop', backdropRef, 'current')
}

// Draws the clones a run makes, moves and deletes.
export function drawClones(signal, clonesRef, setClones) {
  const commit = (next) => setClones((clonesRef.current = next))
  signal.onCloneCreated = (clone) => commit({ ...clonesRef.current, [clone.id]: clone })
  signal.onCloneUpdated = (id, state) => {
    const clone = clonesRef.current[id]
    if (clone) commit({ ...clonesRef.current, [id]: { ...clone, state } })
  }
  signal.onCloneDeleted = (id) => {
    signal.threads.onRestart?.() // drops its question
    if (!clonesRef.current[id]) return
    const next = { ...clonesRef.current }
    delete next[id]
    commit(next)
  }
}

// One object per sprite for all scripts, so none writes back a stale position over another's.
// Brought up to date first with anything moved by hand.
export function liveState(states, id, latest) {
  if (!latest) return latest
  const live = Object.assign(states.get(id) ?? latest, latest)
  states.set(id, live)
  return live
}

// A key script still running from an idle stage becomes part of the run starting now: the run
// waits for it, its blocks count, and it is not judged by itself. Returns its scripts.
export function joinRun(run, key) {
  key.startedRun = false
  key.run = run
  for (const type of key.executedBlocks) run.executedBlocks.add(type)
  key.executedBlocks = run.executedBlocks
  return key.done
}
