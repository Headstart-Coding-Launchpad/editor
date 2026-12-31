import { isPanelStudent } from '../../shared/roblox/classCode'
import { panelProgress } from '../../shared/roblox/lesson'
import StepsCard from './StepsCard.jsx'

// The tutor's centre card, and StudentModal's mirror: what the student sees. There is no work on
// the website to show. `students` (the centre card only) adds what the panel children ticked.
export default function RobloxTeacherLiveView({ task, students }) {
  const progress = (students ?? [])
    .filter(isPanelStudent)
    .map((student) => panelProgress(student, task))
  const counts = progress.length > 0 && {
    of: progress.length,
    ticked: (task?.steps ?? []).map((_, index) => progress.filter((p) => p.ticks[index]).length),
  }
  return <StepsCard task={task} tutor bare={!!students} counts={counts} />
}
