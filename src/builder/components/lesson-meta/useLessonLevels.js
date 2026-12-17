import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { firestore } from '../../../shared/firebase'
import {
  getLessonLevelRef,
  getLessonLevelScope,
  LEVEL_COLLECTION,
  normalizeLevelRecord,
} from '../../../shared/lessonLevels'

// The levels a lesson can sit in (its scope's, in order) and setLevel(id), for Lesson Details
// and the new lesson's details card (LessonDetailsCard.jsx).
export function useLessonLevels(lesson, onUpdate) {
  const [levels, setLevels] = useState([])
  const [levelsError, setLevelsError] = useState(null)

  useEffect(() => {
    return onSnapshot(
      collection(firestore, LEVEL_COLLECTION),
      (snap) => {
        setLevels(snap.docs.map((d) => normalizeLevelRecord({ id: d.id, ...d.data() })))
        setLevelsError(null)
      },
      (err) => {
        setLevels([])
        setLevelsError(err.message)
      }
    )
  }, [])

  function setLevel(levelId) {
    const level = levels.find((item) => item.id === levelId)
    if (!level) {
      onUpdate((prev) => ({ ...prev, levelId: undefined, levelRef: undefined, level: undefined }))
      return
    }
    onUpdate((prev) => ({
      ...prev,
      levelId: level.id,
      levelRef: { id: level.id, scopeType: level.scopeType, scopeId: level.scopeId },
      level: level.title,
    }))
  }

  const scope = getLessonLevelScope(lesson)
  const availableLevels = levels
    .filter((level) => level.scopeType === scope.scopeType && level.scopeId === scope.scopeId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  return {
    levels,
    levelsError,
    scope,
    availableLevels,
    levelRef: getLessonLevelRef(lesson),
    setLevel,
  }
}
