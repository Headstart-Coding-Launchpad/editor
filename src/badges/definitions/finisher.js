import { defineBadge } from '../defineBadge.js'
import { finishedEveryTask } from '../rules.js'
import { ACTIVITY_EXAMPLE_LESSON } from '../exampleLesson.js'
import { attemptEvent as attempt, firstEditEvent, overrideEvent } from '../timeline.js'

// Two checked questions and a Make It Your Own task with no check, which logs no attempts.
const LESSON = {
  id: 'finisher-examples',
  type: 'python',
  tasks: [
    ...ACTIVITY_EXAMPLE_LESSON.tasks.filter((task) => ['w1', 'w2'].includes(task.id)),
    { id: 'o1', title: 'Make it yours', priority: 'optional' },
  ],
}
const pass = (taskId, at) => attempt({ taskId, passed: true, at })
const edit = firstEditEvent({ taskId: 'o1', elapsedMs: 9000, at: 30 })

export default defineBadge({
  id: 'finisher',
  emoji: '🏁',
  title: 'Finisher',
  blurb: 'You finished every task, even the optional ones.',
  ruleText:
    'A real pass on every task in the lesson, optional ones included (a poll, rating or open answer counts once answered; a code task with no check counts once the student has edited it themselves). Needs at least 3 tasks; information tasks don’t count.',
  rule: finishedEveryTask(),
  reasonText: ({ count }) => `Finished all ${count} tasks`,
  autoAwardable: true,
  examples: [
    {
      name: 'every task done, the unchecked one edited',
      lesson: LESSON,
      timelines: { alex: [pass('w1', 10), pass('w2', 20), edit] },
      expect: [['alex', 'o1']],
    },
    {
      name: 'an optional task left out',
      lesson: LESSON,
      timelines: { alex: [pass('w1', 10), pass('w2', 20)] },
      expect: [],
    },
    {
      name: 'one task passed by the tutor',
      lesson: LESSON,
      timelines: {
        alex: [pass('w1', 10), pass('w2', 20), overrideEvent({ taskId: 'w2', at: 15 }), edit],
      },
      expect: [],
    },
  ],
})
