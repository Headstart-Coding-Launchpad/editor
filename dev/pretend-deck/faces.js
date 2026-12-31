// What each of the 15 keys shows and does, from the summary LaunchPad writes
// (docs/architecture/stream-deck.md): Ryan's layout, approved 31 Dec 2026. Pure, so the real Stream
// Deck plugin can start from it.
//
// A face: { tone, icon, ring, bar, lines: [[text, size, faint]], tap, hold }. `tap` and `hold` are
// the press it sends, { do, seen }. null is a dark key.

const BLANK = null
const tell = (lines, more) => ({ tone: 'tell', lines, ...more })
const act = (lines, more) => ({ tone: 'act', lines, ...more })
const wants = (lines, more) => ({ tone: 'wants', lines, ...more })

const clock = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
const of = (label, { number, of: total }, rest = []) => [
  [label, 16, true],
  [`${number} of ${total}`, 34],
  ...rest,
]

function taskKey({ task }, now) {
  if (!task.endsAt) return tell(of('TASK', task, task.kind ? [[task.kind, 18]] : []))
  const left = task.endsAt - now
  const bar = Math.min(1, Math.max(0, (now - task.startedAt) / (task.endsAt - task.startedAt)))
  if (left < 0) return wants(of('TASK', task, [[`${clock(-left)} over`, 18]]), { bar: 1 })
  return tell(of('TASK', task, [[`${clock(left)} left`, 18]]), { bar })
}

function doneKey({ here, done, hasCheck }) {
  if (!hasCheck)
    return tell([
      [`${here} here`, 28],
      ['no check on', 16, true],
      ['this task', 16, true],
    ])
  if (here && done >= here)
    return {
      tone: 'good',
      icon: 'tick',
      lines: [
        [`ALL ${here}`, 22],
        ['DONE', 18],
      ],
    }
  return tell(
    [
      [`${done}/${here}`, 32],
      ['DONE', 18],
    ],
    { ring: here ? done / here : 0 }
  )
}

function needsKey({ counts, needs }) {
  if (!counts.needs)
    return tell([
      ['NOBODY', 22, true],
      ['needs you', 18, true],
    ])
  if (!needs)
    return wants([
      [String(counts.needs), 40],
      [counts.needs === 1 ? 'NEEDS YOU' : 'NEED YOU', 18],
      ['no names', 16],
    ])
  const more = counts.needs - 1
  return wants(
    [[needs.name.toUpperCase(), 32], ['NEEDS YOU', 18], ...(more ? [[`+${more} more`, 17]] : [])],
    {
      tap: { do: 'needs.next' },
    }
  )
}

function badgeKeys({ counts, badge }) {
  if (badge)
    return [
      tell(
        [
          [badge.title, 18],
          [badge.name.toUpperCase(), 28, false, 'gold'],
        ],
        {
          icon: 'medal',
          tap: { do: 'badges.close' },
        }
      ),
      {
        tone: 'good',
        icon: 'tick',
        lines: [['AWARD', 22]],
        tap: { do: 'badges.award', seen: badge.ref },
      },
      {
        tone: 'grey',
        icon: 'next',
        lines: [['NOT NOW', 20]],
        tap: { do: 'badges.notNow', seen: badge.ref },
      },
    ]
  const label = counts.badges === 1 ? 'BADGE' : 'BADGES'
  return [
    tell(
      [
        [String(counts.badges), 24, !counts.badges],
        [label, 18, !counts.badges],
      ],
      {
        icon: 'medal',
        ...(counts.badges && { tap: { do: 'badges.open' } }),
      }
    ),
    BLANK,
    BLANK,
  ]
}

function countdownKey({ state, countdownEndsAt }, now) {
  if (countdownEndsAt)
    return wants(
      [
        [clock(countdownEndsAt - now), 36],
        ['+1 MIN', 20],
        ['hold to clear', 15],
      ],
      {
        tap: { do: 'countdown.add' },
        hold: { do: 'countdown.clear' },
        quietHold: true,
      }
    )
  if (state === 'waiting') return BLANK
  return act(
    [
      ['2 MIN', 22],
      ['COUNTDOWN', 17],
    ],
    { icon: 'clock', tap: { do: 'countdown.start' } }
  )
}

function nudgeKey({ counts: { away } }) {
  if (!away)
    return tell(
      [
        ['NUDGE', 20, true],
        ['nobody away', 16, true],
      ],
      { icon: 'wave' }
    )
  return act(
    [
      ['NUDGE', 22],
      [`${away} away`, 18],
    ],
    { icon: 'wave', tap: { do: 'nudge' } }
  )
}

function liveKey({ state, live }) {
  if (live === 'on')
    return {
      tone: 'live',
      icon: 'live',
      lines: [
        ['LIVE', 22],
        ['hold to stop', 16],
      ],
      hold: { do: 'live.stop' },
      quietHold: true,
    }
  if (live === 'child')
    return tell(
      [
        ["A CHILD'S", 18],
        ['WORK IS LIVE', 18],
      ],
      { icon: 'live' }
    )
  if (state !== 'active') return BLANK
  return act([['GO LIVE', 22]], { icon: 'live', hold: { do: 'live.start' } })
}

