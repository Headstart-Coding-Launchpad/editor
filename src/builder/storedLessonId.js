import { doc, getDoc } from 'firebase/firestore'
import { firestore } from '../shared/firebase'

export const lessonIdTaken = async (id) => (await getDoc(doc(firestore, 'lessons', id))).exists()

// The stored ID a lesson brought in from outside (a restored draft, an uploaded file) may save
// over: only one the author confirms (Admin's Upload JSON wording). '' leaves Save refusing it.
export async function confirmStoredLessonId(id) {
  if (!id || !(await lessonIdTaken(id).catch(() => false))) return ''
  const ask = `A lesson with ID "${id}" already exists in Firestore.\n\nOverwrite it when you save?`
  return window.confirm(ask) ? id : ''
}
