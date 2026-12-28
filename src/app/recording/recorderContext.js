import { createContext } from 'react'

/**
 * RecordingPreview's { recording, going, past, start, carryOn, open }; null outside the preview.
 * Also, for Restart task: `lesson` (a ref: the loaded lesson, kept over it) and `keepWork`.
 */
export const RecorderContext = createContext(null)
