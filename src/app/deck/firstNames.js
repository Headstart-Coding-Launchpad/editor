import { NAME_MAX } from './deckData'

/** At most `max` UTF-16 units (what the rules count), never half an emoji. */
export function clip(text, max) {
  const letters = [...text]
  while (letters.join('').length > max) letters.pop()
  return letters.join('')
}

const firstWord = (name) =>
  String(name ?? '')
    .replace(/\p{Cc}/gu, ' ')
    .trim()
    .split(/\s+/)[0] || 'Someone'

/**
 * Every child's first name for a key, by id. Two with the same one are "Maya" and "Maya 2", in the
 * order they joined, whoever is on the key at the time.
 */
export function firstNames(students) {
  const joined = [...students].sort(
    (a, b) =>
      (a.joinedAt ?? 0) - (b.joinedAt ?? 0) ||
      String(a.anonymousId).localeCompare(String(b.anonymousId))
  )
  const seen = new Map()
  const names = new Map()
  for (const { anonymousId, displayName } of joined) {
    const name = clip(firstWord(displayName), NAME_MAX - 4)
    const count = (seen.get(name.toLocaleLowerCase()) ?? 0) + 1
    seen.set(name.toLocaleLowerCase(), count)
    names.set(anonymousId, count > 1 ? `${name} ${count}` : name)
  }
  return names
}
