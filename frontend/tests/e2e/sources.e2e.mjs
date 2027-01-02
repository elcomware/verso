import { openMediaSource } from '../helpers/media-sources.mjs'
// Run against a local verso-server with a fresh -data directory.
// Only the stock API is simulated. The UI, image decoding and project storage are real.
import { saveLocal } from '../helpers/save-local.mjs'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/sources'
await mkdir(out, { recursive: true })
const sources = [
  { id: 'openverse', name: 'Openverse', enabled: true, licenses: ['public', 'by'] },
  { id: 'wikimedia', name: 'Wikimedia Commons', enabled: true, licenses: ['public', 'by'] },
  { id: 'artic', name: 'Art Institute of Chicago', enabled: true, licenses: ['public'] },
  { id: 'pexels', name: 'Pexels', enabled: false, licenses: ['stock'] },
  { id: 'pixabay', name: 'Pixabay', enabled: false, licenses: ['stock'] },
]
async function image(id, source, sourceUrl) {
  const bytes = await readFile(new URL('../../../assets/builtin/images/photographs/' + id + '.jpg', import.meta.url))
  return {
    id,
    source,
    sourceUrl,
    title: id,
    author: 'Example photographer',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    attribution: id + ' · Example photographer · CC0 · ' + sourceUrl,
    thumbnail: 'data:image/jpeg;base64,' + bytes.toString('base64'),
    width: 640,
    height: 480,
  }
}
const items = await Promise.all([
  image('clay', 'openverse', 'https://commons.wikimedia.org/wiki/File:Example.jpg'),
  image('valley', 'openverse', 'https://stocksnap.io/photo/example'),
  image('chair', 'openverse', 'https://wordpress.org/photos/photo/example/'),
  image('facade', 'artic', 'https://www.artic.edu/artworks/123'),
])
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
page.setDefaultTimeout(15000)
const errors = [],
  queries = [],
  imports = []
page.on('pageerror', (err) => errors.push(err.message))
await page.route('**/api/media/**', async (route) => {
  const request = route.request()
  const { pathname, searchParams } = new URL(request.url())
  if (pathname === '/api/media/sources') return route.fulfill({ json: { sources } })
  if (pathname === '/api/media/import') {
    const body = request.postDataJSON()
    imports.push(body)
    const item = items.find((i) => i.id === body.id)
    if (!item) return route.fulfill({ status: 404, json: { error: 'Missing test image' } })
    return route.fulfill({ json: { ...item, dataUrl: item.thumbnail, originalData:item.thumbnail.split(',')[1] } })
  }
  if (pathname !== '/api/media/search') return route.abort()
  const params = Object.fromEntries(searchParams)
  queries.push(params)
  const ids = params.source.split(',')
  const selected = sources.filter((s) => s.enabled && (params.source === 'all' || ids.includes(s.id)))
  const offline = params.q === 'offline'
  const hits =
    offline || params.q === 'empty' ? [] : items.filter((i) => selected.some((s) => s.id === i.source))
  const reports = selected.map(({ id }) =>
    offline || id === 'wikimedia'
      ? { id, status: 'error', count: 0, message: 'Temporarily unavailable.' }
      : { id, status: 'ok', count: hits.filter((i) => i.source === id).length },
  )
  if (offline)
    return route.fulfill({
      status: 503,
      json: { error: 'Online search is unavailable.', sources: reports },
    })
  const warnings = selected.some((s) => s.id === 'wikimedia')
    ? ['Wikimedia Commons · Temporarily unavailable.']
    : []
  return route.fulfill({ json: { items: hits, sources: reports, warnings, page: 1, more: false } })
})

