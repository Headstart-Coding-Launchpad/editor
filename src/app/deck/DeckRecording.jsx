import { useEffect, useState } from 'react'
import { onLessonUsed } from '../recording/keys'
import { createRecordingDeck } from './recordingDeck'
import { useDeckTab } from './useDeckTab'

/** The recording strip on the tutor's Stream Deck (DeckLink), from Record lesson until Stop. */
export default function DeckRecording({ uid, rec, state }) {
  const [deck] = useState(createRecordingDeck)
  const [tab, offset] = useDeckTab(uid, deck.run)
  useEffect(() => {
    tab.current?.show(deck.update({ rec, state, offset }))
  }, [tab, deck, rec, state, offset])
  useEffect(() => onLessonUsed(() => tab.current?.used()), [tab])
  return null
}
