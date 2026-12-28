// Android-sized display in a touch browser. No physical-device claim.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 360, height: 806 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const input = (name) => page.getByLabel(name, { exact: true })
const tap = async (name) => button(name).tap()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(9000)
async function within(name) {
  const visible = await button(name).evaluate((el) => {
    const box = el.getBoundingClientRect()
    return (
      box.width > 0 &&
      box.x >= 0 &&
      box.right <= innerWidth + 1 &&
      box.bottom <= innerHeight + 1 &&
      el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    )
  })
  assert.ok(visible, name + ' is reachable without horizontal scrolling')
}
async function saved() {
  await saveLocal(page, false)
  const [item] = await (await page.request.get(base + '/api/projects')).json()
  return await (await page.request.get(base + '/api/projects/' + item.id)).json()
}
try {
  await page.goto(base + '/#projects')
  await page.locator('.ws-project .ws-open').first().click()
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  for (const name of [
    'My projects',
    'Edit on canvas',
    'Delete current page',
    'More',
    'Open inspector',
    'Media',
    'Video editor',
    'Shapes',
    'Layers',
  ])
    await within(name)
  await tap('More')
  await tap('Backgrounds')
  await input('Page colour hex').fill('#632345')
  await tap('Apply page colour')
  await page.getByText('Restore cover', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Apply colour to all/ }).tap()
  await tap('Close tools')
  const doc = await saved()
  assert.ok(doc.pages.length > 1 && doc.pages.every((x) => x.fill === '#632345' && x.style === 12))
  assert.ok(doc.pages[0].layers.find((l) => l.id === 'photograph').hidden)
  await page.waitForFunction(() => {
    const c = document.querySelector('.pe-board canvas')
    return c && [...c.getContext('2d').getImageData(0, 0, 1, 1).data].join(',') === '99,35,69,255'
  })
  await tap('More')
  await tap('Backgrounds')
  const spectrum = page.locator('.paint-field').filter({ has: input('Page colour hex') }).locator('.ss-spectrum')
  await spectrum.locator('summary').tap()
  const plane = spectrum.locator('.ss-spectrum-plane')
  await plane.tap({ position: { x: 30, y: 15 } })
  const hue = input('Page colour · Hue')
  const oldHue = await hue.inputValue()
  await hue.press('ArrowLeft')
  assert.notEqual(await hue.inputValue(), oldHue)
  await spectrum.getByRole('button', { name: /Use #/ }).tap()
  assert.notEqual(await input('Page colour hex').inputValue(), '#632345')
  await tap('Close tools')
  await tap('Undo')
  assert.deepEqual((await saved()).pages, doc.pages, 'a colour drag commits one undo step')
  await tap('More')
  await tap('Backgrounds')
  await tap('No colour · default paper')
  await tap('Close tools')
  const paper = (await saved()).pages
  assert.equal(paper[0].style, 12)
  assert.ok(!paper[0].fill && !paper[0].picture && !paper[0].background && paper[0].light)
  assert.deepEqual(paper.slice(1), doc.pages.slice(1))
  const alpha = await page.locator('.pe-board canvas').first().evaluate(c => c.getContext('2d').getImageData(0,0,1,1).data[3])
  assert.equal(alpha, 255)
  await tap('Undo')
  assert.deepEqual((await saved()).pages, doc.pages)
  await input('Text frame fill').fill('#314256')
  await input('Text colour').fill('#f2fdff')
  const [title] = (await saved()).pages[0].layers.filter((l) => l.field === 'title')
  assert.equal(title.textBackground.toLowerCase(), '#314256')
  assert.equal(title.ink.toLowerCase(), '#f2fdff')
  await tap('Video editor')
  await page.locator('.pm-monitor canvas').waitFor()
  await within('Import video')
  await within('Play')
  await tap('Play')
  await button('Pause').waitFor()
  const clock = page.locator('.pm-controls code')
  const before = await clock.textContent()
  await page.waitForFunction(
    (v) => document.querySelector('.pm-controls code').textContent !== v,
    before,
  )
  await tap('Pause')
  await tap('Video settings')
  await input('Clip length').waitFor()
  await tap('Done')
  await tap('Back to canvas')
  await button('Backgrounds').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    '720 × 1612 touch browser passed. Cover, custom page and text colours, save, video tabs, playback and return.',
  )
} finally {
  await browser.close()
}
