// `imageExpected: true`: the author says a task should show a picture. Pictures are attached
// after upload, so without the mark a missing one looks the same as none wanted.
// `lessons validate` warns; `lessons ready` fails (docs/authoring/lessons-ready-cli.md). Pure.
import { normaliseFieldSpecs } from '../src/shared/fieldSpec.js'
import { optionPictureSource } from '../src/shared/quizPictureOptions.js'

export const IMAGE_EXPECTED_FIELDS = normaliseFieldSpecs([
  {
    name: 'imageExpected',
    type: 'boolean',
    description:
      'true: the task must show a picture before class (lessons validate warns, lessons ready fails).',
  },
])

// Markdown the child never sees as Markdown: fenced code, inline code and comments.
const NOT_SHOWN =
  /^[ \t]*(`{3,}|~{3,})[\s\S]*?(?:^[ \t]*\1|(?![\s\S]))|(`+)[^\n]*?\2|<!--[\s\S]*?-->/gm
// `![alt](url)`; the alt text may hold one level of [brackets].
const PICTURE = /!\[(?:[^[\]]|\[[^[\]]*\])*\]\(\s*[^)\s]/

const hasPicture = (text) => PICTURE.test(String(text ?? '').replace(NOT_SHOWN, ' '))

// A picture in the explainer, a recap's left pane or a quiz's picture options.
function showsPicture(task) {
  const recap = task.taskType === 'information' && task.informationType === 'recap'
  // An introduction slide shows the lesson's details, not its explainer.
  const intro = task.taskType === 'information' && task.informationType === 'introduction'
  return (
    (!intro && hasPicture(task.explainer)) ||
    (recap && hasPicture(task.leftContent)) ||
    (Array.isArray(task.options) &&
      task.options.some((o) => optionPictureSource(o)?.kind === 'image'))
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
