import StepsCard from './StepsCard.jsx'

// The tutor's centre card, and StudentModal's mirror: what the student sees. There is no work on
// the website to show.
export default function RobloxTeacherLiveView({ task }) {
  return <StepsCard task={task} tutor />
}
