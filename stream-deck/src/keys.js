// Every key there is, in the order of Stream Deck's action list (the manifest has the same ones:
// test/keys.test.js). He can put each where he likes. A key has a job in a class and one while
// recording a lesson, so one set of keys does for both: `also` is its job on the other page until he
// picks another in its settings (settings.js), and by default that is the approved layout's.

export const KEYS = [
  { id: 'task', page: 'class', name: 'Task', also: 'rec-time' },
  { id: 'done', page: 'class', name: 'Done', also: 'rec-task' },
  { id: 'needs-you', page: 'class', name: 'Needs you', also: 'rec-line' },
  { id: 'badges', page: 'class', name: 'Badges', also: 'rec-take' },
  { id: 'award', page: 'class', name: 'Award badge' },
  { id: 'not-now', page: 'class', name: 'Badge: not now', also: 'rec-back-line' },
  { id: 'countdown', page: 'class', name: 'Countdown', also: 'rec-stop' },
  { id: 'nudge', page: 'class', name: 'Nudge' },
  { id: 'go-live', page: 'class', name: 'Go Live', also: 'rec-restart' },
  { id: 'back-task', page: 'class', name: 'Back task', also: 'rec-pause' },
  { id: 'next-task', page: 'class', name: 'Next task', also: 'rec-next-line' },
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

export const otherPage = { class: 'recording', recording: 'class' }

/** What a key shows on each page. `settings.also` is his own choice, '' for nothing. */
export const jobsOf = ({ id, page, also }, settings) => ({
  [page]: id,
  [otherPage[page]]: settings?.also ?? also ?? '',
})

/** Ryan's layout, approved 31 Dec 2026, row by row. null: his own keys (Meet mute). */
// prettier-ignore
export const APPROVED = [
  'task', 'done', 'needs-you', 'badges', 'rec-obs',
  'countdown', 'nudge', 'go-live', 'award', 'rec-your-go',
  'back-task', null, null, 'not-now', 'next-task',
]
