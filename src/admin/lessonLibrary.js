// Admin > Lessons: how the library is grouped (levels, then a stock lesson with its Solo
// Challenges and class forks) and searched. Pure: no Firebase, no React.
import { getLessonLevelRef, levelTitleFromLesson } from '../shared/lessonLevels'
import { compareLessonsInLevel, formatLessonLabel, sortLessons } from '../shared/lessonOrder'

const UNASSIGNED_LEVEL_ID = '__unassigned__'
const LEGACY_ICON_LABELS = { star: '⭐' }

// The search box by the Lessons heading (sketch OK'd 17 Dec 2026): any word of the title, the
// "N · Title" label or the ID, case and spaces ignored.
export function lessonMatchesSearch(lesson, text) {
  const words = String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  const hay =
    `${formatLessonLabel(lesson)} ${lesson?.title ?? ''} ${lesson?.id ?? ''}`.toLowerCase()
  return words.every((word) => hay.includes(word))
}

// A Solo Challenge lists under its parent, so it takes the parent's level when the parent is
// loaded (a companion often has no levelId of its own).
function levelSourceLesson(lesson, lessonsById) {
  const parent = lesson?.companionOf ? lessonsById.get(lesson.companionOf) : null
  return parent && parent.id !== lesson.id ? parent : lesson
}

export function makeLevelBuckets(lessons, levels) {
  const lessonBuckets = new Map()
  const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson]))
  for (const lesson of lessons) {
    const levelLesson = levelSourceLesson(lesson, lessonsById)
    const level = findLessonLevel(levelLesson, levels)
    const fallbackTitle = levelTitleFromLesson(levelLesson, levels)
    const bucketId = level?.id ?? (fallbackTitle ? `legacy:${fallbackTitle}` : UNASSIGNED_LEVEL_ID)
    if (!lessonBuckets.has(bucketId)) {
      lessonBuckets.set(bucketId, {
        id: bucketId,
        level,
        title: level?.title ?? fallbackTitle ?? 'No level',
        icon: level?.icon ?? '',
        color: level?.color ?? '#9ca3af',
        order: level?.order ?? Number.MAX_SAFE_INTEGER,
        lessons: [],
      })
    }
    lessonBuckets.get(bucketId).lessons.push(lesson)
  }

  for (const level of levels) {
    if (!lessonBuckets.has(level.id)) {
      lessonBuckets.set(level.id, {
        id: level.id,
        level,
        title: level.title,
        icon: level.icon,
        color: level.color,
        order: level.order ?? 0,
        lessons: [],
      })
    }
  }

  return [...lessonBuckets.values()]
    .sort((a, b) => {
      if (a.id === UNASSIGNED_LEVEL_ID) return 1
      if (b.id === UNASSIGNED_LEVEL_ID) return -1
      const order = (a.order ?? 0) - (b.order ?? 0)
      if (order !== 0) return order
      return String(a.title).localeCompare(String(b.title))
    })
    .map((bucket) => ({
      ...bucket,
      // Within a level: lessonNumber, then title; Solo Challenges right after their parent.
      lessons: sortLessons(bucket.lessons, { getLevelKey: () => null }),
    }))
}

export function displayLevelIcon(icon) {
  return LEGACY_ICON_LABELS[icon] ?? icon ?? ''
}

function findLessonLevel(lesson, levels) {
  const ref = getLessonLevelRef(lesson)
  if (!ref?.id) return null
  return levels.find((level) => level.id === ref.id) ?? null
}

export function openCount(items) {
  return items.filter((item) => !item.archived && !item.resolvedAt).length
}

export function isLessonFork(lesson) {
  return Boolean(lesson?.fork?.sourceLessonId)
}

export function isSoloCompanion(lesson) {
  return Boolean(lesson?.companionOf)
}

export function isFamilyChild(lesson) {
  return isLessonFork(lesson) || isSoloCompanion(lesson)
}

// Level counts show stock lessons only — class forks and solo companions hang off them.
export function formatLessonCount(lessons) {
  const count = lessons.filter((lesson) => !isFamilyChild(lesson)).length
  return `${count} ${count === 1 ? 'lesson' : 'lessons'}`
}

function getFamilySourceId(lesson) {
  return lesson?.fork?.sourceLessonId ?? lesson?.companionOf ?? null
}

export function getForkClassLabel(lesson, classes) {
  if (!isLessonFork(lesson)) return 'Stock'
  const cls = classes.find((item) => item.id === lesson.fork.classId)
  return cls?.name ?? lesson.fork.className ?? lesson.fork.classId ?? 'Class fork'
}

// Under a stock lesson: its Solo Challenges (by title), then its class forks (by class name).
function sortFamilyChildren(children) {
  const companions = children.filter((child) => !isLessonFork(child))
  const forks = children.filter(isLessonFork)
  return [
    ...sortLessons(companions, { getLevelKey: () => null }),
    ...forks.sort((a, b) =>
      String(a.fork?.className ?? a.title).localeCompare(String(b.fork?.className ?? b.title))
    ),
  ]
}

export function makeLessonFamilyGroups(lessons) {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]))
  const childrenBySource = new Map()
  const families = []

  for (const lesson of lessons) {
    if (!isFamilyChild(lesson)) continue
    const sourceId = getFamilySourceId(lesson)
    if (!childrenBySource.has(sourceId)) childrenBySource.set(sourceId, [])
    childrenBySource.get(sourceId).push(lesson)
  }

  // Stock lessons in the shared lesson order (lessonNumber, then title).
  const stockLessons = lessons
    .filter((lesson) => !isFamilyChild(lesson))
    .sort(compareLessonsInLevel)

  for (const lesson of stockLessons) {
    const children = sortFamilyChildren(childrenBySource.get(lesson.id) ?? [])
    families.push({
      id: lesson.id,
      title: lesson.title ?? lesson.id,
      items: [lesson, ...children],
    })
    childrenBySource.delete(lesson.id)
  }

  // Forks and companions whose source isn't in this level, in the shared order of their
  // first member.
  const orphanFamilies = [...childrenBySource].map(([sourceId, children]) => {
    const items = sortFamilyChildren(children)
    const source = byId.get(sourceId)
    return {
      id: sourceId,
      title: source?.title ?? children[0]?.fork?.sourceLessonTitle ?? sourceId,
      items,
    }
  })
  orphanFamilies.sort((a, b) => compareLessonsInLevel(a.items[0], b.items[0]))

  return [...families, ...orphanFamilies]
}
