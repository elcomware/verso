import { readdirSync } from 'node:fs'

import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

// Original English narration and instrumental for The Moon That Almost Missed Class.
// Approvals apply to the exact masters in the build, never to file names or user imports.
const originals = new Set([
  'dd17fc5cfb3255036257666763959e5614b84360b86d8a3998094ab263253fb5',
  '70edd689184a96517ab9722e126ef58617034cc298489a5173f742a8a7cf403c',
  // From the First Line · original English narration and three score reels.
  '9a098a18660b4f2139040be54cbc20e3e909aebf0fa71a82fa5a153b876a5e07', // narrator.mp3
  'eff9e1b47ac12ef02f8eda9740a5b6c3d26cf4fd1358da108ac4cda504e5f58e', // score1.mp3
  'dc012e6ac064c2b6c9770b611a10c85d09d3a791127853a311bae68e7ba9914b', // score2.mp3
  '4107fc49d44a79bb33223de29776553810278b585bd412df0f8462c68958768d', // score3.mp3
  // The Last Beam · original dialogue, score and workshop effects.
  '66a45d50bdf47d69f388c37e7ffd420f990345836ad858c2cd2ad121f482ab0b', // beacon.mp3
  '69613600c73d6901f83e4697f01188e5122d0a9eb0882829d9e2a822a61b174d', // clockwork.mp3
  '05e6ea19901bcef7d3b9390e28222c746dc7ccfb5374138aeb9912ade7dddd02', // nori.mp3
  'f4dbfccf4c9c353828660357db3ba9b47c7b6526d0068ad613bff5155d241fdd', // pip.mp3
  '083cb0788f46ed48749ab28838468e5d8bbf353b456a48f7b5584c7cdb8a21e5', // workshop.mp3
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
      checkPath(id, /\/assets\/builtin\/audio\/(?:moon\/(voice|score)|films\/(clockwork|beacon|pip|nori|workshop)|films\/firstline\/(narrator|score[1-3]))\.mp3(?:\?|$)/.test(id) ? readFileSync(id.split('?')[0]) : undefined)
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
