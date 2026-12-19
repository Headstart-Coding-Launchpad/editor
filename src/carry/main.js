import { receive } from './receive.js'

receive({
  win: window,
  // VITE_OLD_ADDRESS is only set for a practice run.
  oldAddress:
    import.meta.env.VITE_OLD_ADDRESS || 'https://headstart-coding-launchpad.github.io/editor/',
  home: import.meta.env.BASE_URL,
})
