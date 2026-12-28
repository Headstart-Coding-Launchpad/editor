// Task fields that don't belong to one module or activity, as data (./fieldSpec.js): the common
// fields every task can carry, and the non-module task types. Module definitions declare their
// own fields (`taskFields`) and activities theirs (`fields`); `lessons capabilities` lists all
// three so lesson tooling doesn't keep its own field lists. Pure.
import { normaliseFieldSpecs } from './fieldSpec.js'

const specs = (list, where) => normaliseFieldSpecs(list, { where })

export const COMMON_TASK_FIELDS = specs(
  [
    { name: 'id', type: 'string', required: true },
    { name: 'title', type: 'string', authored: true },
    {
      name: 'explainer',
      type: 'string',
      authored: true,
      description: 'Markdown shown to the student (a quiz question for quizzes).',
    },
    { name: 'description', type: 'string', authored: true },
    {
      name: 'taskType',
      type: 'string',
      description: 'information, quiz, code_arrange, activity; omitted for module tasks.',
    },
    {
      name: 'moduleType',
      type: 'string',
      description: 'The workspace module in composed lessons.',
    },
    { name: 'activityType', type: 'string', description: 'With taskType: activity.' },
    { name: 'quizType', type: 'string', description: 'With taskType: quiz.' },
    {
      name: 'check',
      type: 'object',
      authored: true,
      description: 'Completion check (one or a list).',
    },
    { name: 'feedbackChecks', type: 'array', authored: true },
    {
      name: 'taskActivity',
      type: 'string',
      authored: true,
      description:
        'Teacher-only Lesson Format Glossary type, e.g. "Code Task, Debug Code Task" (see taskActivity in capabilities).',
    },
    {
      name: 'badgeHints',
      type: 'object',
      description: '{ suggest: [badgeId], suppress: [badgeId] } (docs/authoring/badges.md).',
    },
    {
      name: 'intent',
      type: 'string',
      authored: true,
      description: 'What the task should do; required while the lesson is a draft.',
    },
    { name: 'topicLinks', type: 'array' },
    { name: 'estimatedMinutes', type: 'number' },
    { name: 'priority', type: 'string' },
    {
      name: 'taskMode',
      type: 'string',
      values: ['both', 'live', 'solo'],
      description: 'Where the task shows: both (the default), live or solo.',
    },
    { name: 'allowSharing', type: 'boolean' },
    {
      name: 'mustSee',
      type: 'boolean',
      description:
        'true: the tutor gets a "Skip this?" confirm before the class moves past this task without having been on it (any task type).',
    },
    {
      name: 'highlight',
      type: 'string',
      description:
        "A control to pulse when the task opens, e.g. run, stop, green_flag, costumes_tab, category:Motion (also { target }); capabilities lists each module's highlightTargets.",
    },
    {
      name: 'recordingPart',
      type: 'object',
      description:
        "{ start, pause?, end }: this task's part of the lesson's recordingUrl video, played beside the task in solo mode. pause stops it for the child's go before the ending. Each is seconds (754) or a clock time in quotes (12:34).",
    },
    {
      name: 'script',
      type: 'array',
      authored: true,
      description:
        "The tutor's words for recording this task, one line at a time, shown only in recording mode (docs/authoring/recording.md). Students never see it.",
      itemFields: [
        { name: 'say', type: 'string', required: true, authored: true },
        {
          name: 'add',
          type: 'string',
          authored: true,
          description: 'The code as it stands once this line is typed (about 6 lines).',
        },
      ],
    },
    {
      name: 'peerHints',
      type: 'array',
      authored: true,
      description:
        'Extra preset hints a classmate can send when helping on this task (peer help); up to 6 short strings (60 characters).',
    },
    {
      name: 'sideQuests',
      type: 'array',
      authored: true,
      description:
        'Up to 3 optional, unchecked side-quests a student can open once they pass this code task (python, turtle, html); each runs in its own scratch editor and never changes the task code.',
      itemFields: [
        { name: 'title', type: 'string', required: true, authored: true },
        { name: 'kind', type: 'string', values: ['challenge', 'debug', 'predict'] },
        { name: 'explainer', type: 'string', authored: true },
        { name: 'starter', type: 'string', authored: true },
      ],
    },
  ],
  'COMMON_TASK_FIELDS'
)

// Task types that aren't a module or an activity. Groups are containers, not tasks.
export const TASK_TYPE_FIELDS = Object.freeze({
  information: specs(
    [
      {
        name: 'informationType',
        type: 'string',
        values: ['standard', 'recap', 'introduction', 'badges'],
      },
      {
        name: 'explainer',
        type: 'string',
        required: true,
        authored: true,
        description: 'Required unless informationType is introduction or badges.',
      },
      { name: 'leftContent', type: 'string', authored: true, description: 'Recap only.' },
    ],
    'TASK_TYPE_FIELDS.information'
  ),
  group: specs(
    [
      { name: 'id', type: 'string', required: true },
      { name: 'type', type: 'string', required: true, values: ['group'] },
      { name: 'title', type: 'string', authored: true },
      { name: 'subtasks', type: 'array', required: true },
    ],
    'TASK_TYPE_FIELDS.group'
  ),
})

// `codeStages` for a module whose stages carry `payload` (FieldSpecs besides label/role).
export function codeStagesField(payload) {
  return {
    name: 'codeStages',
    type: 'array',
    authored: true,
    description: 'Starter / Support / Complete stages.',
    itemFields: [
      { name: 'label', type: 'string', required: true, authored: true },
      { name: 'role', type: 'string', values: ['starter', 'support', 'complete'] },
      ...payload,
    ],
  }
}
