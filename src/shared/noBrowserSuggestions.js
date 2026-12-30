// The browser drops a list of what was typed before over a text box (old variable names, old
// quiz answers, other children's names on a tutor's screen). Switch it off on any box as it is
// focused. Boxes that set autocomplete themselves, and the sign-in ones, are left alone.
export function noBrowserSuggestions(doc = document) {
  doc.addEventListener('focusin', ({ target }) => {
    if (target.tagName !== 'INPUT' || target.hasAttribute('autocomplete')) return
    if (target.type === 'email' || target.type === 'password') return
    target.setAttribute('autocomplete', 'off')
  })
}
