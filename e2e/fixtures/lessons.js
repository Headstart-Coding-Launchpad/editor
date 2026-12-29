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

// `when green flag clicked` then `move (100) steps`, placed well clear of the closed palette.
const FLAG_AND_MOVE = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'event_whenflagclicked',
        x: 220,
        y: 60,
        next: {
          block: {
            type: 'motion_movesteps',
            inputs: { STEPS: { shadow: { type: 'math_number', fields: { NUM: '100' } } } },
          },
        },
      },
    ],
  },
}

export const SCRATCH_EXPLAINERS = [
  'Press Run and watch the cat move.',
  'Tap Blocks and add a block.',
]

// The calm Scratch screen with the palette closed behind the Blocks button, as new lessons use.
export const SCRATCH_LESSON = {
  id: 'e2e-scratch-flows',
  type: 'composed',
  title: 'Scratch flows',
  description: 'Fixture lesson for the Scratch Playwright flows.',
  scratchPaletteClosed: true,
  tasks: [
    {
      id: 1,
      moduleType: 'scratch',
      title: 'Move the cat',
      explainer: SCRATCH_EXPLAINERS[0],
      sprites: [{ id: 'sprite1', name: 'Cat', type: 'cat', x: 0, y: 0, size: 100, direction: 90 }],
      starterBlocks: { sprite1: FLAG_AND_MOVE },
      check: {
        type: 'sprite_property',
        evaluation: 'after_run',
        spriteName: 'Cat',
        property: 'x',
        operator: 'greater_than',
        value: 50,
      },
    },
    {
      id: 2,
      moduleType: 'scratch',
      title: 'Add a block',
      explainer: SCRATCH_EXPLAINERS[1],
      sprites: [{ id: 'sprite1', name: 'Cat', type: 'cat', x: 0, y: 0, size: 100, direction: 90 }],
      starterBlocks: { sprite1: FLAG_AND_MOVE },
      check: { type: 'block_used', opcode: 'looks_say', hint: 'Use a say block.' },
    },
  ],
}

// The roomier Scratch screen (e2e/scratch-room.spec.js): the block list open from the start. Task 1
// is Ryan's recording task (an empty script); task 2 has two sprites and Make a Variable.
export const ROOM_LESSON = {
  id: 'e2e-scratch-room',
  type: 'composed',
  title: 'Chatty Animals',
  description: 'Fixture lesson for the roomier Scratch screen.',
  tasks: [
    {
      id: 1,
      moduleType: 'scratch',
      title: '🐼 Wake Up the Panda',
      explainer:
        '**Build a script so a clicked panda says your words.**\n\n- 💬 Choose what a just-woken panda would say.\n- 🖱️ Click the panda on the stage.',
      sprites: [{ id: 'panda', name: 'Panda', type: 'emoji', emoji: '🐼', x: 0, y: 0, size: 100 }],
      toolbox:
        '<xml><category name="Events" colour="#FFAB19"><block type="event_whenthisspriteclicked"/></category><category name="Looks" colour="#9966FF"><block type="looks_sayforsecs"/></category></xml>',
      check: { type: 'block_used', opcode: 'looks_sayforsecs', hint: 'Use a **say** block.' },
    },
    {
      id: 2,
      moduleType: 'scratch',
      title: '🐶 Two friends',
      explainer: 'Give the dog a script too.',
      sprites: [
        { id: 'sprite1', name: 'Cat', type: 'cat', x: -80, y: 0, size: 100, direction: 90 },
        { id: 'sprite2', name: 'Dog', type: 'emoji', emoji: '🐶', x: 80, y: 0, size: 100 },
      ],
      allowCreateVariable: true,
      starterBlocks: { sprite1: FLAG_AND_MOVE },
      check: { type: 'block_used', opcode: 'looks_sayforsecs', hint: 'Use a **say** block.' },
    },
  ],
}
