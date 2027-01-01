import { describe, expect, it } from 'vitest'
import { lessonToYamlText, parseYamlLesson } from '../../../cli/yaml-converter.mjs'
import { validateLessonForMcp } from '../../../cli/validate.mjs'
import { validateLesson } from '../../builder/lessonUtils'
import { decodeLessonFromFirestore, encodeLessonForFirestore } from '../lessonBlocksCodec.js'
import { listAwardableBadges } from '../../badges/badgeDisplay.js'
import { CLASS_WALL_TITLE } from '../../badges/badgeSummary.js'
import { MIN_PANEL_VERSION } from '../roblox/classCode.js'
import { buildPanelLesson, isRobloxLesson } from '../roblox/lesson.js'

// The Fun moment: one YAML lesson becomes the panel's steps, its line of code and its check line.
const YAML = `
id: speed-pads
type: composed
title: Speed Pads
description: Build a pad that makes you zoom.
studio:
  folder: Speed Pads
  starter:
    - class: Part
      name: SpeedPad
      size: [10, 1, 10]
      position: [0, 0.5, -16]
      color: [34, 197, 94]
      anchored: true
      children:
        - class: Script
          name: PadScript
          source: |
            local pad = script.Parent
            pad.Touched:Connect(function(hit)
            \tlocal humanoid = hit.Parent:FindFirstChild("Humanoid")
            end)
tasks:
  - title: Which line makes you faster?
    type: quiz
    explainer: "Which line makes you **faster**?"
    options:
      - {id: a, text: "\`WalkSpeed = 4 * 5 * 2\`"}
      - {id: b, text: JumpPower = 40, feedback: That makes you jump.}
    answer: a
  - title: Watch the finished game
    type: information
    explainer: The hook.
  - title: Make the pad speed you up
    moduleType: roblox
    explainer: "The pad sets your **speed**."
    steps:
      - text: Open PadScript
      - text: "Type this line on line 5:"
        code: humanoid.WalkSpeed = 40
      - text: Press Play and step on the green pad
    checkIt: You zoom off the pad.
    stuck:
      - Is your line above the word end?
      - WalkSpeed has a capital W and a capital S.
`

const lesson = () => parseYamlLesson(YAML)
const both = (value) => [validateLesson(value), validateLessonForMcp(value)]
const change = (edit) => {
  const value = lesson()
  edit(value, value.tasks[2])
  return value
}
const expectProblem = (value, text, kind = 'errors') => {
  for (const result of both(value)) expect(result[kind].join('\n')).toContain(text)
}

describe('a Roblox lesson, from YAML to the Studio panel', () => {
  it('validates, and shows task 3 with its steps, the code under step 2 and the check line', () => {
    expect(validateLesson(lesson()).errors).toEqual([])
    expect(validateLessonForMcp(lesson())).toEqual({ valid: true, errors: [], warnings: [] })
    const panel = buildPanelLesson(lesson())
    expect(panel).toMatchObject({ id: 'speed-pads', title: 'Speed Pads' })
    expect(panel.tasks[2]).toEqual({
      id: 3,
      title: 'Make the pad speed you up',
      label: 'Task 3 of 3',
      screen: 'studio',
      explainer: 'The pad sets your speed.',
      blocks: [{ text: 'The pad sets your speed.', rich: 'The pad sets your <b>speed</b>.' }],
      steps: [
        { text: 'Open PadScript' },
        { text: 'Type this line on line 5:', code: 'humanoid.WalkSpeed = 40' },
        { text: 'Press Play and step on the green pad' },
      ],
      checkIt: 'You zoom off the pad.',
      stuck: ['Is your line above the word end?', 'WalkSpeed has a capital W and a capital S.'],
    })
  })

  it('keeps every field through YAML, JSON and Firestore', () => {
    const start = lesson()
    expect(parseYamlLesson(lessonToYamlText(start))).toEqual(start)
    expect(decodeLessonFromFirestore(encodeLessonForFirestore(start))).toEqual(start)
    expect(JSON.parse(JSON.stringify(start))).toEqual(start)
  })

  it('keeps a multi-line code block and its indentation', () => {
    const code = 'if humanoid then\n    humanoid.WalkSpeed = 40\n\tprint("zoom")\nend'
    const value = change((_, task) => (task.steps[1].code = `${code}\n`))
    const again = parseYamlLesson(lessonToYamlText(value))
    expect(again.tasks[2].steps[1].code).toBe(`${code}\n`)
    expect(buildPanelLesson(again).tasks[2].steps[1].code).toBe(code)
  })

  it('knows which lessons are Roblox lessons', () => {
    expect(isRobloxLesson(lesson())).toBe(true)
    expect(isRobloxLesson({ type: 'roblox', tasks: [{ id: 1, steps: [] }] })).toBe(true)
    expect(isRobloxLesson({ type: 'python', tasks: [{ id: 1 }] })).toBe(false)
    expect(isRobloxLesson({ type: 'composed', tasks: [{ id: 1, moduleType: 'turtle' }] })).toBe(
      false
    )
    expect(isRobloxLesson(null)).toBe(false)
  })
})

