// Loaded once per page and cached, since YouTube's IFrame API script defines a single
// global callback (window.onYouTubeIframeAPIReady) that every player instance shares.
// Resolves null when the script can't load (offline, or YouTube blocked); the next call retries.
let youTubeApiPromise = null
export function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (youTubeApiPromise) return youTubeApiPromise
  youTubeApiPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous()
      resolve(window.YT)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      youTubeApiPromise = null
      script.remove()
      resolve(null)
    }
    document.head.appendChild(script)
  })
  return youTubeApiPromise
}
