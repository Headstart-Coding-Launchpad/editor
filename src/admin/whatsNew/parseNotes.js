// latest.md and history.md: "## a|b" starts a section; each line under it is one note,
// its fields split by "|".
export function parseNotes(text) {
  const sections = []
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('## ')) sections.push({ head: line.slice(3).split('|'), items: [] })
    else if (line.trim()) sections.at(-1)?.items.push(line.split('|'))
  }
  return sections
}
