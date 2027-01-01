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

// A Roblox task, two quizzes and a text slide, for a class where children are in the panel in
// Roblox Studio.
export const ROBLOX_LESSON = {
  id: 'pretend-roblox',
  type: 'composed',
  title: 'Speed Pads',
  description: 'Made-up Roblox lesson.',
  tasks: [
    {
      id: 1,
      moduleType: 'roblox',
      title: 'Make the pad speed you up',
      steps: [
        { text: 'Open PadScript' },
        { text: 'Type this line on line 5:', code: 'humanoid.WalkSpeed = 40' },
        { text: 'Press Play and step on the green pad' },
      ],
      checkIt: 'You zoom off the pad.',
      stuck: ['Is your new line above end?'],
    },
    {
      id: 2,
      taskType: 'quiz',
      title: 'Which line makes you faster?',
      explainer: 'Which line makes you faster?',
      options: [
        { id: 'a', text: 'WalkSpeed = 40' },
        { id: 'b', text: 'JumpPower = 40' },
      ],
      check: { type: 'answer_equals', value: 'a' },
    },
    {
      id: 3,
      taskType: 'quiz',
      quizType: 'short_answer',
      title: 'What does WalkSpeed change?',
      explainer: 'What does WalkSpeed change?',
      check: { type: 'answer_contains', value: 'fast' },
    },
    {
      id: 4,
      taskType: 'information',
      title: 'What is a property?',
      explainer:
        'A property is a fact about a part.\n\n![A pad](/station/phase-1/captain-badge-glow.png)',
    },
    { id: 5, taskType: 'information', informationType: 'introduction', title: 'What we will make' },
    { id: 6, taskType: 'information', informationType: 'badges', title: 'Our moments' },
  ],
}

// The same task with a check, and the script it looks in.
export const ROBLOX_CHECK_LESSON = {
  ...ROBLOX_LESSON,
  id: 'pretend-roblox-check',
  studio: {
    folder: 'Speed Pads',
    starter: [
      {
        class: 'Part',
        name: 'Pad',
        children: [
          {
            class: 'Script',
            name: 'PadScript',
            source: 'local pad = script.Parent\n\npad.Touched:Connect(function(hit)\n\nend)\n',
          },
        ],
      },
    ],
  },
  tasks: [
    {
      ...ROBLOX_LESSON.tasks[0],
      check: {
        type: 'script_line',
        script: 'PadScript',
        line: 'humanoid.WalkSpeed = <number>',
        inside: 'pad.Touched:Connect(function(hit)',
        hint: 'Type your line above the word `end`.',
      },
    },
    ROBLOX_LESSON.tasks[1],
  ],
}
