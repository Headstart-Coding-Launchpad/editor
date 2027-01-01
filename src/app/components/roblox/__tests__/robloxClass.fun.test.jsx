import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentGrid from '../../StudentGrid'
import TaskNavigator from '../../TaskNavigator'
import { robloxTaskLine } from '../../../robloxRows.js'

vi.mock('../../StudentModal', () => ({
  default: ({ student, onSendHint, onNudge }) => (
    <div data-testid="website-window">
      {student.displayName}
      {onSendHint && <button>Hint</button>}
      {onNudge && <button>Nudge</button>}
    </div>
  ),
}))

// The Fun moment: a class building in Roblox Studio, seen from the tutor's page as it happens. The
// child ticks a step, says they are stuck, hears "on it", and says done; next to them is a child
// on the website.
const lesson = {
  id: 'pads',
  type: 'composed',
  title: 'Speed Pads',
  tasks: [
    {
      id: 1,
      moduleType: 'roblox',
      title: 'Make the pad speed you up',
      steps: [
        { text: 'Open PadScript' },
        { text: 'Type this line', code: 'humanoid.WalkSpeed = 40' },
        { text: 'Press Play' },
      ],
    },
  ],
}
const session = { state: 'active', currentTaskId: 1 }
const priya = {
  anonymousId: 'p',
  displayName: 'Priya',
  client: 'studio',
  panelVersion: '1.3',
  online: true,
}
const leo = {
  anonymousId: 'l',
  displayName: 'Leo',
  client: 'studio',
  panelVersion: '1.3',
  online: true,
  panelSteps: { 1: { ticks: [true, true, true], doneAt: 5 } },
}
const sam = { anonymousId: 's', displayName: 'Sam', online: true, windowFocused: false }
const stuck = { ...priya, needsHelp: true, panelSteps: { 1: { ticks: [true, false, false] } } }

const handlers = () => ({
  onGoLive: vi.fn(),
  onDismissHelp: vi.fn(),
  onHelpSeen: vi.fn(),
  onRename: vi.fn(),
  onRemove: vi.fn(),
  onSendMessage: vi.fn(),
  onSendHint: vi.fn(),
  onNudgeStudent: vi.fn(),
  onThumbsUpStudent: vi.fn(),
  onDecideBadge: vi.fn(),
  onRequestFullscreenStudent: vi.fn(),
})
const grid = (students, on = handlers()) => (
  <StudentGrid students={students} lesson={lesson} session={{ ...session }} {...on} />
)
const rowOf = (name) =>
  screen.getAllByTestId('student-row').find((row) => row.dataset.studentName === name)

