// One question box for every script, as in Scratch: questions are asked in turn, and one is
// dropped (its promise gives null) only when the script that asked it stops.
export function createAskQueue(onQuestion) {
  let queue = []

  function present() {
    queue[0]?.show?.()
    onQuestion(queue[0]?.question ?? null)
  }

  function drop(isGone) {
    const head = queue[0]
    const gone = queue.filter(isGone)
    queue = queue.filter((entry) => !gone.includes(entry))
    for (const entry of gone) {
      entry.hide?.()
      entry.resolve(null)
    }
    if (queue[0] !== head) present()
  }

  return {
    // `show` runs when the question reaches the box, `hide` if it is dropped.
    ask: (question, { isAlive = () => true, show, hide } = {}) =>
      new Promise((resolve) => {
        queue.push({ question, isAlive, show, hide, resolve })
        if (queue.length === 1) present()
      }),
    answer(value) {
      const head = queue.shift()
      if (!head) return
      present()
      head.resolve(value)
    },
    /** Drops the questions of scripts that have stopped. */
    prune: () => drop((entry) => !entry.isAlive()),
    clear: () => drop(() => true),
  }
}
