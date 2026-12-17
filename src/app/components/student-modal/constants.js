// The Tools menu's edit action from the module's teacherEditCopy.action ("Edit Blocks" ->
// "Edit their blocks"); copy not worded "Edit …" falls back to plain words.
export const editToolLabel = (action) =>
  /^Edit \S/.test(action ?? '') ? `Edit their ${action.slice(5).toLowerCase()}` : 'Edit their work'

export const HIGHLIGHT_EMOJI_OPTIONS = ['✅', '❌', '❓', '💡', '⭐']

// What each highlight mark means: its button's tooltip and accessible name in the tutor's
// highlight bar (HSC Audit, Visual Review 19).
export const HIGHLIGHT_EMOJI_LABELS = {
  '✅': 'Mark as right',
  '❌': 'Mark as a mistake',
  '❓': 'Ask a question about this',
  '💡': 'Give an idea',
  '⭐': 'Mark as great work',
}
// The short word for each mark, shown on the bar beside the chosen one and in its hover label
// (sketch OK'd 17 Dec 2026).
export const HIGHLIGHT_EMOJI_WORDS = {
  '✅': 'Right',
  '❌': 'Mistake',
  '❓': 'Question',
  '💡': 'Idea',
  '⭐': 'Great work',
}
