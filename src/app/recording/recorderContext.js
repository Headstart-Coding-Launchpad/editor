import { createContext } from 'react'

/**
 * The preview's { going, past, start, carryOn, open } (RecordingPreview), or the filmed lesson's
 * { recording, lesson, keepWork } (RecordingLesson): `lesson` (a ref: the loaded lesson) and
 * `keepWork` are for Restart task. Null anywhere else.
 */
export const RecorderContext = createContext(null)
