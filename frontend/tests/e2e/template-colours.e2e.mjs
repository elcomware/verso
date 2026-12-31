// Start the local server with a temporary empty profile and Ultimate preview.
// Run this independently of the other suites. The test creates a kit and seven projects.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { contrast } from '../../src/features/brand/brand.ts'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: {width: 1440, height: 960}, serviceWorkers: 'block' })
page.setDefaultTimeout(14000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const brand = {
  name: 'Garden press', ink: '#103e31', paper: '#fffaf1', accent: '#a22b3d', font: 'Inter', logo: '',
}
const toggle = page.getByRole('checkbox', {name: 'Use brand colours by default', exact: true})
const card = title => page.locator('.cg-card').filter({hasText: title})
const ids = new Set()
const lower = hex => hex?.toLowerCase()

async function read(path) {
  return page.evaluate(async path => {
    const response = await fetch('/api/' + path)
    if (!response.ok) throw Error('Failed to read ' + path)
    return response.json()
  }, path)
}
async function openCopy(title) {
  await card(title).click()
  const [res] = await Promise.all([
    page.waitForResponse(r => r.request().method() === 'PUT' && r.url().startsWith(url + '/api/projects/')),
    page.getByRole('button', {name: 'Open a copy', exact: true}).click(),
  ])
  assert.ok(res.ok(), title + ' save failed with ' + res.status())
  const {id} = await res.json()
  assert.ok(!ids.has(id), title + ' must open a new copy')
  ids.add(id)
  return read('projects/' + id)
}

// Sample a clear part of the printed margin. Checking pixels catches a stale
// preview even when both the checkbox and saved palette are already correct.
async function checkPreview(hex) {
  const canvas = card('Step by step').locator('canvas')
  await canvas.waitFor()
  const rgb = hex.slice(1).match(/../g).map(pair => Number.parseInt(pair, 16))
  await page.waitForFunction(({el, rgb}) => {
    if (!el.width || !el.height) return false
    const pixel = el.getContext('2d').getImageData(3, 3, 1, 1).data
    return pixel[3] === 255 && rgb.every((v,i) => Math.abs(pixel[i] - v) <= 1)
  }, {el: await canvas.elementHandle(), rgb})
}

function checkFlow(pg) {
  const title = pg.layers.find(l => l.field === 'title')
  assert.equal(lower(title?.ink), brand.ink)
  assert.ok(contrast(title.ink, pg.fill) >= 4.5, 'Readable title on the page')
  const numbers = pg.layers.filter(l => l.kind === 'text' && /^0[1-3]$/.test(l.en))
  assert.equal(numbers.length, 3)
  for (const number of numbers) {
    const badge = pg.layers[pg.layers.indexOf(number) - 1]
    assert.equal(badge.kind, 'box')
    assert.ok(contrast(number.ink, badge.ink) >= 4.5, 'Readable number ' + number.en)
  }
}

try {
  await page.route('**/*', route => route.request().url().startsWith(url + '/') ? route.continue() : route.abort())
  await page.goto(url + '/#create')
  await card('Violet Grid').waitFor()
  const status = await read('billing')
  assert.ok(status.preview && !status.configured && !status.signedIn, 'Use an unconfigured local preview')
  assert.deepEqual(await read('projects'), [], 'Run against an empty temporary project directory')
  assert.deepEqual(await read('kits'), {brand:null, packs:[]}, 'Use a fresh profile with no saved assets')
  await page.getByRole('button',{name:'Set brand colours'}).click()
  const modal=page.getByRole('dialog',{name:'Brand colours'})
  for (const [field,key] of [['Brand name','name'],['Ink hex','ink'],['Paper hex','paper'],['Accent hex','accent']]) {
    await modal.getByLabel(field,{exact:true}).fill(brand[key])
  }
  const submit=modal.getByRole('button',{name:'Save and use colours'})
  assert.ok((await submit.boundingBox()).height>=40)
  await submit.click()
  await modal.waitFor({state:'detached'})
  assert.deepEqual((await read('kits')).brand, brand)
  await page.reload()
  await toggle.waitFor()
  assert.ok(await toggle.isChecked(), 'A saved brand is used by default')
  await checkPreview(brand.paper)
  await toggle.uncheck()
  await checkPreview('#f9f7f2')
  const original = await openCopy('Violet Grid')
  assert.equal(original.pages.length, 5)
  assert.ok(original.pages.every(pg => lower(pg.fill) === '#ffffff'))
  assert.ok(original.pages[0].layers.some(l => lower(l.ink) === '#4e36db'))

  await page.goto(url + '/#create')
  await page.reload()
  await toggle.waitFor()
  assert.ok(!await toggle.isChecked(), 'Original colours survive a reload')
  await page.setViewportSize({width:390, height:850})
  await toggle.check()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), 'Mobile controls fit')
  await page.reload()
  await toggle.waitFor()
  assert.ok(await toggle.isChecked(), 'Brand colours survive a reload')
  await page.setViewportSize({width:1440, height:960})
  await checkPreview(brand.paper)

  for (const [name, kind, total] of [
    ['Violet Grid','carousel',5],
    ['Coral Noir','carousel',4],
    ['Indigo Wave','carousel',5],
    ['Step by step','infographic',1],
    ['Process map','diagram',1],
    ['Draw a process','video',1],
  ]) {
    await page.goto(url + '/#create')
    assert.ok(await toggle.isChecked(),name)
    const doc = await openCopy(name)
    assert.equal(doc.contentType,kind)
    assert.equal(doc.pages.length,total)
    for (const pg of doc.pages) {
      assert.equal(lower(pg.fill),['Coral Noir','Indigo Wave'].includes(name) ? brand.ink : brand.paper,name)
      assert.ok(pg.layers.some(l => lower(l.ink) === brand.accent), name + ' uses the saved accent')
      if (kind !== 'carousel') checkFlow(pg)
    }
    if (name === 'Violet Grid') {
      const cover = doc.pages[0].layers
      assert.equal(lower(cover.find(l => l.name === 'Cover headline')?.ink), brand.ink)
      assert.equal(lower(cover.find(l => l.name === 'Button disc')?.ink), brand.accent)
    }
    if (name === 'Coral Noir') {
      for (let j=1; j<=3; j++) {
        const path = new URL('../../../assets/builtin/images/creative/beauty-' + j + '.jpg',import.meta.url)
        const originalPhoto = 'data:image/jpeg;base64,' + await readFile(path, 'base64')
        assert.ok(doc.pages[j].layers.some(l => l.photo === originalPhoto), 'Photo ' + j + ' is unchanged')
      }
    }
    if (kind === 'video') assert.equal(doc.pages[0].timing.effect, 'Line reveal')
  }
  assert.deepEqual(await read('projects/' + original.id),original, 'Earlier copies keep their own colours')
  assert.deepEqual((await read('kits')).brand,brand)
  assert.deepEqual(errors,[])
  console.log('Brand preference, live preview, mobile toggle, six themed copies and the original passed.')
} finally {
  await browser.close()
}
