import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

const frontend = new URL('../../', import.meta.url)
const read = path => readFileSync(new URL(path, frontend), 'utf8')
const list = path => readdirSync(new URL(path, frontend), { withFileTypes: true })
const looseFiles = path => list(path).filter(item => !item.isDirectory()).map(item => item.name).sort()
const { scripts } = JSON.parse(read('package.json'))

test('Vite mounts the app through one entry and production files belong to a feature or shell', () => {
  const entries = [...read('index.html').matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)]
  assert.deepEqual(entries.map(match => match[1]), ['/src/main.tsx'])
  const rootScripts = looseFiles('.').filter(file => /\.[cm]?[tj]sx?$/.test(file))
  assert.deepEqual(rootScripts, ['postcss.config.mjs', 'vite.config.mjs'])
  assert.deepEqual(looseFiles('src'), ['main.tsx', 'media.d.ts', 'style.css'])
  assert.deepEqual(looseFiles('src/features'), [])
})

test('the npm test commands discover both suites and leave no loose runners', () => {
  assert.deepEqual(list('tests').map(item => item.name).sort(), ['e2e', 'feature', 'fixtures', 'helpers', 'unit'])
  for (const suite of ['unit', 'feature']) {
    const glob = 'tests/' + suite + '/*.test.mjs'
    assert.ok(scripts.test.split(/\s+/).includes(glob), 'npm test must include ' + glob)
    assert.ok(scripts['test:' + suite].split(/\s+/).includes(glob))
    for (const item of list('tests/' + suite))
      assert.ok(item.isFile() && item.name.endsWith('.test.mjs'), 'Not discovered by npm test: ' + item.name)
  }
  for (const support of ['helpers', 'fixtures'])
    for (const file of readdirSync(new URL('tests/' + support, frontend), { recursive: true }))
      assert.doesNotMatch(file, /\.(e2e|test)\.mjs$/, 'Move this suite out of ' + support)
})

test('every E2E suite is in the acceptance runner or has an explicit opt-in purpose', () => {
  assert.ok(scripts['test:e2e'].split(/\s+/).includes('../packaging/checks/acceptance.sh'))
  const runner = read('../packaging/checks/acceptance.sh').replaceAll(/\\\r?\n/g, ' ')
  assert.match(runner, /\bnode\s+["']?tests\/e2e\/\$\{?suite\}?\.e2e\.mjs\b/)
  const defaults = runner.match(/^[ \t]*set\s+--\s+(.+)$/m)
  assert.ok(defaults, 'The acceptance runner needs a default suite list')
  const optional = [
    'versopack-intake', // Requires the seven ignored owner collections.
    'provider-search', // Isolated loopback upstreams require the Go test toolchain.
    'voice-install', // POSIX speech fixture requires Go and FFmpeg with Flite.
    'voice-production-offline', // Isolated, preinstalled pinned English/French Piper models.
    'installed-voices', 'voice-pronunciation-languages', // Real pinned Cori and Siwis voice packs.
    'signed-release-review', // Own disposable host, ephemeral local TLS and release key.
    'native-storage-review', // Actual disposable TestWorkspaceVolume capture; Wails transport emulated.
    'expressive-voice-review', // Requires the pinned, explicit Chatterbox local preview configuration.
    'directed-voice-review', // Requires the pinned local Qwen model and CLI.
    'gemini-provider-ui', 'fish-provider-ui', // Isolated connected-account browser fixture; no live key or provider requests.
    'stage-placement-review', // Both-theme actual physical 3D stage and MP4 export.
    'true-peak-review', // Both-theme actual worklet probe and FFmpeg decoded artifact review.
    'engine-rehearsal', // A second browser engine is required.
    'feature-gates', // Uses a separate all-disabled build.
    'social-proofs', // Produces review sheets on demand.
    // Performance comparisons need separate profiles and an idle host.
    'performance', 'performance-home', 'performance-reopen', 'performance-video', 'wizard-performance', 'portrait-performance',
  ]
  const expected = [...defaults[1].trim().split(/\s+/), ...optional].map(name => name + '.e2e.mjs')
  expected.push('r5-compat.mjs') // Runs independently with two server executable arguments.
  const installed = list('tests/e2e').map(entry => entry.name)
  assert.deepEqual(installed.sort(), expected.sort(), 'Review missing, duplicated or unscheduled E2E files')
})

test('packaging contains grouped tools and executable references resolve', () => {
  assert.deepEqual(looseFiles('../packaging'), ['README.md'])
  const files = ['package.json', 'vite.config.mjs', '../Taskfile.yml']
  for (const directory of ['../.github/workflows', '../packaging']) {
    for (const name of readdirSync(new URL(directory, frontend), { recursive: true })) {
      if (/\.(mjs|py|sh|yml)$/.test(name)) files.push(directory + '/' + name)
    }
  }
  for (const file of files) {
    for (const [path] of read(file).matchAll(/packaging\/[\w./-]+\.(?:mjs|go|java|json|py|sh|yml)\b/g)) {
      assert.ok(read('../' + path).length, file + ' references an empty tool at ' + path)
    }
  }
})
