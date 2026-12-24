// onClick for a container: a pointer-clicked button lets go of focus, so Space can't press it again.
export const blurClickedButton = (e) => e.detail && e.target.closest('button')?.blur()
