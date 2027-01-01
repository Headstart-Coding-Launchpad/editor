import { defineBadge } from '../defineBadge.js'
import { unsureThenPass } from '../rules.js'
import { attemptEvent as attempt } from '../timeline.js'

const LESSON = {
  id: 'check-in-examples',
  type: 'python',
  tasks: [
    { id: 'c', title: 'How sure are you?', taskType: 'quiz', quizType: 'confidence' },
    { id: 't', title: 'Count up', check: { type: 'output', operator: 'contains', value: '3' } },
  ],
}
const rate = (rating, at) => attempt({ taskId: 'c', passed: true, result: { rating }, at })
const pass = (at, extra = {}) => attempt({ taskId: 't', passed: true, at, ...extra })

export default defineBadge({
  id: 'honest_check_in',
  emoji: '🌡️',
  title: 'Honest Check-in',
  blurb: "You said you weren't sure, then gave it a go and got there.",
  ruleText:
    'Rated 4 or lower out of 10 on a confidence check, then made a real pass on the next checked code or Arrange task. The last rating before the pass counts.',
  rule: unsureThenPass(),
  // Never the rating itself: a decision is readable by the class.
  reasonText: ({ taskTitle }) => `Wasn’t sure at first, then passed “${taskTitle}”`,
  autoAwardable: true,
  examples: [
    {
      name: 'a low rating, then a real pass',
      lesson: LESSON,
      timelines: { alex: [rate(3, 10), pass(20)], sam: [rate(5, 10), pass(20)] },
      expect: [['alex', 't']],
    },
    {
      name: 'rated low only after passing',
      lesson: LESSON,
      timelines: { alex: [pass(10), rate(2, 20)] },
      expect: [],
    },
    {
      name: 'the teacher helped with the pass',
      lesson: LESSON,
      timelines: { alex: [rate(2, 10), pass(20, { assisted: true })] },
      expect: [],
    },
  ],
})
