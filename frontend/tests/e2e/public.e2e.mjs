import {projectInput} from '../helpers/native.mjs'
import { build } from 'esbuild'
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
  await page.locator('.launch-copy .sb').waitFor()
  await shot('01-Landing')
  for (const label of ['Templates','Browse templates']) {
    await click(label)
    await page.waitForURL('**/#landing/templates')
    await page.locator('#site-templates').waitFor()
    await click('Verso home')
  }
  await page.locator('.launch-copy .sb').click()
  await page.locator('.wel-guest').click()
  await page.locator('.sh-home').waitFor()
  await shot('02-Home')
  await page.getByRole('button', {name:'New content',exact:true}).first().click()
  await page.getByRole('dialog').getByRole('button',{name:'Browse templates',exact:true}).click()
  await page.getByRole('group',{name:'Library',exact:true}).getByRole('button',{name:'Templates',exact:true}).click()
  await click('Design ideas')
  await page.locator('.sh-templates').waitFor()
  await page.locator('.vi-options button').nth(3).waitFor()
  await shot('03-Templates')
  const generated = await page.locator('.vi-selected .gallery-preview-header h2').innerText()
  await click('Open a copy')
  await page.locator('.pe-board canvas').first().waitFor()
  assert.equal(await page.locator('.pe-title b').getAttribute('title'), generated)
  await click('Save project')
  await page.getByText('Saved locally', {exact:true}).waitFor()
  await hash('projects')
  await page.locator('.ss-projects').waitFor()
  // Coastal Forms and Resort film are legacy designs. Generate the real
  // bundled recipes and bring them back through the supported file importer.
  const proof = await build({
    stdin: { contents:"export {buildDesign} from './src/features/catalog/catalog'",resolveDir:process.cwd() },
    define:{'import.meta.url':'location.href'}, bundle:true, format:'iife', globalName:'collection', loader:{'.jpg':'dataurl'}, write:false,
  })
  await page.route(url+'/collection.js',r=>r.fulfill({contentType:'text/javascript',body:proof.outputFiles[0].text}))
  await page.addScriptTag({url:url+'/collection.js'})
  const importDesign = async id => {
    const json = await page.evaluate(async id=>JSON.stringify(await collection.buildDesign(id)),id)
    await page.locator('.ss-body input[accept*=".verso,"]').setInputFiles(projectInput(JSON.parse(json)))
  }
  await importDesign('coast')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await shot('04-Canvas')
  await click('Save project')
  await page.waitForFunction(async () => {
    let docs = await (await fetch('/api/projects')).json()
    return docs.length === 2
  })
  const saved = await (await page.request.get(url + '/api/projects')).json()
  const summary = saved.find(row => row.name === 'Coastal Forms (copy)')
  assert.ok(summary)
  assert.ok(saved.some(row => row.name === generated))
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
  await hash('projects')
  await importDesign('film')
  await page.locator('.pm-root').waitFor()
  await page.reload()
  await page.locator('body').waitFor()
  await hash('home')
  await page.getByRole('button', { name: 'Search Verso Ctrl K' }).click()
  await page.getByLabel('Search tools, projects and templates').fill('Resort film')
  await click('Resort film (copy)')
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
  const layouts = page.locator('dialog.tool-sheet')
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
    await hash('diagrams')
    await click('Blank diagram')
    await page.locator('.sv-modes [data-stage=design]').click()
    await click('Templates')
    const category=layouts.getByLabel('Template category')
    await category.waitFor()
    assert.equal(await category.inputValue(),'diagram')
    // Nine blank diagram types and the shared Process map.
    assert.equal(await layouts.locator('.layout-card').count(),10)
    await layouts.getByLabel('Find a page template').fill(name)
    const tile=layouts.getByRole('button',{name,exact:true})
    await tile.locator('canvas[data-rendered]').waitFor()
    await tile.click()
    await layouts.waitFor({state:'hidden'})
    await click('Project options')
    await page.getByLabel('Project name').fill(name)
    await click('Rename')
    await click('Save project')
    await page.waitForFunction(
      async (name) => (await (await fetch('/api/projects')).json()).some((d) => d.name === name),
      name,
    )
    const projects = await (await page.request.get(url + '/api/projects')).json()
    const diagram = projects.find(row => row.name === name)
    const savedDiagram = await (await page.request.get(url + '/api/projects/' + diagram.id)).json()
    assert.equal(savedDiagram.pages[0].en.title, name)
    assert.ok(savedDiagram.pages[0].layers.length > 3)
    await page
      .locator('.pe-board canvas[width="1920"]')
      .first()
      .screenshot({ path: out + '/diagram-' + name.replaceAll(' ', '-') + '.png' })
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
  await page.locator('.sv-modes [data-stage=video]').click()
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
