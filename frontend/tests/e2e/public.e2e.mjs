import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { mkdir, readFile } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/public'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) console.warn('HTTP', r.status(), r.url())
})
page.setDefaultTimeout(20000)
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(410)
  await page.screenshot({ path: out + '/' + name + '.png' })
  console.log('captured', name)
}
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const hash = (key) => page.evaluate((k) => (location.hash = k), key)
try {
  await page.goto(url)
  await page.getByText('Start designing').waitFor()
  await shot('01-Landing')
  for (const label of ['Templates','Browse templates']) {
    await click(label)
    await page.waitForURL('**/#create')
    await page.locator('.sh-templates').waitFor()
    await hash('landing')
    await page.locator('.launch').waitFor()
  }
  await click('Start designing')
  await page.locator('.sh-home').waitFor()
  await shot('02-Home')
  await page.getByRole('button', {name:'New content',exact:true}).first().click()
  await page.locator('.sh-templates').waitFor()
  await shot('03-Templates')
  await click('Use template')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await shot('04-Canvas')
  await click('Save project')
  await page.waitForFunction(async () => {
    let docs = await (await fetch('/api/projects')).json()
    return docs.length === 1
  })
  const [summary] = await (await page.request.get(url + '/api/projects')).json()
  assert.equal(summary.name, 'Coastal Forms')
  const doc = await (await page.request.get(url + '/api/projects/' + summary.id)).json()
  assert.equal(doc.pages.length, 5)
  await click('Export')
  await page.getByRole('dialog', { name: 'Export design' }).waitFor()
  const dl = page.waitForEvent('download', { timeout: 15000 })
  await click('Save PNG')
  const png = await dl
  await png.saveAs(out + '/export.png')
  const bytes = await readFile(out + '/export.png')
  assert.equal(bytes.readUInt32BE(16), 1080)
  assert.equal(bytes.readUInt32BE(20), 1350)
  await page.keyboard.press('Escape')
  await click('Export')
  await page.locator('.types button').filter({ hasText: 'PNG + JPEG carousel' }).click()
  const archive = page.waitForEvent('download', { timeout: 60000 })
  await click('Save ZIP')
  await (await archive).saveAs(out + '/carousel.zip')
  const files = unzipSync(await readFile(out + '/carousel.zip'))
  const manifest = JSON.parse(strFromU8(files['manifest.json']))
  assert.deepEqual(
    manifest.pages.map((p) => p.id),
    doc.pages.map((p) => p.id),
  )
  for (const record of manifest.pages) {
    const png = Buffer.from(files[record.png])
    assert.equal(png.readUInt32BE(16), 1080)
    assert.equal(png.readUInt32BE(20), 1350)
    assert.equal(files[record.jpeg][0], 255)
    assert.ok(files[record.copy].length)
  }
  await page.keyboard.press('Escape')
  await click('Add page')
  await page.getByText('2 / 6', { exact: true }).waitFor()
  await click('Undo')
  await page.getByText('2 / 5', { exact: true }).waitFor()
  await page.reload()
  await page.locator('body').waitFor()
  await hash('home')
  await page.getByRole('button', { name: 'Search Verso Ctrl K' }).click()
  await click('Resort film')
  await page.locator('.pm-root').waitFor()
  await shot('05-Motion')
  for (const [key, name] of [
    ['brand', '06-Brand-Kit'],
    ['planner', '07-Planner'],
    ['diagrams', '08-Create'],
    ['info', '09-Info'],
    ['media', '10-Media'],
    ['quick', '11-Quick'],
    ['packs', '12-Packs'],
  ]) {
    await hash(key)
    await page.locator('.ss-' + key).waitFor()
    await shot(name)
  }
  await hash('diagrams')
  await page.locator('.ss-diagrams .sh-grid').waitFor()
  const categories = page.locator('.ss-diagrams .create-category select')
  assert.equal(await categories.locator('option').count(),8)
  for (let i = 1; i < 8; i++) {
    await categories.selectOption({index:i})
    assert.ok((await page.locator('.ss-diagrams .sh-open').count()) > 1)
  }
  await categories.selectOption({index:0})
  assert.equal(await page.locator('.ss-diagrams .sh-open').count(), 8)
  await click('Next results')
  assert.equal(await page.locator('.ss-diagrams .sh-open').count(), 1)
  await click('Previous results')
  for (const name of [
    'Genogram',
    'Flowchart',
    'Org Chart',
    'Mind Map',
    'Brainstorming',
    'Kanban',
    'Gantt Chart',
    'Monthly Timeline',
    'SWOT Analysis',
  ]) {
    await page.locator('.ss-diagrams .sh-grid').waitFor()
    if(name==='SWOT Analysis')await click('Next results')
    await click(name)
    assert.equal(await page.locator('.sh-details h2').innerText(),name)
    await page.locator('.sh-details canvas[data-rendered]').waitFor()
    await click('Use template')
    await click('Open in editor')
    await page.locator('.pe-board').waitFor()
    await click('Save project')
    await page.waitForFunction(
      async (name) => (await (await fetch('/api/projects')).json()).some((d) => d.name === name),
      name,
    )
    await page
      .locator('.pe-board canvas[width="1080"]')
      .first()
      .screenshot({ path: out + '/diagram-' + name.replaceAll(' ', '-') + '.png' })
    await hash('diagrams')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  for (const key of [
    'landing',
    'home',
    'templates',
    'brand',
    'planner',
    'create',
    'diagrams',
    'videos',
    'media',
    'quick',
    'info',
    'packs',
  ]) {
    await hash(key)
    await page.waitForTimeout(240)
    const excess = await page.evaluate(() => {
      const body = document.querySelector('.ss-body') || document.querySelector('.launch')
      return body ? body.scrollWidth - body.clientWidth : 1000
    })
    console.log('mobile overflow', key, excess)
    assert.equal(excess, 0, key + ' overflows on a 390-pixel phone')
    if (['landing','home','templates','brand','planner'].includes(key)) await shot('phone-' + key)
  }
  await hash('canvas')
  await page.locator('.pe-board canvas').first().waitFor()
  await shot('phone-canvas')
  await click('Video editor')
  await page.locator('.pm-screen canvas').waitFor()
  await shot('phone-motion')
  assert.deepEqual(errors, [])
  console.log('Passed public navigation, canvas save and export, history, 9 diagram saves')
} catch (e) {
  await shot('failure')
  console.error(errors)
  console.error((await page.locator('body').innerText()).slice(-500))
  throw e
} finally {
  await browser.close()
}
