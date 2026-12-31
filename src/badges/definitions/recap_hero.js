import { defineBadge } from '../defineBadge.js'
import { firstTryOnRecap } from '../rules.js'
import { ACTIVITY_EXAMPLE_LESSON } from '../exampleLesson.js'
import { attemptEvent as attempt } from '../timeline.js'

const LESSON = {
  id: 'recap-examples',
  type: 'python',
  tasks: [
    {
      id: 'g',
      type: 'group',
      title: 'Quick Recall',
      subtasks: [
        {
          id: 'slide',
          title: 'Last time',
          taskType: 'information',
          informationType: 'recap',
          leftContent: '## What we will recap',
        },
        ...ACTIVITY_EXAMPLE_LESSON.tasks.filter((task) => ['w1', 'w2'].includes(task.id)),
      ],
    },
  ],
}
const answer = (taskId, at, passed = true, firstTry = true) =>
  attempt({ taskId, passed, firstTry, at })

export default defineBadge({
  id: 'recap_hero',
  emoji: '🦉',
  title: 'Recap Hero',
  blurb: 'You nailed the recap and remembered what we learned.',
  ruleText:
    'Right first time on every core question of a recap, when it has at least 2: the graded quizzes and Arrange tasks after a recap slide that says “recap”, in the same task group. Optional questions don’t count.',
  rule: firstTryOnRecap(),
  reasonText: ({ count }) => `All ${count} recap questions right first time`,
  autoAwardable: true,
  examples: [
    {
      name: 'both recap questions right first time',
      lesson: LESSON,
      timelines: { alex: [answer('w1', 10), answer('w2', 20)] },
      expect: [['alex', 'w2']],
    },
    {
      name: 'one fixed on the second go',
      lesson: LESSON,
      timelines: {
        alex: [answer('w1', 10), answer('w2', 20, false), answer('w2', 30, true, false)],
      },
      expect: [],
    },
    {
      name: 'the same quizzes with no recap slide',
      lesson: ACTIVITY_EXAMPLE_LESSON,
      timelines: { alex: [answer('w1', 10), answer('w2', 20)] },
      expect: [],
    },
  ],
})
