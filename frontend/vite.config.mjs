import { audioAssets } from './audioAssets.mjs'
import { planned } from '../packaging/release.mjs'
import { featureModules } from './featureModules.mjs'
import { defineConfig, loadEnv } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Ship the same editor under a separate service-worker scope. Only public,
// build-known assets belong in Cache Storage. Project contents use IndexedDB.
export default defineConfig(({ command, mode }) => {
  // Only the development server can preview a stricter selection. Packaging
  // always uses the tracked decisions, even in a shell left over from a trial.
  const trial = command === 'serve' ? loadEnv(mode, process.cwd(), 'STUDIO_').STUDIO_DISABLED_FEATURES : ''
  const { disabled } = planned(trial)
  return {
    define: { __STUDIO_RELEASE__: JSON.stringify(disabled.join(',')) },
    plugins: [
      featureModules(disabled),
      audioAssets(),
      {
        name: 'studio-browser-drafts',
        apply: 'build',
        enforce: 'post',
        generateBundle(_, bundle) {
          this.emitFile({ type: 'asset', fileName: 'features.json', source: JSON.stringify({disabled}) })
          const html = bundle['index.html']
          if (!html || html.type !== 'asset') throw Error('Missing Studio entry point.')
          const shell = String(html.source).replace('<html ', '<html data-drafts="guest" ')
          const publicFiles = ['icon.png', 'studio.svg']
          for (const directory of ['fonts', 'studio']) {
            for (const name of readdirSync(resolve('public', directory)))
              if (/^[\w.-]+\.(?:ttf|jpg)$/.test(name)) publicFiles.push(directory + '/' + name)
          }
          const files = Object.keys(bundle).filter((path) => /^assets\/[\w.-]+\.(?:js|css|woff2)$/.test(path))
          const assets = [
            '/offline/studio.html',
            ...[...new Set([...files, ...publicFiles])].sort().map((path) => '/' + path),
          ]
          const version = createHash('sha256').update(shell).update(JSON.stringify(assets))
          for (const path of publicFiles) version.update(readFileSync(resolve('public', path)))
          const worker = readFileSync(resolve('src/offline/worker.js'), 'utf8')
            .replace('__STUDIO_ASSETS__', JSON.stringify(assets))
            .replace('__STUDIO_VERSION__', version.digest('hex').slice(0, 20))
          this.emitFile({ type: 'asset', fileName: 'offline/studio.html', source: shell })
          this.emitFile({ type: 'asset', fileName: 'offline/worker.js', source: worker })
        },
      },
    ],
  }
})
