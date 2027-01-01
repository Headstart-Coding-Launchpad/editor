// Every key there is, in the order of Stream Deck's action list (the manifest has the same ones:
// test/keys.test.js). He can put each where he likes. A key does what its name says and nothing else:
// a class key works on a live class, a recording key on a lesson being recorded.

export const KEYS = [
  { id: 'task', page: 'class', name: 'Task' },
  { id: 'done', page: 'class', name: 'Done' },
  { id: 'needs-you', page: 'class', name: 'Needs you' },
  { id: 'badges', page: 'class', name: 'Badges' },
  { id: 'award', page: 'class', name: 'Award badge' },
  { id: 'not-now', page: 'class', name: 'Badge: not now' },
  { id: 'countdown', page: 'class', name: 'Countdown' },
  { id: 'nudge', page: 'class', name: 'Nudge' },
  { id: 'go-live', page: 'class', name: 'Go Live' },
  { id: 'back-task', page: 'class', name: 'Back task' },
  { id: 'next-task', page: 'class', name: 'Next task' },
  { id: 'class-rec', page: 'class', name: 'Class recording: pause, record' },
  { id: 'class-rec-next', page: 'class', name: 'Class recording: start, your go' },
  { id: 'rec-time', page: 'recording', name: 'Recording: time' },
  { id: 'rec-task', page: 'recording', name: 'Recording: task' },
  { id: 'rec-line', page: 'recording', name: 'Recording: line' },
  { id: 'rec-take', page: 'recording', name: 'Recording: take' },
  { id: 'rec-obs', page: 'recording', name: 'Recording: OBS problem' },
  { id: 'rec-pause', page: 'recording', name: 'Recording: record, pause' },
  { id: 'rec-stop', page: 'recording', name: 'Recording: stop' },
  { id: 'rec-restart', page: 'recording', name: 'Recording: restart task' },
  { id: 'rec-your-go', page: 'recording', name: 'Recording: your go' },
  { id: 'rec-back-line', page: 'recording', name: 'Recording: back line' },
  { id: 'rec-next-line', page: 'recording', name: 'Recording: next line' },
]

/**
 * Ryan's layout, approved 31 Dec 2026, row by row, as his two profiles: the class keys, and the
 * matching recording keys in the same positions. null: empty, or his own keys (Meet mute). The two
 * class recording keys (sketch 2, same day) fill the class profile's empty places.
 */
// prettier-ignore
export const APPROVED = {
  class: [
    'task', 'done', 'needs-you', 'badges', 'class-rec',
    'countdown', 'nudge', 'go-live', 'award', 'class-rec-next',
    'back-task', null, null, 'not-now', 'next-task',
  ],
  recording: [
    'rec-time', 'rec-task', 'rec-line', 'rec-take', 'rec-obs',
    'rec-stop', null, 'rec-restart', null, 'rec-your-go',
    'rec-pause', null, null, 'rec-back-line', 'rec-next-line',
  ],
}
