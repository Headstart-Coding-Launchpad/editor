import StepsCard from './StepsCard.jsx'

// The website's side of a Roblox task: the steps to do in Roblox Studio, with nothing to type, run
// or check here (capabilities.studioPanel), so it never writes work and never holds up the class.
// The task's explainer card, when there is one, already shows the title above it.
export default function StudentWorkspace({ task }) {
  return <StepsCard key={task?.id} task={task} showTitle={!task?.explainer?.trim()} />
}
