import { readdirSync } from 'node:fs'

// No recorded audio is cleared for redistribution in the app. Shoreline is
// synthesized on the device. Customer recordings belong only in local storage.
const recording =
  /\.(?:aac|ac3|aif{1,2}|amr|flac|m4a|m4b|mid|midi|mp[23]|oga|ogg|opus|wav|wave|weba|wma)(?:[?#]|$)/i
function checkPath(path) {
  if (recording.test(path)) throw Error('Unapproved audio in Studio application assets: ' + path)
}
export function audioAssets() {
  return {
    name: 'studio-audio-rights',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      // The public directory bypasses Rollup and goes straight into the bundle.
      if (config.publicDir)
        for (const name of readdirSync(config.publicDir, { recursive: true })) checkPath(name)
    },
    load(id) {
      checkPath(id)
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        for (const [name, file] of Object.entries(bundle)) {
          checkPath(name)
          const body = file.type === 'chunk' ? file.code : file.source
          if (typeof body === 'string' && /data:audio\/[\w.+-]+(?:;[^,]*)?,/i.test(body))
            throw Error('Unapproved embedded audio in Studio application assets: ' + name)
        }
      },
    },
  }
}
