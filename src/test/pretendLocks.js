/** The browser's own locks (navigator.locks), which jsdom has not got: in order, exclusive or shared. */
export function pretendLocks() {
  const queues = new Map()
  const next = (name) => {
    for (const turn of [...queues.get(name)]) {
      if (turn.held) continue
      const others = queues.get(name).filter((t) => t.held)
      if (others.some((t) => t.mode !== 'shared' || turn.mode !== 'shared')) return
      turn.held = true
      Promise.resolve(turn.work()).then((value) => {
        queues.get(name).splice(queues.get(name).indexOf(turn), 1)
        turn.resolve(value)
        next(name)
      })
    }
  }
  return {
    request: (name, { signal, mode }, work) =>
      new Promise((resolve, reject) => {
        const queue = queues.get(name) ?? queues.set(name, []).get(name)
        const turn = { work, resolve, mode }
        queue.push(turn)
        signal.addEventListener('abort', () => {
          if (turn.held) return
          queue.splice(queue.indexOf(turn), 1)
          reject(new DOMException('stopped', 'AbortError'))
        })
        queueMicrotask(() => next(name))
      }),
    query: async () => ({
      held: [...queues].flatMap(([name, queue]) =>
        queue.filter((t) => t.held).map(() => ({ name }))
      ),
    }),
  }
}
