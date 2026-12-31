import { ROBLOX_CHECK_TYPES, describeRobloxCheck } from './checks.js'

// The checks on a Roblox task, to read: they are written in the lesson file, and the LaunchPad
// panel in Studio looks for them when the child presses Check my work.
export default function CheckEditor({ task }) {
  const checks = [task?.check ?? []].flat().filter((check) => ROBLOX_CHECK_TYPES[check?.type])
  return (
    <div className="te-tab-empty">
      Checked in Roblox Studio, when the student presses Check my work. Change these in the lesson
      file.
      <ul>
        {checks.map((check, index) => (
          <li key={index}>
            {check.type}: {describeRobloxCheck(check)}
            {check.hint && <div>Hint: {check.hint}</div>}
          </li>
        ))}
      </ul>
    </div>
  )
}