function moveKeys({ task, next, back, asking }) {
  const seen = String(task.number)
  const key = (icon, word, to, what) =>
    to
      ? act(
          [
            [word, 22],
            [`to task ${to}`, 18],
          ],
          { icon, hold: { do: what, seen } }
        )
      : BLANK
  return [
    key('back', 'BACK', back, 'task.back'),
    asking === 'mustSee'
      ? wants(
          [
            ['SKIPS A', 18],
            ['MUST-SEE', 20],
            ['TASK', 18],
            ['hold again', 15],
          ],
          {
            hold: { do: 'task.next', seen: `${seen} mustSee` },
            quietHold: true,
          }
        )
      : key('next', 'NEXT', next, 'task.next'),
  ]
}

function classFaces(entry, now) {
  const [badge, award, notNow] = badgeKeys(entry)
  const [back, next] = moveKeys(entry)
  // prettier-ignore
  return [
    taskKey(entry, now), doneKey(entry.counts), needsKey(entry), badge, BLANK,
    countdownKey(entry, now), nudgeKey(entry), liveKey(entry), award, BLANK,
    back, BLANK, BLANK, notNow, next,
  ]
}

function recordingFaces(entry, now) {
  const { task, line, then, take, cuts, rec, canPause, busy, obs } = entry
  const going = rec.state !== 'off'
  const seen = `${task.number}:${line?.number ?? 0}`
  const time = rec.state === 'paused' ? rec.ms : now - rec.since
  const red = (icon, lines, more) => ({ tone: 'rec', icon, lines, ...more })
  const top = {
    off: tell(
      [
        ['NOT', 20, true],
        ['RECORDING', 18, true],
      ],
      { icon: 'ring' }
    ),
    on: tell(
      [
        [clock(time), 30],
        ['RECORDING', 17],
      ],
      { icon: 'dot' }
    ),
    paused: wants([
      [clock(time), 30],
      ['PAUSED', 20],
    ]),
  }[rec.state]
  const record = {
    off: red(
      'dot',
      [
        ['RECORD', 22],
        ['this lesson', 17],
      ],
      { tap: { do: 'rec.start' } }
    ),
    on: canPause
      ? red(
          'pause',
          [
            ['PAUSE', 22],
            ['recording', 18],
          ],
          { tap: { do: 'rec.pause' } }
        )
      : BLANK,
    paused: red(
      'dot',
      [
        ['CARRY ON', 21],
        ['recording', 18],
      ],
      { tap: { do: 'rec.resume' } }
    ),
  }[rec.state]
  const onward = {
    line: act(
      [
        ['NEXT', 22],
        ['LINE', 18],
      ],
      { icon: 'next', tap: { do: 'line.next', seen } }
    ),
    task: {
      tone: 'good',
      icon: 'skip',
      lines: [
        ['NEXT', 22],
        ['TASK', 18],
      ],
      tap: { do: 'task.next', seen },
    },
    end: {
      tone: 'grey',
      lines: [
        ['THE END', 22],
        ['hold STOP', 16],
        ['to finish', 16],
      ],
    },
  }[then]
  const obsKey = {
    on: BLANK,
    off: wants([
      ['OBS', 34],
      ['NOT', 18],
      ['CONNECTED', 17],
    ]),
    problem: wants([
      ['CHECK', 24],
      ['OBS', 34],
    ]),
  }[obs]
  // prettier-ignore
  return [
    top, taskKey(entry, now), line ? tell(of('LINE', line), { bar: line.number / line.of }) : BLANK,
    tell([['THIS TASK', 16, true], [`Take ${take}`, 30], [cuts ? `${cuts} cut so far` : 'no cuts', 16]]), obsKey,
    going ? red('stop', [['STOP', 22]], { hold: { do: 'rec.stop' } }) : BLANK, BLANK,
    going ? { tone: 'amber', icon: 'again', lines: [['RESTART', 20], ['this task', 17]], hold: { do: 'restart', seen: String(task.number) } } : BLANK, BLANK,
    going ? act([['YOUR GO', 21], ['mark it', 17]], { icon: 'flag', tap: { do: 'go' } }) : BLANK,
    busy ? BLANK : record, BLANK, BLANK,
    line?.number > 1 ? act([['BACK', 22], ['LINE', 18]], { icon: 'back', tap: { do: 'line.back', seen } }) : BLANK,
    onward,
  ]
}

/** The 15 faces, row by row. `entry` null: no LaunchPad page is open, or no deck is linked. */
export function facesOf(entry, now) {
  if (entry) return entry.kind === 'class' ? classFaces(entry, now) : recordingFaces(entry, now)
  const faces = Array(15).fill(BLANK)
  faces[7] = {
    tone: 'dark',
    lines: [
      ['OPEN', 18, true],
      ['LAUNCHPAD', 18, true],
    ],
  }
  return faces
}

/** Not linked: the code to type into LaunchPad, "K7QP-M4XD", across two keys. */
export function codeFaces(code) {
  const [first, second] = code.split('-')
  const faces = Array(15).fill(BLANK)
  const half = (word, letters) =>
    wants([
      [word, 16],
      [letters, 38],
    ])
  faces[6] = half('LINK CODE', first)
  faces[7] = half('and', second)
  faces[8] = tell([
    ['TYPE IT IN', 18],
    ['Admin,', 18, true],
    ['Accounts', 18, true],
  ])
  return faces
}