describe('a Roblox class on the tutor’s page', () => {
  it('follows a child from a tick, to stuck, to on it, to says done', () => {
    const on = handlers()
    const ticked = { ...priya, panelSteps: { 1: { ticks: [true, false, false] } } }
    const { rerender } = render(grid([ticked, leo, sam], on))
    expect(rowOf('Priya')).toHaveTextContent('1/3 steps')
    expect(rowOf('Leo')).toHaveTextContent('3/3 steps')
    expect(rowOf('Leo')).toHaveTextContent('Says done')
    expect(rowOf('Leo')).not.toHaveTextContent('Finished')
    expect(rowOf('Sam')).toHaveTextContent('on the website')
    expect(rowOf('Sam')).not.toHaveTextContent('Away')
    expect(screen.getByTestId('student-list-summary')).toHaveTextContent('1 says done')

    rerender(grid([stuck, leo, sam], on))
    expect(rowOf('Priya')).toHaveTextContent('Needs help')
    expect(rowOf('Priya')).toHaveTextContent('Stuck after step 1 of 3')
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: "I'm on it" }))
    expect(on.onHelpSeen).toHaveBeenCalledWith('p')

    // The tutor's page reloads: the child was told, so the card still says so.
    rerender(<div />)
    rerender(grid([{ ...stuck, helpSeenAt: 9 }, leo, sam], on))
    expect(rowOf('Priya')).toHaveTextContent("You're helping")
  })

  it('opens a panel child on their steps, live, with what the tutor can do', () => {
    const on = handlers()
    const { rerender } = render(grid([stuck, leo], on))
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    expect(on.onHelpSeen).toHaveBeenCalledWith('p')
    const card = screen.getByRole('dialog', { name: 'Priya' })
    const steps = within(card).getAllByRole('listitem')
    expect(steps[0]).toHaveTextContent('Ticked')
    expect(steps[1]).not.toHaveTextContent('Ticked')
    expect(steps[1]).toHaveTextContent('humanoid.WalkSpeed = 40')
    rerender(grid([{ ...stuck, panelSteps: { 1: { ticks: [true, true, false] } } }, leo], on))
    expect(within(card).getAllByRole('listitem')[1]).toHaveTextContent('Ticked')
    fireEvent.click(within(card).getByRole('button', { name: 'Helped ✓' }))
    expect(on.onDismissHelp).toHaveBeenCalledWith('p')
    fireEvent.click(within(card).getByRole('button', { name: 'Next student' }))
    expect(screen.getByRole('dialog', { name: 'Leo' })).toHaveTextContent('Says done')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('puts the tutor’s written hint in the child’s panel, and says when it is there', async () => {
    const on = handlers()
    const { rerender } = render(grid([stuck, leo], on))
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const card = screen.getByRole('dialog', { name: 'Priya' })
    const box = within(card).getByRole('textbox', { name: 'Hint for Priya' })
    const send = within(card).getByRole('button', { name: 'Send hint' })
    expect(send).toBeDisabled()
    fireEvent.change(box, { target: { value: ' Line 5 goes inside the function. ' } })
    fireEvent.click(send)
    expect(on.onSendHint).toHaveBeenCalledWith('p', 'Line 5 goes inside the function.', 1)
    expect(box).toHaveValue('')

    // Sent, but the panel has not shown it yet; then it has.
    const hint = { text: 'Line 5 goes inside the function.', taskId: '1', at: 5 }
    const sent = { ...stuck, teacherHint: hint }
    rerender(grid([sent, leo], on))
    expect(within(card).getByRole('status')).toHaveTextContent(/^Sent at/)
    rerender(grid([{ ...sent, studentHint: { ...hint, source: 'override' } }, leo], on))
    expect(within(card).getByRole('status')).toHaveTextContent(
      /On their panel since .*“Line 5 goes inside the function.”/
    )
  })

  it('drops a half-typed hint when the class moves on, so it cannot go to the next task', () => {
    const tasks = [...lesson.tasks, { ...lesson.tasks[0], id: 2, title: 'Make it glow' }]
    const on = handlers()
    const view = (currentTaskId) => (
      <StudentGrid
        students={[stuck]}
        lesson={{ ...lesson, tasks }}
        session={{ ...session, currentTaskId }}
        {...on}
      />
    )
    const { rerender } = render(view(1))
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const box = () => screen.getByRole('textbox', { name: 'Hint for Priya' })
    fireEvent.change(box(), { target: { value: 'Line 5' } })
    rerender(view(2))
    expect(box()).toHaveValue('')
  })

  it('says when a child is on the old panel, which cannot show a hint', () => {
    render(grid([{ ...stuck, panelVersion: '1.0' }]))
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const card = screen.getByRole('dialog', { name: 'Priya' })
    expect(card).toHaveTextContent('Old panel: it can’t show hints, slides or badges.')
    expect(within(card).queryByRole('textbox')).toBeNull()
    expect(within(card).queryByRole('button', { name: /Award badge/ })).toBeNull()
  })

  it('still sends hints to a 1.1 panel, which cannot show a badge', () => {
    render(grid([{ ...stuck, panelVersion: '1.1' }]))
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const card = screen.getByRole('dialog', { name: 'Priya' })
    expect(card).toHaveTextContent('Old panel: it can’t show the opening slide or badges.')
    expect(within(card).getByRole('textbox', { name: 'Hint for Priya' })).toBeVisible()
    expect(within(card).queryByRole('button', { name: /Award badge/ })).toBeNull()
  })

  // The Fun moment: a child building in Roblox Studio earns a badge like everyone else.
  it('awards a badge to a panel child, from their window or with the class', () => {
    const on = handlers()
    const badges = { p: { quiz_master: { status: 'awarded', decidedAt: 1 } } }
    render(
      <StudentGrid
        students={[stuck, leo, sam]}
        lesson={lesson}
        session={{ ...session, badges }}
        {...on}
      />
    )
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const card = screen.getByRole('dialog', { name: 'Priya' })
    expect(card).toHaveTextContent('Quiz Master')
    fireEvent.click(within(card).getByRole('button', { name: '🏅 Award badge' }))
    fireEvent.click(screen.getByRole('button', { name: /Bug Hunter/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Award/ }))
    expect(on.onDecideBadge).toHaveBeenCalledWith(
      'p',
      'bug_hunter',
      expect.objectContaining({ status: 'awarded', source: 'manual' }),
      expect.anything()
    )
  })

  it('picks panel children with the class, but never puts one on Show it', () => {
    const onShowIt = vi.fn(() => Promise.resolve())
    const old = { ...leo, anonymousId: 'o', displayName: 'Omar', panelVersion: '1.1' }
    render(grid([priya, old, sam], { ...handlers(), onShowIt }))
    fireEvent.click(screen.getByRole('button', { name: /More class actions/ }))
    fireEvent.click(screen.getByRole('button', { name: /☑ Select/ }))
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    expect(screen.getByRole('toolbar')).toHaveTextContent('2 selected')
    fireEvent.click(screen.getByRole('button', { name: /📺 Show it/ }))
    expect(onShowIt).toHaveBeenCalledWith(['s'])
  })

  it('offers a panel child only what the panel can show; a website child keeps the rest', () => {
    render(grid([leo, sam]))
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Leo' }))
    const items = () => screen.getAllByRole('menuitem').map((item) => item.textContent)
    expect(items().join()).toMatch(/Rename student/)
    expect(items().join()).toMatch(/Award badge/)
    expect(items().join()).not.toMatch(/hint|Message|fullscreen/i)
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Sam' }))
    expect(items().join()).toMatch(/Message/)
  })

  // The Fun moment: Priya is typing in Roblox Studio and the tutor sees her script grow, before she
  // checks it; she presses Check my work, reads the same hint the tutor sees, and gets it right.
  it('follows a child’s script live, then the hint they are reading, then Correct', () => {
    const check = { type: 'script_line', script: 'PadScript', line: 'humanoid.WalkSpeed = 40' }
    const checked = { ...lesson, tasks: [{ ...lesson.tasks[0], check }] }
    const view = (student) => (
      <StudentGrid students={[student]} lesson={checked} session={{ ...session }} {...handlers()} />
    )
    const typing = {
      ...priya,
      currentFiles: { 'Pad › PadScript': 'local pad = script.Parent', Lights: 'print("on")' },
      currentActiveFile: 'Pad › PadScript',
    }
    const { rerender } = render(view(typing))
    fireEvent.mouseEnter(rowOf('Priya'))
    fireEvent.click(within(rowOf('Priya')).getAllByRole('button', { name: /Open Priya/ })[0])
    const card = screen.getByRole('dialog', { name: 'Priya' })
    const code = () => within(card).getByRole('tabpanel')
    const tab = (name) => within(card).getByRole('tab', { name })
    expect(card).toHaveTextContent('Live, before they check')
    expect(tab('PadScript, open in Studio')).toHaveAttribute('aria-selected', 'true')
    expect(code()).toHaveTextContent('local pad = script.Parent')
    const more = 'local pad = script.Parent\nhumanoid.WalkSpeed ='
    const next = { ...typing, currentFiles: { ...typing.currentFiles, 'Pad › PadScript': more } }
    rerender(view(next))
    expect(code()).toHaveTextContent('humanoid.WalkSpeed =')

    // They open the other script: the tutor's window goes with them, until the tutor picks a tab.
    const lights = { ...next, currentActiveFile: 'Lights' }
    rerender(view(lights))
    expect(code()).toHaveTextContent('print("on")')
    fireEvent.click(tab('PadScript'))
    rerender(view({ ...lights, currentActiveFile: 'another script' }))
    expect(code()).toHaveTextContent('local pad')
    expect(card).toHaveTextContent('They have another script open')

    const text = 'Type your line above `end`.'
    const missed = {
      ...next,
      lastRunStatus: 'success',
      lastRunAt: 5,
      checkPassed: false,
      studentHint: { text, source: 'check', failStreak: 1, taskId: '1', at: 5 },
    }
    rerender(view(missed))
    expect(rowOf('Priya')).toHaveTextContent('Not yet')
    const seen = within(card).getByTestId('student-hint-panel')
    expect(seen).toHaveTextContent('student is seeing this')
    expect(seen).toHaveTextContent('Type your line above end.')
    rerender(
      view({
        ...missed,
        lastRunAt: 9,
        checkPassed: true,
        studentHint: null,
        panelSteps: { 1: { ticks: [true, true, false], doneAt: 9 } },
      })
    )
    expect(within(card).getByTestId('student-hint-panel')).toHaveTextContent('Correct!')
    expect(rowOf('Priya')).toHaveTextContent('Passed')
  })

  it('says a 1.2 panel cannot check or send scripts, and still sends it hints', () => {
    render(grid([{ ...stuck, panelVersion: '1.2' }]))
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const card = screen.getByRole('dialog', { name: 'Priya' })
    expect(card).toHaveTextContent('Old panel: it can’t check their work or send their scripts.')
    expect(within(card).queryByRole('tabpanel')).toBeNull()
    expect(within(card).getByRole('button', { name: /Award badge/ })).toBeVisible()
    expect(within(card).getByRole('textbox', { name: 'Hint for Priya' })).toBeVisible()
  })

  // The Fun moment: the tutor taps the very line, and it lands on the child's own panel; the tutor
  // sees it arrive, sees them look, and sees them put it right.
  it('points a child at a line, follows it when it moves, and says when they change it', () => {
    const onPointAt = vi.fn()
    const pad = ['local pad = script.Parent', '', 'pad.Touched:Connect(f)', 'pad.Walkspeed = 40']
    const coding = {
      ...priya,
      panelVersion: '1.4',
      currentFiles: { 'Pad › PadScript': pad.join('\n') },
      currentActiveFile: 'Pad › PadScript',
    }
    const view = (student) => (
      <StudentGrid
        students={[student]}
        lesson={lesson}
        session={{ ...session }}
        {...handlers()}
        onPointAt={onPointAt}
      />
    )
    const { rerender } = render(view(coding))
    fireEvent.mouseEnter(rowOf('Priya'))
    fireEvent.click(within(rowOf('Priya')).getAllByRole('button', { name: /Open Priya/ })[0])
    const card = screen.getByRole('dialog', { name: 'Priya' })
    expect(card).toHaveTextContent('Click any line to point Priya at it.')
    fireEvent.click(within(card).getByRole('button', { name: 'Point at line 4' }))
    expect(onPointAt).toHaveBeenCalledWith('p', {
      id: expect.any(String),
      file: 'Pad › PadScript',
      line: 4,
      text: 'pad.Walkspeed = 40',
      taskId: '1',
      at: expect.any(Number),
    })

    const teacherPointer = onPointAt.mock.calls[0][1]

    // Words selected somewhere else must not swallow a press; a drag over the code is still a copy.
    const elsewhere = document.body.appendChild(document.createElement('p'))
    elsewhere.textContent = 'selected'
    window.getSelection().selectAllChildren(elsewhere)
    onPointAt.mockClear()
    const here = within(card).getByRole('button', { name: 'Point at line 3' })
    fireEvent.click(here, { detail: 1 })
    expect(onPointAt).toHaveBeenCalledTimes(1)
    const row = here.parentElement
    fireEvent.click(row.lastChild, { detail: 1 })
    expect(onPointAt).toHaveBeenCalledTimes(2)
    window.getSelection().selectAllChildren(row.lastChild)
    fireEvent.click(row.lastChild, { detail: 1 })
    expect(onPointAt).toHaveBeenCalledTimes(2)
    window.getSelection().removeAllRanges()
    elsewhere.remove()

    const status = () => within(card).getByRole('status')
    const pointed = () => within(card).queryByTestId('pointed-line')
    const sent = { ...coding, teacherPointer }
    rerender(view(sent))
    expect(status()).toHaveTextContent(/Line 4 · Sent \d\d:\d\d/)
    expect(pointed()).toHaveTextContent('pad.Walkspeed = 40')
    const told = (state, line = 4) => ({
      ...sent,
      studentPointer: { to: teacherPointer.id, state, line, at: 5 },
    })
    rerender(view(told('shown')))
    expect(status()).toHaveTextContent(/Line 4 ✓ On their panel \d\d:\d\d/)

    // They add a line above it: the mark goes down with the words.
    const moved = { 'Pad › PadScript': ['-- my pad', ...pad].join('\n') }
    rerender(view({ ...told('seen'), currentFiles: moved }))
    expect(status()).toHaveTextContent(/Line 5 · Seen it/)
    expect(pointed()).toHaveAttribute('data-line', '5')
    fireEvent.click(within(card).getByRole('button', { name: 'Stop pointing' }))
    expect(onPointAt).toHaveBeenLastCalledWith('p', null)

    const fixed = { 'Pad › PadScript': pad.join('\n').replace('Walkspeed', 'WalkSpeed') }
    rerender(view({ ...told('changed'), currentFiles: fixed }))
    expect(status()).toHaveTextContent('They changed line 4')
    expect(pointed()).toBeNull()
    expect(within(card).queryByRole('button', { name: 'Stop pointing' })).toBeNull()
  })

  it('still shows a 1.3 panel’s scripts, but cannot point at a line there', () => {
    const files = { currentFiles: { PadScript: 'print(1)' } }
    render(
      grid([{ ...stuck, ...files, panelVersion: '1.3' }], { ...handlers(), onPointAt: vi.fn() })
    )
    fireEvent.click(within(rowOf('Priya')).getByRole('button', { name: 'Help Priya' }))
    const card = screen.getByRole('dialog', { name: 'Priya' })
    expect(card).toHaveTextContent('Old panel: it can’t show the line you point at.')
    expect(within(card).getByRole('tabpanel')).toHaveTextContent('print(1)')
    expect(within(card).queryByRole('button', { name: /Point at/ })).toBeNull()
  })

  it('counts who says done in the task list, and has no Sandbox button without a sandbox', () => {
    const students = [leo, stuck, sam]
    render(
      <TaskNavigator
        tasks={lesson.tasks}
        currentTaskId={1}
        session={session}
        students={students}
        taskLine={(task, current) => robloxTaskLine(lesson, task, students, current)}
      />
    )
    expect(screen.getByText('1 says done · 3 here')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sandbox' })).toBeNull()
  })
})
