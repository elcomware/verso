import { newArticle } from '../../src/features/articles/articlePlan.ts'
import { writingFile } from '../../src/features/projects/verso.ts'
import { readPack } from '../../src/features/media/versopack.ts'
import {versopack} from '../helpers/native.mjs'
// Disposable profile only. Set SS8_EDITORIAL to the local handoff for intake QA.
import { saveLocal } from '../helpers/save-local.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { strToU8, zipSync } from 'fflate'
import { createHash } from 'node:crypto'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/creative-packs'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 850 } })
page.setDefaultTimeout(15000)
const button = (name) => page.getByRole('button', { name, exact: true })
const input = page.getByLabel('Verso pack or backup', { exact: true })
const digest = (b) => createHash('sha256').update(b).digest('hex')
const svg = strToU8(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><circle cx="50" cy="40" r="32" fill="#123456"/></svg>',
)
const palette = strToU8('{"ink":"#213143","paper":"#ffffff","accent":"#ff6633"}')
const item = {
  id: 'disc',
  type: 'image',
  names: { en: 'Test disc', fr: 'Disque test' },
  keywords: { en: ['circle'], fr: ['rond'] },
  category: 'Geometric',
  file: 'disc.svg',
  mime: 'image/svg+xml',
  sha256: digest(svg),
  dependencies: ['colors'],
}
function fixture(version = 1, bytes = svg) {
  const m = {
    schema: 1,
    plan: 'free',
    id: 'p1.original',
    source: 'Verso test',
    version,
    license: 'CC0-1.0',
    assets: [
      { ...item, sha256: digest(bytes) },
      {
        ...item,
        id: 'colors',
        type: 'palette',
        mime: 'application/json',
        file: 'colors.json',
        sha256: digest(palette),
        dependencies: [],
      },
    ],
  }
  return {
    name: 'original.versopack',
    mimeType: 'application/vnd.verso.pack+zip',
    buffer: Buffer.from(
      versopack(m,{
        'disc.svg': bytes,
        'colors.json': palette,
      }),
    ),
  }
}
async function manage() {
  await button('Assets / Packs').click()
}
try {
  await page.goto(url + '/#media')
  await manage()
  await page.locator('.ml-portable:not([disabled])').waitFor()
  const allow = async () => {
    const review = page.locator('dialog > .file-review')
    await review.getByRole('button',{name:/^Install (pack|starters)$/}).click({timeout:90000})
    await review.waitFor({ state: 'hidden', timeout: 90000 })
  }
  await input.setInputFiles(fixture())
  await button('Cancel').click()
  assert.equal(await button('Uninstall').count(),0)
  await input.setInputFiles(fixture())
  await allow()
  await button('Browse images').waitFor()
  await page.locator('.ml-portable:not([disabled])').waitFor()
  await input.setInputFiles(
    fixture(2, strToU8('<svg width="8" height="8"><script>alert(1)</script></svg>')),
  )
  await page.getByText(/Could not complete the operation/).waitFor()
  await page.getByText('Verso test · v1').waitFor()
  await page.locator('.ml-portable:not([disabled])').waitFor()
  await input.setInputFiles(fixture(2))
  await allow()
  await page.getByText('Verso test · v2').waitFor()
  await button('Restore v1').click()
  await page.getByText('Verso test · v1').waitFor()
  await page.locator('.ml-portable:not([disabled])').waitFor()
  await input.setInputFiles(fixture(2))
  await allow()
  await page.getByText('Verso test · v2').waitFor()
  await page.getByText('Inspect assets (2)').click()
  const filter = page.getByLabel('Name, format or capability')
  await filter.fill('disque static')
  await page.getByText('Static image',{exact:true}).waitFor()
  await page.screenshot({ path: out + '/desktop.png' })
  await page.getByText('Inspect assets (2)').click()
  const download = page.waitForEvent('download')
  await button('Back up packs').click()
  const archive = await (await download).path()
  await button('Uninstall').click()
  await button('Confirm removal').click()
  await button('Uninstall').waitFor({ state: 'detached' })
  await page.locator('.ml-portable:not([disabled])').waitFor()
  await input.setInputFiles({
    name: 'restore.versopack',
    mimeType: 'application/vnd.verso.pack+zip',
    buffer: await readFile(archive),
  })
  await allow()
  await button('Browse images').click()
  await button('Preview Test disc').waitFor()
  await button('New image-layer design').click()
  await page.locator('.pe-board canvas').first().waitFor()
  await saveLocal(page)
  const api = async (path) => (await page.request.get(url + '/api/projects' + path)).json()
  const design = (await api('')).find((row) => row.name === 'Test disc')
  const saved = await api('/' + design.id)
  assert.equal(saved.pages[0].brand.accent, '#ff6633')
  const original = saved.pages[0].layers[0].photo
  assert.ok(original.startsWith('data:image/jpeg;base64,'))
  await page.locator('.sv-modes [data-stage="write"]').click()
  await page.locator('.sv-ribbon').getByRole('button', { name: 'Insert block', exact: true }).click()
  await page.getByRole('combobox', { name: 'Insert block' }).fill('Image')
  await page.getByRole('option', { name: 'Image', exact: true }).click()
  await page.getByLabel('Search media', { exact: true }).fill('rond')
  await button('Preview Test disc').click()
  await button('Choose image').click()
  await page.locator('.sv-inspector summary[aria-label=Image]').click()
  await page.getByLabel('Image fit').selectOption('fill')
  await saveLocal(page)
  const edited = await api('/' + design.id)
  assert.equal(edited.pages[0].layers.filter((l) => l.photo === original).length, 2)
  await page.goto('about:blank')
  await page.goto(url + '/#media')
  await manage()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByText('Verso test · v2').waitFor()
  await page.screenshot({ path: out + '/phone.png' })
  assert.ok(await page.getByRole('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await button('Uninstall').click()
  await button('Confirm removal').click()
  await button('Uninstall').waitFor({ state: 'detached' })
  assert.deepEqual(await api('/' + design.id), edited)
  await page.locator('.ml-portable:not([disabled])').waitFor()
  await input.setInputFiles(fixture(2))
  await allow()
  await button('Browse images').waitFor()
  if (process.env.SS8_EDITORIAL) {
    await page.locator('.ml-portable:not([disabled])').waitFor()
    await input.setInputFiles(process.env.SS8_EDITORIAL)
    await allow()
    await page.getByText('Local only', { exact: true }).waitFor()
    assert.equal(await button('Export pack').count(), 1)
    await page.locator('.ml-portable section').filter({hasText:'Local only'}).getByRole('button',{name:'Browse images'}).click()
    await button('Preview Quiet workspace').waitFor()
    assert.equal(await page.locator('.ml-card').count(),5)
    await button('Filters').click()
    await page.getByLabel('Face visibility').selectOption({label:'partial-at-edge'})
    await button('Show 1 results').click()
    assert.equal(await page.locator('.ml-card').count(),1)
  }
  const bundle = await build({
    stdin: {
      contents:
        "export * from './src/adapters/creativeLibrary.ts';export * from './src/features/media/versopack.ts'",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'qa',
    define: { 'import.meta.url': JSON.stringify(url+'/p1-qa.js') },
  })
  await page.route('**/p1-qa.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text }),
  )
  await page.addScriptTag({ url: url + '/p1-qa.js' })
  const result = await page.evaluate(async (encoded) => {
    const file = new Blob([Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))])
    const pack = await qa.readPack(file)
    const db = await new Promise((resolve) => {
      const req = indexedDB.open('studio-media-qa', 1)
      req.onupgradeneeded = () =>
        req.result.createObjectStore('media', { keyPath: 'id' }).put({ id: 'legacy', src: 'untouched' })
      req.onsuccess = () => resolve(req.result)
    })
    db.close()
    const library = qa.creativeLibrary('qa')
    await library.install([pack])
    await library.install([pack])
    const upgrade=structuredClone(pack)
    upgrade.manifest.version++
    const stale={...pack.manifest,source:'Not the installed version'}
    let refused=false
    try {await library.install([upgrade],stale)} catch(e){refused=e.message==='Stale revision'}
    if(!refused || (await library.list())[0].manifest.version!==pack.manifest.version)
      throw Error('Stale update replaced a different pack')
    const parent = await navigator.storage.getDirectory()
    await library.relocate(parent)
    const restored = await library.open(pack)
    for await (const key of parent.keys())
      if (key.startsWith('Verso-')) await parent.removeEntry(key, { recursive: true })
    let failedClosed = false
    try {
      await library.open(pack)
    } catch {
      failedClosed = true
    }
    if (!failedClosed) throw Error('Unexpected drive fallback')
    await library.relocate()
    await library.open(pack)
    const conflict = structuredClone(pack)
    conflict.manifest.source = 'conflict'
    const extra = structuredClone(pack)
    extra.manifest.id = 'other'
    let rejected = false
    try {
      await library.install([extra, conflict])
    } catch {
      rejected = true
    }
    const migrated = await new Promise((resolve) => {
      const req = qa.mediaDatabase('qa')
      req.onsuccess = () => {
        const tx = req.result.transaction(['media', 'blobs'])
        const legacy = tx.objectStore('media').get('legacy'),
          count = tx.objectStore('blobs').count()
        tx.oncomplete = () => {
          req.result.close()
          resolve([legacy.result.src, count.result])
        }
      }
    })
    return [
      rejected,
      (await library.list()).length,
      restored.blobs.size,
      ...migrated,
      (await qa.creativeLibrary('isolated').list()).length,
    ]
  }, fixture().buffer.toString('base64'))
  assert.deepEqual(result, [true, 1, 2, 'untouched', 2, 0])
  await page.goto('about:blank')
  await page.goto(url + '/#media')
  await manage()
  const book = newArticle('UTC','fr','book')
  book.title = 'Guide de formation'
  for(const b of book.blocks) b.text = 'Première étape'
  const bookFile = await writingFile(book)
  await page.getByText('Create a local starter pack').click()
  const written = page.waitForEvent('download')
  await page.locator('.ml-portable input[accept=".verso"]').setInputFiles({
    name:'guide.verso',mimeType:bookFile.type,buffer:Buffer.from(await bookFile.arrayBuffer()),
  })
  const pack = await written
  assert.match(pack.suggestedFilename(),/\.versopack$/)
  const data = await readFile(await pack.path())
  const wrapped = await readPack(new Blob([data]))
  assert.deepEqual(await wrapped.blobs.get(wrapped.manifest.starters[0].sha256).arrayBuffer(),await bookFile.arrayBuffer())
  await input.setInputFiles({name:pack.suggestedFilename(),mimeType:'application/vnd.verso.pack+zip',buffer:data})
  await allow()
  await page.locator('summary').filter({hasText:'Guide de formation'}).first().click()
  await page.getByRole('button',{name:/Use starter.*Guide de formation/}).click()
  const headline = page.getByPlaceholder('Book title', { exact: true })
  await headline.waitFor()
  assert.equal(await headline.inputValue(), 'Guide de formation')
  console.log(
    'Pack install, safe SVG, upgrade, backup, restore, reopen, relocation, atomic conflict, dedup and profile isolation passed.',
  )
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-900))
  throw e
} finally {
  await browser.close()
}
