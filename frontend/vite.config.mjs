import { stagePublic, bundled } from './tooling/builtin.mjs'
import { browserNotices } from './tooling/notices.mjs'
import { dictionaryAssets } from './tooling/dictionaries.mjs'
import { audioAssets } from './tooling/audioAssets.mjs'
import { planned } from '../packaging/build/release.mjs'
import { featureModules } from './tooling/featureModules.mjs'
import { defineConfig, loadEnv } from 'vite'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Limit gallery decoding without changing any originals used by the editor,
// portable documents or exports. Cross-compiles still run this tool locally.
function cardPreviews() {
  const env = { ...process.env }
  for (const key of ['GOOS', 'GOARCH', 'GOARM', 'GOAMD64', 'GOFLAGS']) delete env[key]
  let data
  try {
    data = JSON.parse(execFileSync('go', ['run', '../packaging/assets/cardpreviews/main.go'],
      { env, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    console.warn('Go unavailable. Showing original gallery photos at every size.')
    return []
  }
  return Object.entries(data).map(([id, { width, height, data }]) => {
    const source = Buffer.from(data, 'base64')
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 16)
    const fileName = 'studio/card-' + id + '-' + hash + '.jpg'
    return { id, source, fileName, meta: { width, height, url: '/' + fileName } }
  })
}

// Ship the same editor under a separate service-worker scope. Only public,
// build-known assets belong in Cache Storage. Project contents use IndexedDB.
export default defineConfig(({ command, mode }) => {
  // Only the development server can preview a stricter selection. Packaging
  // always uses the tracked decisions, even in a shell left over from a trial.
  const trial = command === 'serve' ? loadEnv(mode, process.cwd(), 'STUDIO_').STUDIO_DISABLED_FEATURES : ''
  const { disabled, planAccess } = planned(trial)
  const resources = bundled()
  const cards = command === 'build' ? cardPreviews() : []
  return {
    define: {
      __VERSO_BUILD__: JSON.stringify(process.env.VERSO_BUILD_ID || 'development'),
      __VERSO_VERSION__: JSON.stringify(JSON.parse(readFileSync(resolve('package.json'),'utf8')).version),
      __VERSO_PLAN_ACCESS__: JSON.stringify(planAccess),
      __STUDIO_RELEASE__: JSON.stringify(disabled.join(',')),
      __STUDIO_CARDS__: JSON.stringify(Object.fromEntries(cards.map(card => [card.id, card.meta]))),
    },
    publicDir: stagePublic(resources),
    server: { fs: { allow: [resolve('.'), resolve('../assets/builtin')] } },
    plugins: [
      featureModules(disabled),
      audioAssets(),
      dictionaryAssets(),
      {
        name: 'verso-browser-drafts',
        apply: 'build',
        enforce: 'post',
        generateBundle(_, bundle) {
          this.emitFile({ type: 'asset', fileName: 'features.json', source: JSON.stringify({disabled}) })
          this.emitFile({ type: 'asset', fileName: 'plan-access.json', source: JSON.stringify(planAccess) })
          for (const { fileName, source } of cards) this.emitFile({ type: 'asset', fileName, source })
          const html = bundle['index.html']
          if (!html || html.type !== 'asset') throw Error('Missing Verso entry point.')
          const notices=browserNotices(bundle,resources)
          this.emitFile({type:'asset',fileName:'third-party-notices.txt',source:notices})
          const shell = String(html.source).replace('<html ', '<html data-drafts="guest" ')
          const publicFiles = ['icon.png', 'verso.svg', 'verso-inverse.svg']
          for (const name of resources.keys()) if (!name.endsWith('.txt')) publicFiles.push(name)
          const files = Object.keys(bundle).filter((path) => /^assets\/[\w.-]+\.(?:js|css|woff2|ttf|webp)$/.test(path))
          const dictionaries = Object.keys(bundle).filter(path => path.startsWith('spelling/')).sort()
          const assets = [
            ...dictionaries.map(path => '/' + path),
            '/offline/studio.html',
            '/third-party-notices.txt','/provider-notices.txt',
            ...cards.map(card => card.meta.url),
            ...[...new Set([...files, ...publicFiles])].sort().map((path) => '/' + path),
          ]
          const version = createHash('sha256').update(shell).update(JSON.stringify(assets)).update(notices).update(readFileSync(resolve('public/provider-notices.txt')))
          for (const path of publicFiles) version.update(resources.get(path) ?? readFileSync(resolve('public', path)))
          for (const path of dictionaries) version.update(bundle[path].source)
          const worker = readFileSync(resolve('src/adapters/offline/worker.js'), 'utf8')
            .replace('__STUDIO_ASSETS__', JSON.stringify(assets))
            .replace('__STUDIO_VERSION__', version.digest('hex').slice(0, 20))
          this.emitFile({ type: 'asset', fileName: 'offline/studio.html', source: shell })
          this.emitFile({ type: 'asset', fileName: 'offline/worker.js', source: worker })
        },
      },
    ],
  }
})
