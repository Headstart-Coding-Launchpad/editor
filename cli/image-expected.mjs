// `imageExpected: true`: the author says a task should show a picture. Pictures are attached
// after upload, so without the mark a missing one looks the same as none wanted.
// `lessons validate` warns; `lessons ready` fails (docs/authoring/lessons-ready-cli.md). Pure.
// Needs the repo root's packages (unified, remark-parse), as the classroom's Markdown does.
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import { kindOf } from '../src/activities/real_or_ai/real_or_ai.js'
import { normaliseFieldSpecs } from '../src/shared/fieldSpec.js'
import { parseMarkdownBlocks } from '../src/shared/markdown/exampleFence.js'
import { optionPictureSource } from '../src/shared/quizPictureOptions.js'

export const IMAGE_EXPECTED_FIELDS = normaliseFieldSpecs([
  {
    name: 'imageExpected',
    type: 'boolean',
    description:
      'true: the task must show a picture before class (lessons validate warns, lessons ready fails).',
  },
])

const markdown = unified().use(remarkParse)

function drawsImage(content) {
  const nodes = [markdown.parse(content)]
  for (const node of nodes) nodes.push(...(node.children ?? []))
  const defined = new Set(nodes.map((n) => n.type === 'definition' && n.url && n.identifier))
  return nodes.some(
    (n) =>
      (n.type === 'image' && n.url) || (n.type === 'imageReference' && defined.has(n.identifier))
  )
}

// Split as MarkdownRenderer splits it: its tables and "See example" fences draw no pictures.
const hasPicture = (text) =>
  parseMarkdownBlocks(String(text ?? '')).some(
    (block) => block.type === 'markdown' && drawsImage(block.content)
  )

const isImagePair = (item) =>
  kindOf(item) === 'image' && [item?.a, item?.b].some((side) => String(side ?? '').trim())

// A picture in the text a task shows, a recap's left pane, a quiz's picture options or a
// Real or AI pair.
function showsPicture(task) {
  const recap = task.taskType === 'information' && task.informationType === 'recap'
  // An introduction slide shows the lesson's details, not its explainer.
  const intro = task.taskType === 'information' && task.informationType === 'introduction'
  // An activity with no explainer shows its description (ActivityHost).
  const text = task.taskType === 'activity' ? (task.explainer ?? task.description) : task.explainer
  return (
    (!intro && hasPicture(text)) ||
    (recap && hasPicture(task.leftContent)) ||
    (Array.isArray(task.options) &&
      task.options.some((o) => optionPictureSource(o)?.kind === 'image')) ||
    (task.activityType === 'real_or_ai' &&
      Array.isArray(task.items) &&
      task.items.some(isImagePair))
  )
}

/**
 * Adds to `warnings` any imageExpected value that is not a boolean, and to `missing` (errors or
 * warnings) one message naming every marked task that shows no picture.
 */
export function checkExpectedPictures(tasks, { warnings, missing = warnings }) {
  const without = []
  tasks.forEach((task, index) => {
    const mark = task?.imageExpected
    if (mark == null || mark === false) return
    if (mark !== true) warnings.push(`Task ${index + 1} imageExpected must be true or false`)
    if (!showsPicture(task)) {
      without.push(`task ${task.id ?? index + 1}${task.title ? ` "${task.title}"` : ''}`)
    }
  })
  if (without.length) {
    missing.push(
      `Expected pictures are missing (imageExpected) on ${without.join(', ')}: add each picture to the task, or remove imageExpected`
    )
  }
}