describe('the other panel screens', () => {
  it('shows a multiple-choice quiz without its answer or feedback', () => {
    const [quiz] = buildPanelLesson(lesson()).tasks
    expect(quiz).toEqual({
      id: 1,
      title: 'Which line makes you faster?',
      label: 'Task 1 of 3',
      screen: 'choice',
      question: 'Which line makes you faster?',
      blocks: [
        { text: 'Which line makes you faster?', rich: 'Which line makes you <b>faster</b>?' },
      ],
      options: [
        { id: 'a', text: 'WalkSpeed = 4 * 5 * 2' },
        { id: 'b', text: 'JumpPower = 40' },
      ],
    })
  })

  it('shows a short-answer quiz, with the code it asks about and no answer', () => {
    const value = change((l) => {
      l.tasks[0] = {
        id: 1,
        title: 'Prove It',
        taskType: 'quiz',
        quizType: 'short_answer',
        explainer: 'What does this do?\n\n```lua\nif pad then\n    pad:Destroy()\nend\n```\n',
        check: { type: 'answer_contains', value: 'secret' },
      }
    })
    for (const result of both(value)) expect(result.errors).toEqual([])
    const panel = buildPanelLesson(value)
    expect(panel.tasks[0]).toEqual({
      id: 1,
      title: 'Prove It',
      label: 'Task 1 of 3',
      screen: 'answer',
      question: 'What does this do?',
      code: 'if pad then\n    pad:Destroy()\nend',
      blocks: [{ text: 'What does this do?' }, { code: 'if pad then\n    pad:Destroy()\nend' }],
    })
    expect(JSON.stringify(panel)).not.toContain('secret')
  })

  it('shows a text slide’s words, its code apart, and says when pictures are left out', () => {
    const slide = (explainer, over = {}) =>
      buildPanelLesson(change((l) => Object.assign(l.tasks[1], { explainer, ...over }))).tasks[1]
    expect(
      slide(
        [
          '## Properties',
          '',
          'A **property** is a fact about a part.',
          'Size is one.',
          '',
          '![A pad](https://x.test/pad.png)',
          '',
          '- `Size * 2`',
          '- [[walk-speed|WalkSpeed]]',
          '',
          '> :info Bigger is faster.',
          '',
          '| Name | Value |',
          '|---|---:|',
          '| WalkSpeed | 16 |',
          '',
          '```lua',
          'if pad then',
          '    pad:Destroy()',
          'end',
          '```',
        ].join('\n')
      )
    ).toEqual({
      id: 2,
      title: 'Watch the finished game',
      label: 'Task 2 of 3',
      screen: 'slide',
      blocks: [
        { text: 'Properties', bold: true },
        {
          text: 'A property is a fact about a part.\nSize is one.',
          rich: 'A <b>property</b> is a fact about a part.\nSize is one.',
        },
        { text: '• Size * 2\n• WalkSpeed', rich: '• <c>Size * 2</c>\n• WalkSpeed' },
        { text: 'Bigger is faster.' },
        { text: 'Name · Value\nWalkSpeed · 16' },
        { code: 'if pad then\n    pad:Destroy()\nend' },
      ],
      pictures: true,
    })
    expect(slide('Just words.').pictures).toBeUndefined()
    // A recap's purple side is the first `hero` blocks.
    expect(slide('Done.', { informationType: 'recap', leftContent: '## Recap' })).toMatchObject({
      blocks: [{ text: 'Recap', bold: true }, { text: 'Done.' }],
      hero: 1,
    })
    expect(slide('Done.').hero).toBeUndefined()
    // Nothing to read, or made of more than its own words: the shared screen has it.
    expect(slide('![A pad](https://x.test/pad.png)').screen).toBe('watch')
  })

  it('escapes what the panel would read as its own marks', () => {
    const value = change((l) => (l.tasks[1].explainer = 'If **a** < `b > 1 & c`'))
    expect(buildPanelLesson(value).tasks[1].blocks).toEqual([
      { text: 'If a < b > 1 & c', rich: 'If <b>a</b> &lt; <c>b &gt; 1 &amp; c</c>' },
    ])
  })

  // The Fun moment: the lesson opens in the panel as it does on the website.
  it('opens the lesson with its own title, level, kind and description', () => {
    const value = change((l) => {
      l.level = 'Roblox Level 1'
      Object.assign(l.tasks[1], { informationType: 'introduction', explainer: undefined })
    })
    expect(buildPanelLesson(value).tasks[1]).toEqual({
      id: 2,
      title: 'Watch the finished game',
      label: 'Task 2 of 3',
      screen: 'intro',
      heading: 'Speed Pads',
      meta: ['Roblox Level 1', 'Roblox Studio'],
      description: 'Build a pad that makes you zoom.',
    })
    delete value.title
    delete value.level
    delete value.description
    expect(buildPanelLesson(value).tasks[1]).toMatchObject({
      heading: 'Watch the finished game',
      meta: ['Roblox Studio'],
    })
    expect(buildPanelLesson(value).tasks[1]).not.toHaveProperty('description')
  })

  it('has the class’s coding moments slide, and every badge the tutor can award', () => {
    const value = change((l) => Object.assign(l.tasks[1], { informationType: 'badges' }))
    const panel = buildPanelLesson(value)
    expect(panel.tasks[1]).toMatchObject({
      screen: 'moments',
      heading: 'Watch the finished game',
      blocks: [{ text: 'The hook.' }],
    })
    Object.assign(value.tasks[1], { title: ' ', explainer: '' })
    expect(buildPanelLesson(value).tasks[1].heading).toBe(CLASS_WALL_TITLE)
    expect(buildPanelLesson(value).tasks[1]).not.toHaveProperty('blocks')
    // In the picker's order, which is the wall's.
    expect(panel.badges.map((badge) => badge.id)).toEqual(
      listAwardableBadges().map((badge) => badge.id)
    )
    expect(panel.badges[0]).toEqual({
      id: 'bug_hunter',
      emoji: '🐛',
      title: 'Bug Hunter',
      blurb: 'Found and fixed a bug.',
    })
  })

  it('tells the panel the oldest version the class can use', () => {
    expect(buildPanelLesson(lesson()).minPanelVersion).toBe(MIN_PANEL_VERSION)
  })

  it('says "watch" for anything the panel cannot show', () => {
    const value = change((l) => {
      l.tasks[0].options[0] = { id: 'a', emoji: '🚀', alt: 'A rocket' }
    })
    expect(buildPanelLesson(value).tasks[0].screen).toBe('watch')
    expectProblem(value, 'Task 1 works on the website only', 'warnings')
  })

  it('leaves out solo-only tasks and names a grouped quiz after its group', () => {
    const value = change((l) => {
      l.tasks[1].taskMode = 'solo'
      l.tasks[0] = { id: 'g', type: 'group', title: 'Recap', subtasks: [l.tasks[0]] }
    })
    expect(buildPanelLesson(value).tasks.map((task) => [task.id, task.label])).toEqual([
      [1, 'Recap 1 of 1'],
      [3, 'Task 2 of 2'],
    ])
  })
})

