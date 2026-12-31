import { Component, Suspense, lazy } from 'react'
import { useAuth } from '../../auth/useAuth'
import { useDeckLink } from './useDeckLink'

const PAGES = {
  class: lazy(() => import('./DeckClass')),
  recording: lazy(() => import('./DeckRecording')),
}

/**
 * The page's side of a tutor's Stream Deck (docs/architecture/stream-deck.md). Draws nothing. Admin
 * accounts only for now; with no deck linked it loads nothing more and writes nothing.
 */
export default function DeckLink({ page, ...props }) {
  const { user, role } = useAuth()
  const uid = role === 'admin' ? (user?.uid ?? null) : null
  const link = useDeckLink(uid)
  if (!link) return null
  const Page = PAGES[page]
  return (
    <NeverInTheWay>
      <Suspense fallback={null}>
        <Page {...props} uid={uid} names={link.names} />
      </Suspense>
    </NeverInTheWay>
  )
}

// A fault in the deck's part leaves the keys dark, never the class page broken.
class NeverInTheWay extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err) {
    console.warn('[deck] stopped', err)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
