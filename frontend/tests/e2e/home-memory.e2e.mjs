// Exercise the largest custom size in all visible project cards. An editor
// must still get the complete saved document, including non-preview pages.
import assert from 'node:assert/strict'
import { createProject, clonePage } from '../../src/features/projects/model.ts'
import { measure, url, waitFrames } from '../helpers/bench-profile.mjs'

await measure(async (page) => {
  await page.goto(url + '/#home')
  await page.locator('.sh-home').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await waitFrames(page)
  const loaded = () => page.evaluate(() =>
    [...document.fonts].some((face) => face.family === 'Caveat' && face.status === 'loaded'))
  assert.equal(await loaded(), false, 'Empty Home should not preload all artwork typefaces')

  // The test host includes Go and generates responsive gallery JPEGs at
  // build time. Only these public samples may enter the offline shell.
  const worker = await (await page.request.get(url + '/offline/worker.js')).text()
  const previews = worker.match(/\/studio\/card-[a-z]+-[0-9a-f]{16}\.jpg/g) ?? []
  assert.equal(new Set(previews).size, 15)
  assert.equal(await page.locator('.sh-home canvas,.sh-home img[data-sample]').count(), 0)
  await page.goto(url + '/#projects')
  const sample = page.locator('.ws-project img[data-sample="hero"]').first()
  await sample.waitFor({ state: 'attached' })
  const resize = async (pixels, small) => {
    await sample.evaluate((el, size) => {
      el.loading = 'eager'
      el.style.width = el.style.height = size + 'px'
    }, pixels)
    await page.waitForFunction((wantSmall) => {
      const img = document.querySelector('.ws-project img[data-sample="hero"]')
      return img?.complete && img.naturalWidth === (wantSmall ? 320 : 641)
    }, small)
    const path = await sample.evaluate(el => new URL(el.currentSrc).pathname)
    if (small) assert.ok(previews.includes(path))
    else assert.equal(path, '/studio/hero.jpg')
  }
  await resize(100,true)
  await resize(500,false)
  await resize(100,true)
  console.log('Gallery uses a 320 px preview, restores the 641 px original when enlarged, and shrinks again.')

  const api = async (path = '') => (await page.request.get(url + '/api/projects' + path)).json()
  assert.deepEqual(await api(), [])
  for (let i = 0; i < 5; i++) {
    const p = createProject()
    p.format = 'custom-4096x4096'
    p.name = 'Poster ' + i
    for (let j = 1; j < 4; j++) {
      p.pages.push({ ...clonePage(p.pages[0]), en: { ...p.pages[0].en, title: 'Frame ' + j } })
    }
    assert.ok((await page.request.put(url + '/api/projects/' + p.id, { data: p })).ok())
  }

  await page.reload()
  const canvases = page.locator('.ws-thumbnail canvas[data-rendered]')
  await canvases.nth(4).waitFor({ state: 'attached' })
  const sizes = await canvases.evaluateAll((nodes) => nodes.map((c) => [c.width, c.height]))
  assert.deepEqual(sizes, Array(5).fill([351, 351]))
  assert.equal(await loaded(), true, 'The editor fonts are ready before preview paint')
  assert.match(await page.locator('.ws-open').first().innerText(), /4 pages/)
  const [first] = await api()
  await page.getByRole('button',{name:'Options for ' + first.name}).click()
  // Observe the actual save for this duplicate. Rendering its first page
  // may finish well before the deferred local write under load.
  const writing = page.waitForResponse(response =>
    response.request().method() === 'PUT' &&
    response.url().startsWith(url + '/api/projects/') &&
    response.url() !== url + '/api/projects/' + first.id)
  await page.getByRole('button', { name: 'Duplicate project' }).click()
  await page.locator('.pe-board canvas[width="4096"][height="4096"]').first().waitFor()
  const receipt = await writing
  assert.ok(receipt.ok(), 'Automatic save of the duplicate failed')
  const {id,revision} = await receipt.json()
  assert.equal(revision, 1)
  assert.notEqual(id, first.id)
  const rows = await api()
  assert.equal(rows.length, 6)
  assert.equal(rows[0].id, id)
  assert.ok(rows.some(row => row.id === first.id))
  const copy = await api('/' + rows[0].id)
  assert.equal(copy.pages.length, 4)
  assert.equal(copy.pages[3].en.title, 'Frame 3')
  console.log('Five large-project library thumbnails are bounded. The full four-page copy opens and saves.')
})
