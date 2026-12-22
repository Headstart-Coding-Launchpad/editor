import { createContext } from 'react'

/** RecordingPreview's { recording, going, past, start, carryOn, open }; null outside the preview. */
export const RecorderContext = createContext(null)
