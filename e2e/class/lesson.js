// The pretend class's made-up lesson: three Python tasks and a quiz. Small on purpose; add a task
// here (or publish a lesson of your own with `publishLesson`) when a flow needs something else.

export const STARTER_CODE = '# Print Hello below'
export const HELLO_HINT = 'Use print with the word Hello in quotes.'

const python = (id, title, word, starter, hint) => ({
  id,
  moduleType: 'python',
  title,
  explainer: `Print \`${word}\` to the screen.`,
  codeStages: [{ label: 'Starter', role: 'starter', code: `${starter}\n` }],
  check: { type: 'output', operator: 'contains', value: word, hint },
})

export const CLASS_LESSON = {
  id: 'pretend-class',
  type: 'composed',
  title: 'Pretend class',
  description: 'Made-up lesson for the two-sided browser tests.',
  tasks: [
    python(1, 'Say hello', 'Hello', STARTER_CODE, HELLO_HINT),
    python(2, 'Say goodbye', 'Goodbye', '# Print Goodbye below', 'Use print with Goodbye.'),
    {
      id: 3,
      taskType: 'quiz',
      title: 'Loop quiz',
      explainer: 'Which keyword starts a counted loop?',
      options: [
        { id: 'a', text: 'while', feedback: 'This runs until a condition is false.' },
        { id: 'b', text: 'for' },
        { id: 'c', text: 'stop' },
      ],
      check: { type: 'answer_equals', value: 'b' },
    },
    python(4, 'Say cheese', 'Cheese', '# Print Cheese below', 'Use print with Cheese.'),
  ],
}
