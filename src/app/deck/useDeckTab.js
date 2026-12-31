import { useEffect, useRef, useState } from 'react'
import { useLatestRef } from '../hooks/useLatestRef'
import { createDeckTab } from './deckTab'

/** This page's entry on the deck while mounted: `[tabRef, offset]`, `offset` = server time - ours. */
export function useDeckTab(uid, run) {
  const tab = useRef(null)
  const latest = useLatestRef(run)
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const mine = createDeckTab({
      uid,
      run: (press) => latest.current(press),
      onOffset: setOffset,
    })
    tab.current = mine
    return () => {
      tab.current = null
      mine.close()
    }
  }, [uid, latest])
  return [tab, offset]
}
