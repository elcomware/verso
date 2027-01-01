// EW-044. Inventory the actual catalogue in the all-feature private build.
// A successful comparison is evidence of file identity only.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const report = join(root, '../docs/asset-review.md')
const read = file => readFileSync(join(root, file))
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const inventory = []
const fonts = {
  BarlowCondensed: 'barlow-condensed', BodoniModa: 'bodoni-moda', CormorantGaramond: 'cormorant-garamond',
  DMMono: 'dm-mono', DMSans: 'dm-sans', GoogleSans: 'google-sans', Inter: 'inter',
  'LiberationSerif-Regular': 'liberation', Montserrat: 'montserrat',
  CinzelDecorative: 'cinzeldecorative',
  GreatVibes: 'greatvibes',
  Parisienne: 'parisienne',
  Prata: 'prata',
  Marcellus: 'marcellus',
  DMSerifDisplay: 'dmserifdisplay',
  BebasNeue: 'bebasneue',
  Unbounded: 'unbounded',
  BricolageGrotesque: 'bricolagegrotesque',
}
const args = process.argv.slice(2)
assert.ok(args.length === 1 && ['--write', '--check'].includes(args[0]), 'Specify --write or --check')
assert.deepEqual(JSON.parse(read('dist/features.json')).disabled, [], 'Build all features first')

