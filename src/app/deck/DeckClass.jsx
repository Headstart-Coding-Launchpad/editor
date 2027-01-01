import { useEffect, useRef, useState } from 'react'
import { useAnyRecording } from '../recording/recordingStore'
import { createClassDeck } from './classDeck'
import { watchPresentation } from './presentationLink'
import { useDeckTab } from './useDeckTab'

const OPEN = ['waiting', 'active', 'sandbox']

/** The class on the tutor's Stream Deck (DeckLink): from opening the lesson to End session. */
export default function DeckClass(props) {
  if (!OPEN.includes(props.session?.state)) return null // ended: its entry goes with it
  return <OpenClass key={props.sessionKey} {...props} />
}

function OpenClass({ uid, sessionKey, ...input }) {
  const tabRef = useRef(null)
  const [deck] = useState(() => createClassDeck({ show: (keys) => tabRef.current?.show(keys) }))
  const [tab, serverTimeOffset] = useDeckTab(uid, deck.run)
  const recording = useAnyRecording() || !!input.recorder?.rec
  const presentation = useRef(null)
  const [windowOpen, setWindowOpen] = useState(false)
  useEffect(() => {
    presentation.current = watchPresentation(sessionKey, {
      onOpen: setWindowOpen,
      onUsed: () => tab.current?.used(),
    })
    return () => presentation.current.stop()
  }, [sessionKey, tab])
  // Every render of the tutor view is a chance that a key has something new to show.
  useEffect(() => {
    tabRef.current = tab.current
    const askWindow = (command) => presentation.current.ask(command)
    deck.update({ ...input, serverTimeOffset, recording, windowOpen, askWindow })
  })
  useEffect(() => deck.stop, [deck])
  return null
}
