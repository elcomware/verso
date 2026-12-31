// Run against a fresh local host. The list authorises each preview, and
// opening must check the full document again even if the preview was reused.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { measure, url, waitFrames } from '../helpers/bench-profile.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

await measure(async (page) => {
  const projects = url + '/api/projects'
  const button = (name, root = page) => root.getByRole('button', {name, exact:true}).first()
  const home = page.locator('.sh-home')
  const board = page.locator('.pe-board canvas').first()
  const showProjects = async () => {
    await button('My projects', page.locator('.pe-head')).click()
    await page.locator('.ws-thumbnail canvas[data-rendered]').first().waitFor()
  }
  assert.deepEqual(await (await page.request.get(projects)).json(), [])
  // Bundled examples are retired, so save the five-page project first.
  const jpg = async name => 'data:image/jpeg;base64,' + await readFile('../assets/builtin/images/studio/' + name + '.jpg', 'base64')
  const sources = await Promise.all(['hero', 'audio', 'veil'].map(jpg))
  const seed = createProject()
  seed.pages = Array.from({ length:5 }, (_, i) => {
    const pg = blankPage()
    pg.en.title = 'Cover ' + (i + 1)
    pg.layers = [{ id:'photo', kind:'image', photo:sources[i % 3], x:0, y:0, w:1, h:.6 },
      { id:'title', kind:'text', field:'title', x:.1, y:.7, w:.8, size:64 }]
    return pg
  })
  assert.ok((await page.request.put(projects + '/' + seed.id, { data:seed })).ok())
  await page.goto(url + '/#home')
  await button('My projects').click()
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toDataURL, converted = []
    HTMLCanvasElement.prototype.toDataURL = function(...args) {
      if (args[0] === 'image/jpeg' && !this.isConnected) converted.push(this)
      return encode.apply(this, args)
    }
    window.checkSources = () => {
      HTMLCanvasElement.prototype.toDataURL = encode
      return { conversions:converted.length, retained:converted.filter(canvas => canvas.width > 0).length }
    }
  })
  await page.locator('.ws-open').first().click()
  await board.waitFor()
  const converted = await page.evaluate(() => window.checkSources())
  assert.ok(converted.conversions <= 3, 'Five starter pages share three source photos')
  assert.equal(converted.retained, 0, 'Temporary image conversions retained full-size bitmaps')
  await saveLocal(page, false)
  const [row] = await (await page.request.get(projects)).json()
  const endpoint = projects + '/' + row.id
  let reads = 0
  page.on('request', r => {
    if (r.method() === 'GET' && r.url() === endpoint) reads++
  })
  await showProjects()
  assert.equal(reads, 0, 'Projects reuses the saved cover')
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode
    window.coverDecodes = 0
    HTMLImageElement.prototype.decode = function () {
      if (this.src.startsWith('data:image/jpeg;')) window.coverDecodes++
      return decode.call(this)
    }
  })
  await button('Home').click()
  await home.locator('.agenda').waitFor()
  assert.equal(await home.locator('canvas').count(),0)
  await button('My projects').click()
  await page.locator('.ws-thumbnail canvas[data-rendered]').first().waitFor()
  await waitFrames(page)
  assert.equal(reads, 0, 'Visiting the schedule keeps the cover cached')

  assert.equal(await page.evaluate(() => window.coverDecodes), 0, 'Short switches keep the active decode')
  await button('Home').click()
  await home.locator('.agenda').waitFor()
  await page.waitForTimeout(3000)
  await button('My projects').click()
  await page.locator('.ws-thumbnail canvas[data-rendered]').first().waitFor()
  assert.equal(await page.evaluate(() => window.coverDecodes), 1, 'Rebuild the cover after dropping idle images')
  assert.equal(reads, 0, 'Rebuilding a bitmap should not fetch the full project')

  // Simulate a second editor saving between preview and open.
  const change = async name => {
    const doc = await (await page.request.get(endpoint)).json()
    const response = await page.request.put(endpoint, { data: { ...doc, name } })
    assert.equal(response.ok(), true)
    const updated = await response.json()
    assert.equal(updated.revision, doc.revision + 1)
  }
  await change('Updated on another device')
  await page.locator('.ws-open').first().click()
  await board.waitFor()
  assert.equal(reads, 1)
  assert.equal(await page.locator('.pe-title b').innerText(), 'Updated on another device')
  // Keep the same name so only the save receipt can distinguish versions.
  await change('Updated on another device')
  await showProjects()
  assert.equal(reads, 2, 'Newer summary fetches the new cover')
  await page.locator('.ws-open').filter({hasText:'Updated on another device'}).click()
  await board.waitFor()
  assert.equal(reads, 3, 'Projects always re-reads on open')
  await showProjects()
  assert.equal(reads, 3, 'The just-opened revision is now reusable')
  // The preview is still visible, but opening now requires fresh permission.
  await page.route(endpoint, r => r.fulfill({status:403, json:{error:'Access no longer available'}}))
  await page.locator('.ws-open').filter({hasText:'Updated on another device'}).click()
  await page.getByText('Access no longer available', { exact:true }).waitFor()
  assert.equal(reads, 4)
  assert.equal(await board.count(), 0)
  console.log('Clean cover reuse, changed revisions, fresh reads on open and denied access passed.')
})
