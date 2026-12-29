// Exercise the real inspector on a fresh local project, including the dark moon
// outline that used to disappear against a dark inspector.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { designFolds } from '../helpers/design-folds.mjs'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', hasTouch: true })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const panel = page.locator('.pe-inspect')
const source = panel.locator('.vf-source')
const groups = source.locator('details.sv-fold')
const tiles = source.locator('.vf-swaps button[aria-pressed]:visible')
const preview = page.locator('dialog.vf-preview')
const button = (name, root = panel) => root.getByRole('button', { name, exact: true })
const field = name => panel.getByLabel(name, { exact: true })
const tab = name => button(name, panel.locator('.ss-tabs'))
const fold = name => panel.locator('summary[aria-label="' + name + '"]')
const savedElement = async () => {
  await saveLocal(page, false)
  const [summary] = await (await page.request.get(url + '/api/projects')).json()
  const doc = await (await page.request.get(url + '/api/projects/' + summary.id)).json()
  const objects = doc.pages[0].layers.filter(layer => layer.kind === 'element')
  assert.equal(objects.length, 1, 'A replacement must edit the existing layer')
  return objects[0]
}

// Measure rendered pixels inside this monochrome SVG, including whatever
// background the preview is actually displayed on, without counting its border.
async function assertContrast(svg) {
  const png = await svg.screenshot({ animations: 'disabled' })
  const contrast = await page.evaluate(async data => {
    const img = await createImageBitmap(new Blob([data], {type:'image/png'}))
    const w = img.width, h = img.height
    const ctx = new OffscreenCanvas(w, h).getContext('2d')
    ctx.drawImage(img, 0, 0)
    // The centre strip crosses both bracket strokes.
    const pixels = ctx.getImageData(4, Math.floor(h / 2) - 2, w - 8, 5).data
    const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4
    let lo = 1, hi = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const l = .2126 * linear(pixels[i]) + .7152 * linear(pixels[i + 1]) + .0722 * linear(pixels[i + 2])
      lo = Math.min(lo, l)
      hi = Math.max(hi, l)
    }
    return (hi + .05) / (lo + .05)
  }, new Uint8Array(png))
  assert.ok(contrast >= 3, 'The bracket strokes must be visible in dark mode, measured ' + contrast)
}

try {
  await page.goto(url + '/#create')
  await button('Blank post', page).click()
  await page.locator('.sv-modes [data-stage="design"]').click()
  await page.locator('html[data-theme=dark]').waitFor()
  await button('Elements', page.locator('.sv-band')).click()
  const gallery = page.locator('.sv-gallery')
  await gallery.getByLabel('Search elements').fill('crater moon')
  await button('Crater moon', gallery).click()
  await source.locator('.vf-current svg[viewBox]').first().waitFor()
  assert.equal(await tab('Content').getAttribute('aria-pressed'), 'true')
  assert.equal(await groups.first().locator('summary').getAttribute('aria-label'), 'Hand-drawn artwork')
  assert.equal(await groups.count(), 10)
  assert.equal(await source.locator('details[open]').count(), 0)
  await fold('Hand-drawn artwork').press('Enter')
  await tiles.first().waitFor()
  assert.ok(await tiles.count() > 6, 'Browse beyond the old six-item page without searching')
  assert.equal(await source.locator('.vf-swaps [aria-pressed=true]:visible').innerText(), 'Crater moon')
  await source.locator('.vf-magnify:visible').first().click()
  await preview.waitFor()
  const title = preview.locator('header strong')
  const initial = await title.innerText()
  await button('Next element', preview).click()
  assert.notEqual(await title.innerText(), initial)
  await button('Previous element', preview).click()
  assert.equal(await title.innerText(), initial)
  await page.keyboard.press('ArrowRight')
  assert.notEqual(await title.innerText(), initial)
  await page.keyboard.press('Escape')
  await preview.waitFor({ state:'hidden' })
  assert.equal(await tiles.count(), 14)
  await fold('Illustrations').click()
  assert.equal(await source.locator('details[open]').count(), 2)
  await fold('Hand-drawn artwork').click()
  assert.equal(await source.locator('details[open] summary').getAttribute('aria-label'), 'Illustrations')
  await fold('Illustrations').click()

  await designFolds(page, 'Layer details')
  await field('Layer name').fill('Night sky')
  await button('Illustration · #FFBE49').click()
  await field('Illustration hex').fill('#E40067')
  await field('Illustration hex').press('Enter')
  await button('Close colours').click()
  await tab('Motion').click()
  await fold('Motion settings').click()
  await button('Animate object').click()
  await fold('Timing').click()
  await field('Animation duration').fill('2')
  await field('Animation duration').press('Enter')
  const moon = await savedElement()
  assert.equal(moon.elementId, 232)
  assert.equal(moon.name, 'Night sky')
  assert.equal(moon.motion.drawDuration, 2000)
  assert.equal(moon.elementPalette['#FFBE49'].toUpperCase(), '#E40067')

  await tab('Content').click()
  await field('Find replacement').fill('Brackets')
  await tiles.first().waitFor()
  assert.equal(await tiles.count(), 1)
  await assertContrast(tiles.locator('svg[viewBox="0 0 270 160"]'))
  await source.locator('.vf-magnify:visible').click()
  await button('Replace element', preview).click()
  await preview.waitFor({ state:'hidden' })
  const replacement = await savedElement()
  const { elementPalette, ...rest } = moon
  assert.deepEqual(replacement, { ...rest, elementId:2 })
  await page.getByTitle('Undo', { exact:true }).click()
  assert.deepEqual(await savedElement(), moon, 'Undo must restore the customised moon and its paints')

  await page.setViewportSize({ width:320, height:640 })
  await page.getByTitle('Open inspector', { exact:true }).tap()
  await source.locator('.vf-current').tap()
  await preview.waitFor()
  assert.ok(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await button('Close preview', preview).tap()
  assert.ok(await source.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  assert.deepEqual(errors, [])
  console.log('Dark thumbnails, category browsing, preview navigation, search, safe replacement, undo and narrow touch preview passed.')
} finally {
  await browser.close()
}