describe('the starter', () => {
  it('reaches the panel as class names and typed Roblox properties', () => {
    expect(buildPanelLesson(lesson()).studio).toEqual({
      folder: 'Speed Pads',
      starter: [
        {
          class: 'Part',
          name: 'SpeedPad',
          props: [
            { name: 'Size', type: 'Vector3', value: [10, 1, 10] },
            { name: 'Position', type: 'Vector3', value: [0, 0.5, -16] },
            { name: 'Color', type: 'Color3', value: [34, 197, 94] },
            { name: 'Anchored', type: 'boolean', value: true },
          ],
          children: [
            {
              class: 'Script',
              name: 'PadScript',
              source: lesson().studio.starter[0].children[0].source,
            },
          ],
        },
      ],
    })
  })

  it('accepts every class and property Lesson Gen asked for', () => {
    const value = change((l) => {
      l.studio.starter = [
        {
          class: 'Folder',
          name: 'Pads',
          children: [
            {
              class: 'SpawnLocation',
              name: 'Start',
              properties: { neutral: true, material: 'Neon', transparency: 0.5, canCollide: false },
              children: [
                {
                  class: 'SurfaceGui',
                  name: 'Sign',
                  properties: { face: 'Top' },
                  children: [
                    {
                      class: 'TextLabel',
                      name: 'Words',
                      properties: {
                        size: [1, 0, 1, 0],
                        text: 'GO!',
                        font: 'GothamBold',
                        textColor: [255, 255, 255],
                      },
                    },
                  ],
                },
                { class: 'Sparkles', name: 'Glitter', properties: { color: [255, 0, 0] } },
              ],
            },
            {
              class: 'Part',
              name: 'Ramp',
              properties: { rotation: [0, 0, 15] },
            },
            {
              class: 'Part',
              name: 'Tilted',
              properties: { cframe: [0, 5, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] },
            },
          ],
        },
      ]
    })
    for (const result of both(value)) expect(result.errors).toEqual([])
    const [folder] = buildPanelLesson(value).studio.starter
    const spawn = folder.children[0]
    expect(spawn.props).toContainEqual({
      name: 'Material',
      type: 'EnumItem',
      enum: 'Material',
      value: 'Neon',
    })
    expect(spawn.children[0].children[0].props).toContainEqual({
      name: 'Size',
      type: 'UDim2',
      value: [1, 0, 1, 0],
    })
    expect(spawn.children[1].props[0].name).toBe('SparkleColor')
    expect(folder.children[1].props[0].name).toBe('Orientation')
    expect(folder.children[2].props[0]).toMatchObject({ name: 'CFrame', type: 'CFrame' })
  })

  it.each([
    [{ class: 'RemoteEvent', name: 'X' }, 'has class "RemoteEvent", which is not one of: Folder'],
    [{ class: 'Part' }, 'has no name'],
    [{ class: 'Part', name: 'X', parent: 'Y' }, 'uses parent — put it inside'],
    [{ class: 'Part', name: 'X', glow: 1 }, 'has "glow", which a Part cannot have'],
    [
      { class: 'Part', name: 'X', properties: { archivable: true } },
      'has "archivable", which a Part cannot have',
    ],
    [{ class: 'Part', name: 'X', size: [1, 2] }, 'size must be 3 numbers'],
    [{ class: 'Part', name: 'X', color: [1, 2, 300] }, 'color must be 3 numbers from 0 to 255'],
    [{ class: 'Part', name: 'X', material: 'Jelly' }, 'material must be one of: '],
    [{ class: 'Part', name: 'X', transparency: 2 }, 'transparency must be a number from 0 to 1'],
    [{ class: 'Part', name: 'X', anchored: 'yes' }, 'anchored must be true or false'],
    [{ class: 'Part', name: 'X', size: [1, 1, 1], properties: { size: [2, 2, 2] } }, 'twice'],
    [
      {
        class: 'Part',
        name: 'X',
        position: [0, 0, 0],
        cframe: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
      },
      'has cframe with position or rotation',
    ],
    [{ class: 'Script', name: 'X' }, 'has no source'],
    [{ class: 'Part', name: 'X', source: 'print(1)' }, 'has "source", which a Part cannot have'],
    [{ class: 'Part', name: 'X', children: {} }, 'children must be a list'],
    ['SpeedPad', 'must be an object with class and name'],
  ])('rejects %j', (node, message) => {
    expectProblem(
      change((l) => (l.studio.starter = [node])),
      message
    )
  })

  it('names the path of a nested problem and rejects two siblings with one name', () => {
    expectProblem(
      change((l) => (l.studio.starter[0].children[0].source = 5)),
      'studio.starter SpeedPad/PadScript has no source'
    )
    expectProblem(
      change((l) => l.studio.starter.push({ class: 'Part', name: 'SpeedPad' })),
      'studio.starter has two things called "SpeedPad" in the same place'
    )
  })

  it('needs a folder name, and a Roblox lesson to belong to', () => {
    expectProblem(
      change((l) => delete l.studio.folder),
      'studio.folder is required'
    )
    expectProblem(
      change((l) => (l.studio = 'Speed Pads')),
      'studio must be an object'
    )
    expectProblem(
      { ...lesson(), tasks: [lesson().tasks[1]] },
      'has studio but no Roblox tasks',
      'warnings'
    )
    expect(buildPanelLesson(change((l) => delete l.studio)).studio).toBeNull()
  })
})