function record(file, purpose) {
  const bytes = read(file)
  assert.ok(bytes.length > 0, 'Empty asset ' + file)
  if (file.startsWith('public/')) {
    const bundled = read('dist/' + file.slice(7))
    assert.ok(bytes.equals(bundled), 'Rebuild the frontend. Output differs for ' + file)
  }
  inventory.push('| `' + file + '` | ' + purpose + ' | `' + digest(bytes) + '` |')
}
const publicDir = join(root, 'public')
const providerNotice = read('public/provider-notices.txt').toString()
const publicFiles = readdirSync(publicDir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => relative(publicDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()
const sources = new Map(JSON.parse(read('../assets/builtin/manifest.json')).resources.filter(r=>r.url).map(r=>[r.url,'../assets/'+r.file]))
for (const file of [...publicFiles,...sources.keys()].sort()) {
  let purpose = 'Verso interface'
  if (file.startsWith('fonts/') && !file.endsWith('.txt')) {
    const family = fonts[basename(file, '.ttf').split('_')[0]]
    assert.ok(family, 'Map a notice to ' + file)
    const notice = 'fonts/' + family + '-OFL.txt'
    assert.match(read(sources.get(notice)).toString(), /SIL OPEN FONT LICENSE/i)
    purpose = '[' + basename(notice) + '](../assets/licenses/' + basename(notice) + ')'
  } else if (file.endsWith('.txt')) purpose = 'Notice'
  else if (file.startsWith('studio/')) purpose = 'Verso sample'
  const path = sources.get(file) ?? 'public/' + file
  assert.ok(read(path).equals(read('dist/'+file)), file)
  record(path, purpose)
}
// The locked WOFF2 subsets are emitted by Vite with a content hash. Verify
// the actual bytes and the upstream copyright notice for every supplied font.
const variableNotice = 'studio-variable-OFL.txt'
const licence = read('../assets/licenses/' + variableNotice).toString()
const emitted = readdirSync(join(root, 'dist/assets'))
const remainingFonts = new Set(emitted.filter(file => /\.(woff2?|[ot]tf)$/i.test(file)))
function verifyFont(file, notice) {
  const source = read(file)
  const asset = [...remainingFonts].find(name => read('dist/assets/' + name).equals(source))
  assert.ok(asset, 'Missing bundled font ' + file)
  remainingFonts.delete(asset)
  record(file, '[' + notice + '](../assets/licenses/' + notice + ')')
}
// The Review 03 shell bundles its own two files alongside the editor typefaces.
for (const [file, notice] of [
  ['dm-sans-latin-wght-normal.woff2', 'dm-sans-OFL.txt'],
  ['BodoniModa_400Regular_Italic.ttf', 'bodoni-moda-OFL.txt'],
]) {
  const terms = path => read(path).toString().replace(/[ \t]*\r?\n/g, '\n').trim()
  const license = terms('src/ui/folio/' + notice)
  assert.match(license, /SIL OPEN FONT LICENSE/i)
  assert.equal(terms('dist/fonts/' + notice), license, 'Check the distributed notice for ' + file)
  verifyFont('src/ui/folio/' + file, notice)
}
for (const image of ['day.webp', 'night.webp']) {
  const file = 'src/ui/folio/' + image
  const art = read(file)
  assert.ok(emitted.some(name => name.endsWith('.webp') && read('dist/assets/' + name).equals(art)), 'Missing ' + file)
  record(file, 'Verso welcome illustration · private review')
}
const families = Object.keys(JSON.parse(read('package.json')).dependencies)
  .filter(name => name.startsWith('@fontsource-variable/')).sort()
for (const pkg of families) {
  const dir = 'node_modules/' + pkg + '/'
  const file = dir + 'files/' + basename(pkg) + '-latin-wght-normal.woff2'
  const [copyright, ...terms] = read(dir + 'LICENSE').toString().split('\n')
  assert.ok(licence.includes(copyright) && licence.includes(terms.join('\n')), 'Check the licence for ' + pkg)
  verifyFont(file, variableNotice)
}
assert.deepEqual([...remainingFonts], [], 'Review all bundled typefaces')
for (const jpg of readdirSync(join(root,'../assets/builtin/images/plates')).sort()) {
  assert.match(jpg, /^[a-z]+(-world)?[.]jpg$/)
  record('../assets/builtin/images/plates/' + jpg, 'Generated editorial image · private review')
}
record('src/features/layers/elements/catalog.ts', 'Industry Library 01 · 150 vector elements')
for (const file of ['illustrations', 'carouselArt', 'posterArt', 'infographicArt']) {
  record('src/features/layers/elements/' + file + '.ts', 'Original editable vector artwork · private review')
}
record('src/features/packs/motifs/library.ts', 'Industry Library 01 · 15 editable motifs')
record('src/features/catalog/technologyArt.ts', 'Generated dashboard drawing')
record('../packaging/assets/video-samples.py', 'Original silent clip generator')
const clipFolder = 'src/features/video/samples'
const samples = readdirSync(join(root, clipFolder)).sort()
assert.deepEqual(samples, ['crossing.ts', 'orbit.ts', 'relay.ts'])
const chunks = readdirSync(join(root, 'dist/assets'))
for (const file of samples) {
  const path = clipFolder + '/' + file
  const module = read(path)
  assert.ok(module.length <= 120000, 'Check the video module size for ' + file)
  const encoded = module.toString().match(/^export default '([a-zA-Z0-9+/=]+)'$/m)?.[1]
  assert.ok(encoded, 'Expected a local video in ' + file)
  const clip = Buffer.from(encoded, 'base64')
  assert.equal(clip.subarray(4, 8).toString(), 'ftyp')
  const chunk = chunks.find(name => name.startsWith(basename(file, '.ts') + '-') && name.endsWith('.js'))
  assert.ok(chunk && read('dist/assets/' + chunk).includes(encoded), 'Missing sample bytes for ' + file)
  record(path, 'Original silent MP4 · [generator](../packaging/assets/video-samples.py)')
}
for (const file of readdirSync(join(root, 'src/ui/marks')).sort()) {
  if (file.endsWith('.d.ts')) continue
  assert.ok(providerNotice.toLowerCase().includes(file.split('.')[0]), 'Missing notice for ' + file)
  record('src/ui/marks/' + file, 'Interface mark')
}
const files = new Map()
for (const file of readdirSync(join(root, '../assets/builtin/images/photographs')).sort()) {
  const path = '../assets/builtin/images/photographs/' + file
  record(path, 'Catalogue photograph')
  const hash = digest(read(path))
  assert.ok(!files.has(hash), 'Duplicate photograph ' + file)
  files.set(hash, file)
}

// Use the real TypeScript definitions, including the shared parent plan rules.
const { outputFiles } = await build({
  stdin: {
    contents: "export { packs, editorial, packRule } from './src/features/catalog/guidedProjects'; export { photos } from './src/features/catalog/editions'",
    resolveDir: root,
  },
  platform: 'node', format: 'esm', bundle: true, loader: { '.jpg': 'dataurl' }, write: false,
})
const { packs, editorial, photos, packRule } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const references = photos.map(([label, image]) => {
  const file = files.get(digest(Buffer.from(image.split(',')[1], 'base64')))
  assert.ok(file, 'Untracked photograph ' + label)
  return file
})
const rows = [...packs, editorial].map(pack => {
  const sources = pack.sector === 'Technology' ? ['technologyArt.ts'] : pack.images.map(index => {
    assert.ok(references[index], 'Unknown image for ' + pack.name)
    return references[index]
  })
  const rule = pack === editorial ? 'Free sample' : packRule(pack)
  return '| ' + [pack.name, rule, sources.join(', '), 'Hold'].join(' | ') + ' |'
})

const output = [
  '# Private asset inventory · EW-044',
  '',
  'All entries are on hold for external distribution. No brand, photo, font, codec or pack approval is recorded here.',
  'Record the source, allowed uses, reviewer, date and evidence separately before including an asset in a release.',
  'A collection’s plan rule controls in-app access only. It grants no distribution rights.',
  '',
  '## Collections and sample',
  '',
  'The image column follows each collection’s configured image pool. An individual template may use a subset.',
  '',
  '| Collection | Access rule | Configured sources | Distribution |',
  '| --- | --- | --- | --- |',
  ...rows,
  '',
  '## Local source files',
  '',
  'Paths are relative to frontend. The check compares public files with the built output byte for byte.',
  'The three original video samples were rendered from code with no input footage, music or brand assets.',
  'The generator uses Python, NumPy, Pillow and FFmpeg (libx264). The check verifies each lazy module against its built bytes.',
  'The remaining rows identify source artwork before bundling. Review the [provider placements](provider-marks.md),',
  '[catalogue proofs](pack-review.md) and [encoder decisions](desktop-encoder.md) separately.',
  'This inventory excludes graphics embedded in application code, customer files, downloaded extras and platform binaries.',
  'The private Elcomware pack and any distributed encoder require their own approval.',
  '',
  '| Source | Purpose or notice | SHA-256 |',
  '| --- | --- | --- |',
  ...inventory,
  '',
  'After building the full editor, run `node frontend/tooling/assetReview.mjs --check` from the repository root.',
  'Use `--write` to refresh after inspecting a deliberate asset change. Regeneration leaves all holds in place.',
  '',
].join('\n')
if (args[0] === '--write') writeFileSync(report, output)
else assert.ok(readFileSync(report, 'utf8') === output, 'Asset inventory changed. Inspect the diff before updating it.')
console.log(packs.length + ' collections, one sample and ' + inventory.length + ' source files. Distribution held.')
