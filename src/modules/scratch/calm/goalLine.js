// The folded task card (calm Scratch, beside the blocks): what stands in for it. Pure.
import { hintPlainText } from '../../../shared/hintPlainText.js'

const LEADING_EMOJI =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u200d|\ufe0f)*/u

export function leadingEmoji(text) {
  return String(text ?? '').match(LEADING_EMOJI)?.[0] ?? ''
}

// The goal in one line: the first line of the instructions with words in it, after the title's
// emoji. Code and pictures are skipped; with no words at all, the title.
export function goalLine(title, explainer) {
  const lines = String(explainer ?? '')
    .replace(/```[\s\S]*?(```|$)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .split('\n')
  const goal = lines.map(hintPlainText).find((line) => /[\p{L}\p{N}]/u.test(line))
  if (!goal) return String(title ?? '')
  return leadingEmoji(goal) ? goal : `${leadingEmoji(title)} ${goal}`.trim()
}
