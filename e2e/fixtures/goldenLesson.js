// The made-up lesson the golden shots (e2e/golden-shots.spec.js) photograph: one task per screen,
// each as a new lesson writes it. Every name and word in it is invented, because the pictures are
// committed to a public repo. Change a task here and its baselines change too (docs/TESTING.md,
// "Golden shots").

const PYTHON = {
  id: 1,
  moduleType: 'python',
  title: 'Say hello',
  explainer: 'Print `Hello` to the screen, then press **Run**.',
  codeStages: [
    { label: 'Starter', role: 'starter', code: '# Print Hello below\nprint("Hello")\n' },
  ],
  check: { type: 'output', operator: 'contains', value: 'Hello', hint: 'Use print.' },
}

const TURTLE = {
  id: 2,
  moduleType: 'turtle',
  title: 'Draw a square',
  explainer: 'Use a loop to draw a square, then press **Draw**.',
  codeStages: [
    {
      label: 'Starter',
      role: 'starter',
      code: 'import turtle\n\nfor _ in range(4):\n    turtle.forward(100)\n    turtle.left(90)\n',
    },
  ],
  check: [{ type: 'turtle_path_closed', tolerance: 2 }],
}

const ARCADE = {
  id: 3,
  moduleType: 'arcade',
  title: 'Move the player',
  explainer: 'Make the player move with the arrow keys.',
  codeStages: [
    {
      label: 'Starter',
      role: 'starter',
      code: [
        'from headstart_arcade import game, Sprite, keys',
        '',
        'player = Sprite("player.png", x=72, y=100)',
        '',
        'def update():',
        '    player.x += keys.horizontal * 2',
        '',
        'def draw():',
        '    game.clear("dark_blue")',
        '    player.draw()',
        '',
        'game.run()',
        '',
      ].join('\n'),
    },
  ],
}

const CIRCUIT = {
  version: 1,
  board: { type: 'half-breadboard', rows: 18, cols: 30 },
  components: [
    {
      id: 'battery1',
      type: 'battery',
      label: 'Battery',
      position: { row: 1, col: 1 },
      pins: ['positive', 'negative'],
      props: { voltage: 5 },
    },
    {
      id: 'led1',
      type: 'led',
      label: 'LED',
      position: { row: 6, col: 12 },
      pins: ['anode', 'cathode'],
    },
  ],
  wires: [],
  controls: {},
}

const ELECTRONICS = {
  id: 4,
  moduleType: 'electronics',
  title: 'Light the LED',
  explainer: 'Wire the battery to the LED so it lights up.',
  starterCircuit: CIRCUIT,
  codeStages: [{ label: 'Starter', role: 'starter', circuit: CIRCUIT }],
}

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

const SCRATCH = {
  id: 5,
  moduleType: 'scratch',
  title: 'Move the cat',
  explainer: 'Press Run and watch the cat move.',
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
}

const QUIZ = {
  id: 6,
  taskType: 'quiz',
  title: 'Loop quiz',
  explainer: 'Which keyword starts a counted loop?',
  options: [
    { id: 'a', text: 'while', feedback: 'This runs until a condition is false.' },
    { id: 'b', text: 'for' },
    { id: 'c', text: 'stop' },
  ],
  check: { type: 'answer_equals', value: 'b' },
}

const BINARY = {
  id: 7,
  taskType: 'activity',
  activityType: 'binary',
  title: 'Make the numbers',
  description: 'Click the bits to turn them on. Make each number.',
  mode: 'make_number',
  bits: 4,
  items: [
    { id: 'a', target: 5 },
    { id: 'b', target: 12 },
    { id: 'c', target: 15 },
  ],
}

const KEYBOARD = {
  id: 8,
  taskType: 'activity',
  activityType: 'keyboard',
  title: 'Type with capitals',
  description: 'Hold **Shift** for each capital letter.',
  mode: 'type_text',
  requireShiftForCapitals: true,
  minAccuracy: 0.9,
  items: [
    { id: 'a', text: 'Hello World' },
    { id: 'b', text: 'Robots like loops.' },
  ],
}

const CODE_ARRANGE = {
  id: 9,
  taskType: 'code_arrange',
  moduleType: 'python',
  title: 'Print the even numbers',
  explainer: 'Arrange the lines to print 0 2 4 6 8.',
  lines: [
    {
      id: 'L1',
      parts: [
        { type: 'text', text: 'for i in range(' },
        { type: 'slot', id: 'S1', code: '5' },
        { type: 'text', text: '):' },
      ],
    },
    { id: 'L2', parts: [{ type: 'slot', id: 'L2', code: '    print(i * 2)' }] },
  ],
  distractors: [
    { id: 'S1d1', code: '10' },
    { id: 'D1', code: '    print(i + 2)' },
  ],
  check: { type: 'output', operator: 'equals', value: '0\n2\n4\n6\n8' },
}

export const GOLDEN_LESSON = {
  id: 'e2e-golden-shots',
  type: 'composed',
  title: 'Golden shots',
  description: 'Fixture lesson for the visual baselines.',
  scratchPaletteClosed: true,
  tasks: [PYTHON, TURTLE, ARCADE, ELECTRONICS, SCRATCH, QUIZ, BINARY, KEYBOARD, CODE_ARRANGE],
}