describe('task rules', () => {
  it.each([
    [(task) => delete task.steps, 'is a Roblox task but has no steps'],
    [(task) => (task.steps = Array(7).fill({ text: 'Go' })), 'more than 6 steps'],
    [(task) => (task.steps[0].text = ' '), 'step 1 has no text'],
    [(task) => (task.steps[0] = 'Open PadScript'), 'step 1 has no text'],
    [(task) => (task.steps[1].code = 40), 'step 2 code must be text'],
    [(task) => (task.steps[0].image = 'pad.png'), 'step 1 image must be an https URL'],
    [(task) => (task.image = 'http://x.test/a.png'), 'image must be an https URL'],
    [(task) => (task.checkIt = 5), 'checkIt must be text'],
    [(task) => (task.stuck = 'Look up'), 'stuck must be a list of short texts'],
    [
      (task) => (task.check = { type: 'code_contains', value: 'x' }),
      'which is not one of: script_line',
    ],
  ])('rejects a wrong task (%#)', (edit, message) => {
    expectProblem(
      change((_, task) => edit(task)),
      message
    )
  })

  it('warns about fields that wait for a later step, and a long explainer', () => {
    expectProblem(
      change((_, task) => (task.target = 'Speed Pads/PadScript')),
      'has target, which Roblox tasks do not use yet',
      'warnings'
    )
    expectProblem(
      change((_, task) => (task.steps[0].tick = 'opened')),
      'step 1 has tick, which Roblox tasks do not use yet',
      'warnings'
    )
    expectProblem(
      change((_, task) => (task.explainer = 'One.\n\nTwo.')),
      'explainer is more than one line',
      'warnings'
    )
  })

  it('keeps pictures out of the panel copy', () => {
    const image = 'https://example.test/pad.png'
    const value = change((_, task) => {
      task.image = image
      task.steps[0].image = image
    })
    for (const result of both(value)) expect(result.errors).toEqual([])
    expect(JSON.stringify(buildPanelLesson(value))).not.toContain(image)
  })

  // One class can mix children on the website with children on the panel, so these still publish.
  it.each([
    [{ moduleType: 'python', starterCode: 'print(1)' }],
    [
      {
        taskType: 'quiz',
        quizType: 'match',
        pairs: [
          { prompt: 'a', answer: 'b' },
          { prompt: 'c', answer: 'd' },
        ],
      },
    ],
    [{ taskType: 'quiz', quizType: 'confidence' }],
  ])('allows a task only the website can run, with a warning: %j', (task) => {
    const value = change((l) => l.tasks.push({ id: 4, title: 'Other', ...task }))
    for (const result of both(value)) expect(result.errors).toEqual([])
    expectProblem(value, 'Task 4 works on the website only', 'warnings')
    expect(buildPanelLesson(value).tasks[3].screen).toBe('watch')
  })

  it('says when a question has a picture the panel cannot show', () => {
    expectProblem(
      change((l) => (l.tasks[0].explainer = '![A pad](https://example.test/a.png) Which one?')),
      'Task 1 question has a picture',
      'warnings'
    )
  })

  it('refuses a lesson too big for the panel', () => {
    expectProblem(
      change((l) => (l.studio.starter[0].children[0].source = 'x'.repeat(100001))),
      'too big for the Studio panel'
    )
  })

  it('leaves drafts alone', () => {
    const draft = change((l, task) => {
      l.draft = true
      delete task.steps
    })
    for (const result of both(draft)) expect(result.errors.join('\n')).not.toContain('steps')
  })
})

describe('a quiz with a broken options list', () => {
  it('is left to the validator, not a crash', () => {
    for (const options of [[null, { id: 'a', text: 'A' }], 'a, b']) {
      const tasks = [
        { id: 1, moduleType: 'roblox', title: 'Speed', steps: [{ text: 'Open' }] },
        { id: 2, taskType: 'quiz', title: 'Recap', options },
      ]
      const broken = { id: 'pads', type: 'composed', title: 'Pads', tasks }
      expect(() => buildPanelLesson(broken)).not.toThrow()
    }
  })
})
