import { readdirSync } from 'node:fs'

import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

// Original English narration and instrumental for The Moon That Almost Missed Class.
// Approvals apply to the exact masters in the build, never to file names or user imports.
const originals = new Set([
  'dd17fc5cfb3255036257666763959e5614b84360b86d8a3998094ab263253fb5',
  '70edd689184a96517ab9722e126ef58617034cc298489a5173f742a8a7cf403c',
])
const recording =
  /\.(?:aac|ac3|aif{1,2}|amr|flac|m4a|m4b|mid|midi|mp[23]|oga|ogg|opus|wav|wave|weba|wma)(?:[?#]|$)/i
function checkPath(path, bytes) {
  if (bytes && /\.mp3$/i.test(path) && originals.has(createHash('sha256').update(bytes).digest('hex'))) return
  if (recording.test(path)) throw Error('Unapproved audio in Verso application assets: ' + path)
}
export function audioAssets() {
  return {
    name: 'verso-audio-rights',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      // The public directory bypasses Rollup and goes straight into the bundle.
      if (config.publicDir)
        for (const name of readdirSync(config.publicDir, { recursive: true })) checkPath(name)
    },
    load(id) {
      checkPath(id, /\/features\/video\/moon\/(voice|score)\.mp3(?:\?|$)/.test(id) ? readFileSync(id.split('?')[0]) : undefined)
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        for (const [name, file] of Object.entries(bundle)) {
          checkPath(name,file.type==='asset'?file.source:undefined)
          const body = file.type === 'chunk' ? file.code : file.source
          if (typeof body === 'string' && /data:audio\/[\w.+-]+(?:;[^,]*)?,/i.test(body))
            throw Error('Unapproved embedded audio in Verso application assets: ' + name)
        }
      },
    },
  }
}
