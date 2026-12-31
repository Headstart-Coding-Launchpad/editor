import commonjs from '@rollup/plugin-commonjs'
import nodeResolve from '@rollup/plugin-node-resolve'
import emulators from './src/emulators.js'

// `npm run build` makes a plugin that knows only the local emulators, for the tests, outside the
// plugin's own folder so it can never be packed. `npm run release` makes the one Ryan installs: the
// live project's public web config, the same two values the website carries, from the same variables
// the website is built with.
function live() {
  const { VITE_FIREBASE_API_KEY: apiKey, VITE_FIREBASE_DATABASE_URL: database } = process.env
  if (!apiKey || !/^https:\/\/[\w.-]+\.(firebaseio\.com|firebasedatabase\.app)\/?$/.test(database))
    throw new Error('A release needs VITE_FIREBASE_API_KEY and VITE_FIREBASE_DATABASE_URL.')
  if (database.includes('//demo-')) throw new Error('A release needs the live project, not a demo.')
  return { apiKey, signIn: 'https://', database: database.replace(/\/$/, '') }
}

const plugin = (release, folder) => ({
  input: 'src/plugin.js',
  output: { file: `${folder}/plugin.js` },
  plugins: [
    {
      name: 'launchpad-config',
      resolveId: (id) => (id === 'launchpad-config' ? id : null),
      load: (id) =>
        id === 'launchpad-config'
          ? `export default ${JSON.stringify(release ? live() : emulators)}`
          : null,
    },
    nodeResolve({ browser: false, exportConditions: ['node'], preferBuiltins: true }),
    commonjs(),
    {
      name: 'emit-module-package-file',
      generateBundle() {
        this.emitFile({ fileName: 'package.json', source: '{ "type": "module" }', type: 'asset' })
      },
    },
  ],
})

// The settings page (ui/key.html), which the Stream Deck app opens as a file.
const settings = (folder) => ({
  input: 'src/settings.js',
  output: { file: `${folder}/settings.js`, format: 'iife' },
})

export default ({ configRelease }) => {
  const folder = configRelease ? 'com.headstartcoding.launchpad.sdPlugin/bin' : 'build'
  return [plugin(configRelease, folder), settings(folder)]
}
