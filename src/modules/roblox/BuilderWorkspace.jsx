import StepsCard from './StepsCard.jsx'

// The Builder shows a Roblox task as the student gets it. The steps are written in the lesson file
// (docs/authoring/roblox.md); every field the Builder does not edit is kept when it saves.
export default function BuilderWorkspace({ task }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p className="te-tab-empty">
        Edit the steps, check line and hints in the lesson file (steps, checkIt, stuck).
      </p>
      <StepsCard task={task} />
    </div>
  )
}