const click = (name) => page.getByRole('button', { name, exact: true }).click()
const box = (name) => page.getByRole('checkbox', { name, exact: true })
const picker = page.getByRole('dialog', { name: 'Find free images' })
const query = page.getByLabel('Search images', { exact: true })
const results = page.locator('.sk-grid button')
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: out + '/' + name + '.png' })
}
async function saveAndRead(count) {
  await saveLocal(page, false)
  const stored = await page.evaluate(async (n) => {
    const projects = await (await fetch('/api/projects')).json()
    const row = projects.find((p) => p.name === 'Photo post')
    if (!row) return false
    const doc = await (await fetch('/api/projects/' + row.id)).json()
    const first = doc.pages[0]
    if (first.layers?.length !== n) return false
    return {
      images: first.layers.filter((l) => l.photo?.startsWith('data:image/jpeg;base64,')).length,
      en: first.en.caption,
      fr: first.fr.caption,
    }
  }, count)
  assert.ok(stored, "Expected saved project with " + count + " layers")
  assert.equal(stored.images, count)
  return stored
}
try {
  await page.goto(url + '/#projects')
  assert.equal(await page.locator('.ws-project').getByRole('button', { name: 'Find free images' }).count(),0)
  await click('Search Verso Ctrl K')
  await click('Find free images')
  await picker.waitFor()
  await box('Openverse').waitFor()
  assert.ok(await box('All available sources').isChecked())
  for (const s of sources) {
    if (!s.enabled) {assert.equal(await box(s.name).count(), 0); continue}
    assert.equal(await box(s.name).isEnabled(), s.enabled)
    assert.equal(await box(s.name).isChecked(), s.enabled)
  }
  assert.equal(await picker.getByText('API key required').count(), 0)
  await query.fill('pottery')
  assert.equal(queries.length, 0, 'No query leaves the app before submitting')
  await click('Search')
  await results.first().waitFor()
  assert.equal(queries.at(-1).source, 'all')
  assert.equal(await picker.getByText('Search failed').count(), 1)
  assert.equal(await picker.getByText('3 images', { exact: true }).count(), 1)
  assert.equal(await picker.getByText('1 image', { exact: true }).count(), 1)
  assert.equal(
    await picker.getByText('Wikimedia Commons · Temporarily unavailable.', { exact: true }).count(),
    1,
  )
  const origins=['Wikimedia Commons','StockSnap','WordPress Photo Directory','Art Institute of Chicago']
  const routes=['Wikimedia Commons via Openverse','StockSnap via Openverse',
    'WordPress Photo Directory via Openverse','Art Institute of Chicago']
  assert.deepEqual(await results.locator('.sk-origin b').allTextContents(),origins)
  for (const [index,route] of routes.entries()) {
    const result=results.nth(index)
    assert.equal(await result.locator('.sk-origin b').getAttribute('title'),route)
    assert.ok((await result.getAttribute('aria-label')).includes(route),'Full provider evidence remains accessible')
    assert.ok((await result.getAttribute('aria-label')).includes('Example photographer · CC0'))
  }
  assert.equal(await results.getByText('Example photographer · CC0').count(), 4)
  await shot('01-sources')
  await results.nth(1).click()
  await click('Retry failed sources')
  await page.getByRole('button', {name: 'Retry failed sources'}).waitFor()
  assert.equal(queries.at(-1).source, 'wikimedia')
  assert.equal(await results.count(), 4)
  assert.equal(await page.getByLabel('Photo credit').inputValue(), items[1].attribution)
  await box('Wikimedia Commons').uncheck()
  await page.getByLabel('Orientation').selectOption('landscape')
  await page.getByLabel('Licence', { exact: true }).selectOption('public')
  await click('Search')
  await results.first().waitFor()
  assert.deepEqual(queries.at(-1), {
    q: 'pottery',
    page: '1',
    source: 'openverse,artic',
    orientation: 'landscape',
    license: 'public',
  })
  assert.equal(await picker.getByText('Search failed').count(), 0)
  await box('Openverse').uncheck()
  await box('Art Institute of Chicago').uncheck()
  assert.ok(await page.getByRole('button', { name: 'Search', exact: true }).isDisabled())
  await box('All available sources').check()
  await query.fill('offline')
  await click('Search')
  await picker.getByRole('alert').waitFor()
  assert.equal(await picker.getByText('Search failed').count(), 3)
  assert.equal(await picker.getByLabel('Photos included on this device').locator('button').count(), 3)
  await click('Browse on device')
  await page.locator('.ml-thumb').first().waitFor()
  assert.equal(await page.getByRole('dialog').count(), 1)
  await page.keyboard.press('Escape')
  const nav=page.getByRole('complementary', { name: 'Workspace navigation' })
  assert.equal(await nav.getByRole('button', { name: 'Free images', exact: true }).count(),0)
  await nav.getByRole('button', { name:'Media library',exact:true }).click()
  await click('Find media')
  await box('Openverse').waitFor()
  await openMediaSource(page,'On device')
  await click('Search Verso Ctrl K')
  await page.getByLabel('Search tools, projects and templates').fill('Openverse coast')
  await click('Openverse')
  await box('Openverse').waitFor()
  assert.equal(await query.inputValue(), 'coast')
  assert.equal(await picker.getByRole('checkbox', { checked: true }).count(), 1)
  assert.ok(await box('Openverse').isChecked())
  assert.equal(queries.length, 4)
  await click('Search')
  await results.first().waitFor()
  assert.equal(queries.at(-1).source, 'openverse')
  await results.nth(1).click()
  assert.equal(await page.getByLabel('Photo credit').inputValue(), items[1].attribution)
  assert.equal(
    await picker.getByRole('link', { name: /StockSnap/ }).getAttribute('href'),
    items[1].sourceUrl,
  )
  await click('Use image')
  await page.locator('.pe-board').waitFor()
  const first = await saveAndRead(1)
  for (const lang of ['en', 'fr']) assert.equal(first[lang], items[1].attribution)

  await page
    .getByRole('navigation', { name: 'Editor tools' })
    .getByRole('button', { name: 'Media', exact: true })
    .click()
  await page.locator('.sv-gallery').getByRole('button', {name:'Find free images'}).click()
  await box('Openverse').waitFor()
  await box('All available sources').uncheck()
  await box('Art Institute of Chicago').check()
  await query.fill('empty')
  await click('Search')
  await picker.getByText(/No usable matches/).waitFor()
  assert.equal(await picker.getByText('0 images', { exact: true }).count(), 1)
  await query.fill('architecture')
  await click('Search')
  await results.first().waitFor()
  assert.equal(queries.at(-1).source, 'artic')
  await click('Use image')
  await picker.waitFor({ state: 'hidden' })
  const second = await saveAndRead(2)
  for (const lang of ['en', 'fr'])
    assert.equal(second[lang], [items[1].attribution, items[3].attribution].join('\n\n'))
  assert.deepEqual(imports, [{ id: 'valley' }, { id: 'facade' }])
  await shot('02-editor')

  await page.goto(url + '/#media')
  await page.getByLabel('Search media').fill('studio')
  await click('Find media')
  await box('Openverse').waitFor()
  await click('Search')
  await results.first().waitFor()
  const switchSources = page.locator('.sk-inline .sk-toggle')
  await box('Openverse').waitFor({state:'hidden'})
  await switchSources.click()
  await box('Openverse').waitFor()
  await switchSources.click()
  await box('Openverse').waitFor({state:'hidden'})
  await page.getByText('Saved locally',{exact:true}).waitFor({state:'hidden'})
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('[data-theme="'+colorScheme+'"]').first().waitFor({state:'attached'})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
    })
    await page.screenshot({path:out+'/media-find-'+colorScheme+'.png',animations:'disabled'})
  }
  await click('Back to library')
  assert.equal(await page.getByLabel('Search media').inputValue(),'studio')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('Search media').fill('flowers')
  await click('Find “flowers” online')
  await box('Openverse').waitFor()
  assert.equal(await query.inputValue(), 'flowers')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await click('Search')
  await results.first().waitFor()
  await results.nth(2).click()
  const save = page.getByRole('button', { name: 'Save to library' })
  await save.waitFor()
  await page.locator('.sk-inspect .sv-preview-actions').getByRole('button', {name:'Use image'}).waitFor()
  assert.equal(await page.locator('.sk-inspect .sv-preview-plan').getAttribute('data-locked'),'false')
  await page.waitForFunction(() => {
    const action = document.querySelector('.sk-inspect button.dark')?.getBoundingClientRect()
    return action && action.top >= 0 && action.bottom <= innerHeight
  })
  assert.ok(await page.locator('.stock-picker').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await shot('03-mobile-library')
  await save.click()
  await page.locator('.ml-credit').filter({ hasText: items[2].attribution }).first().waitFor()
  // The editor itself runs on the loopback connection. Disable provider
  // access after saving and verify that reuse needs no new download.
  await page.route('**/api/media/**', route => route.abort('internetdisconnected'))
  await page.reload()
  await click('My uploads')
  await click('Preview chair')
  const stored = await page.evaluate(async () => {
    const name = (await indexedDB.databases()).find(d=>d.name.startsWith('studio-media-')).name
    const read = req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
    const db = await read(indexedDB.open(name))
    const [entry] = await read(db.transaction('media').objectStore('media').getAll())
    db.close()
    return [entry.provider,entry.original.size,entry.digest]
  })
  assert.equal(stored[0].licenseUrl,items[2].licenseUrl)
  assert.equal(stored[0].author,items[2].author)
  assert.equal(stored[0].redistribution,'verify')
  assert.equal(stored[1],Buffer.from(items[2].thumbnail.split(',')[1],'base64').length)
  assert.equal(stored[2].length,64)
  await page.locator('.ml-credit').filter({ hasText: items[2].attribution }).first().waitFor()
  await click('New background design')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await saveLocal(page)
  const reopened = await page.evaluate(async () => {
    const rows = await (await fetch('/api/projects')).json()
    const project = rows.find(row => row.name === 'chair')
    const doc = await (await fetch('/api/projects/' + project.id)).json()
    const p = doc.pages[0]
    return [p.background.src.startsWith('data:image/jpeg;base64,'), p.en.caption, p.fr.caption]
  })
  assert.deepEqual(reopened, [true, items[2].attribution, items[2].attribution])
  assert.deepEqual(errors, [])
  console.log(
    'Passed source selection, partial and full failures, editor credits and mobile library persistence.',
  )
} catch (err) {
  await shot('failure').catch(() => {})
  console.error(
    errors,
    (
      await page
        .locator('body')
        .innerText()
        .catch(() => '')
    ).slice(-750),
  )
  throw err
} finally {
  await browser.close()
}
