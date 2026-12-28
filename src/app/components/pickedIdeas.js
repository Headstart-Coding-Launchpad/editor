/** The idea tab open in each CopyCodePanel (by its `rememberAs`): in memory only, never stored. */
export const pickedIdeas = new Map()
export const forgetPickedIdeas = () => pickedIdeas.clear()
