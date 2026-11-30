// Made-up lessons for the browser flows (e2e/student-flows.spec.js, e2e/scratch-flows.spec.js).
// Small on purpose: each task exists for one flow. They are handed to the no-session #/shot page,
// never published.

export const PY_HINT = 'Use print with the word Hello in quotes.'

export const STUDENT_LESSON = {
  id: 'e2e-student-flows',
  type: 'composed',
  title: 'Browser flows',
  description: 'Fixture lesson for the Playwright flows.',
  tasks: [
    {
      id: 1,
      moduleType: 'python',
      title: 'Say hello',
      explainer: 'Print `Hello` to the screen.',
      codeStages: [{ label: 'Starter', role: 'starter', code: '# Print Hello below\n' }],
      check: { type: 'output', operator: 'contains', value: 'Hello', hint: PY_HINT },
    },
    {
      id: 2,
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
  ],
}
