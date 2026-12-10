// The new logo (option F, Ryan 3 Dec 2026: "LOVE IT") on every screen that carried the old
// text name: one shared <Logo>, named "Head Start Coding - LaunchPad" for screen readers, in its
// compact form (company disc, divider, rocket) below 1180px wide, the full form above.
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('firebase/auth', () => ({ signOut: vi.fn(), updatePassword: vi.fn() }))
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn() }))
vi.mock('../../firebase', () => ({ auth: {}, firestore: {} }))
vi.mock('../../../auth/useAuth', () => ({
  useAuth: () => ({ user: { uid: 't1', email: 'tutor@example.test' }, role: 'admin' }),
}))
vi.mock('../../../admin/adminSnapshots', () => ({ watchAdminSnapshotsAuth: vi.fn() }))
vi.mock('../../../admin/LessonPanel', () => ({ default: () => null }))
vi.mock('../../../admin/AppVersionFooter', () => ({ default: () => null }))
vi.mock('../../../builder/views/BuilderView', () => ({ default: () => null }))
vi.mock('../../exportWork/shareService.js', () => ({
  loadShareLink: vi.fn(async (id) =>
    id === 'gone' ? { status: 'revoked' } : { status: 'live', kind: 'turtle', title: 'Spirals' }
  ),
}))
vi.mock('../../exportWork/exporters.js', () => ({
  loadExporter: vi.fn(async () => ({ ShareView: () => <p>shared drawing</p> })),
}))

import { LOGO_NAME } from '../Logo'
import LoadingScreen from '../../../app/components/LoadingScreen'
import WaitingRoom from '../../../app/components/WaitingRoom'
import TopBar from '../../../app/components/TopBar'
import LessonCompleteScreen from '../../../app/components/LessonCompleteScreen'
import BuilderToolbar from '../../../builder/components/BuilderToolbar'
import BuilderApp from '../../../builder/App'
import AdminPortal from '../../../admin/AdminPortal'
import AccountSettings from '../../../auth/AccountSettings'
import SharedWorkView from '../../../app/views/SharedWorkView'

const logos = () => screen.getAllByRole('img', { name: LOGO_NAME })
const forms = () => logos().map((el) => el.getAttribute('data-logo'))

function setWidth(px) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
}

function inRouter(path, pattern, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={element} />
      </Routes>
    </MemoryRouter>
  )
}

const screens = {
  'the loading screen': () => render(<LoadingScreen message="Loading…" />),
  'the waiting room (every entry card)': () => render(<WaitingRoom lessonTitle="Space Quiz" />),
  'the student top bar': () => render(<TopBar lessonTitle="Space Quiz" isSolo singleRow />),
  'the tutor and presentation top bar': () => render(<TopBar lessonTitle="Space Quiz" singleRow />),
  'the lesson complete sign-off': () => render(<LessonCompleteScreen lessonTitle="Space Quiz" />),
  'the Lesson Builder toolbar': () => render(<BuilderToolbar role="admin" errors={[]} />),
  'the Admin header': () => inRouter('/admin/lessons', '/admin/:tab?/:subtab?', <AdminPortal />),
  'the Account page': () => inRouter('/account', '/account', <AccountSettings />),
}

describe('the F logo', () => {
  beforeEach(() => setWidth(1366))
  afterEach(() => localStorage.clear())

  it.each(Object.keys(screens))('shows on %s, named for screen readers', (name) => {
    screens[name]()
    expect(logos().length).toBeGreaterThan(0)
  })

  it('replaces the old text name everywhere it was', () => {
    for (const show of Object.values(screens)) {
      const { unmount } = show()
      expect(screen.queryByText(/Head Start Coding/)).toBeNull()
      unmount()
    }
  })

  it('shows on the Builder restore prompt', () => {
    localStorage.setItem('headstart_builder_current', JSON.stringify({ id: 'quiz', tasks: [] }))
    inRouter('/builder', '/builder', <BuilderApp />)
    expect(screen.getByText(/Do you want to restore it/)).toBeInTheDocument()
    expect(logos()).toHaveLength(1)
  })

  it('shows on a shared-work page and on an expired link', async () => {
    const live = inRouter('/share/abc', '/share/:id', <SharedWorkView />)
    await screen.findByText('shared drawing')
    expect(logos()).toHaveLength(1)
    live.unmount()

    inRouter('/share/gone', '/share/:id', <SharedWorkView />)
    await screen.findByText('This link has ended')
    await waitFor(() => expect(logos()).toHaveLength(1))
  })

  it('is the full logo on a PC, compact below 1180px, and the rocket alone on the student bar below 900px', () => {
    const bars = () => {
      const a = render(<TopBar lessonTitle="Space Quiz" isSolo singleRow />)
      const b = render(<BuilderToolbar role="admin" errors={[]} />)
      const got = forms()
      a.unmount()
      b.unmount()
      return got
    }
    expect(bars()).toEqual(['full', 'full'])
    setWidth(1180)
    expect(bars()).toEqual(['compact', 'compact'])
    setWidth(899)
    expect(bars()).toEqual(['rocket', 'compact'])
    setWidth(390)
    expect(bars()).toEqual(['rocket', 'compact'])
  })
})
