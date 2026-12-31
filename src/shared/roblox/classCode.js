// The class code a child types into the LaunchPad panel in Roblox Studio, and who is in the panel.
// The node (robloxCodes/{CODE}) and the panel's own fields: docs/architecture/roblox-panel.md.
// Pure and Node-safe.

// Consonants only, so no code spells a word. Q and Y are left out as easy to misread.
const LETTERS = 'BCDFGHJKLMNPRSTVWXZ'
export const CLASS_CODE_PATTERN = new RegExp(`^[${LETTERS}]{4}$`)
export const CLASS_CODE_LASTS_MS = 12 * 3_600_000
// The panel reports in every 15 s; quiet for longer than this, the tutor sees Offline.
export const PANEL_SILENT_MS = 45_000

// The oldest panel that shows everything the website sends it (docs/architecture/roblox-panel.md).
// Raise it with PANEL_VERSION in public/roblox/LaunchPad.lua when an older panel would miss something.
export const MIN_PANEL_VERSION = '1.3'

export const classCodePath = (code) => `robloxCodes/${code}`
export const isClassCode = (code) => typeof code === 'string' && CLASS_CODE_PATTERN.test(code)
export const isPanelStudent = (student) => student?.client === 'studio'

// "1.10" is newer than "1.9"; no version at all counts as old.
export function isOldPanel(student, oldest = MIN_PANEL_VERSION) {
  if (!isPanelStudent(student)) return false
  const numbers = (version) =>
    String(version ?? '')
      .split('.')
      .map(Number)
  const [has, needs] = [numbers(student.panelVersion), numbers(oldest)]
  const at = needs.findIndex((number, index) => (has[index] || 0) !== number)
  return at >= 0 && (has[at] || 0) < needs[at]
}

// A website child, or one whose panel can show a badge.
export const canSeeBadges = (student) => !isOldPanel(student, '1.2')

export function randomClassCode(random = Math.random) {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('')
}

// The session with each quiet panel's child offline: the panel cannot arm Firebase's own
// disconnect cleanup. The same object when nothing changes. `now` is server time.
export function withPanelPresence(session, now) {
  const quiet = Object.entries(session?.students ?? {}).filter(
    ([, student]) =>
      isPanelStudent(student) && student.online && now - student.panelSeenAt > PANEL_SILENT_MS
  )
  if (!quiet.length) return session
  const offline = quiet.map(([id, student]) => [id, { ...student, online: false }])
  return { ...session, students: { ...session.students, ...Object.fromEntries(offline) } }
}
