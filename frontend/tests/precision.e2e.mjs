import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/precision'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(5500)
const loc = (s) => page.locator(s).first()
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const input = (name) =>
  (name === 'Rotation' ? page : page.locator('dialog[open]')).getByLabel(name, { exact: true }).first()
const screen = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const options = async () => {
  await loc('.pe-title b').tap()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await tap('Project options')
  await page.getByRole('dialog', { name: 'Project options' }).waitFor()
  await page.keyboard.press('Escape')
}
try {
  await page.goto(url + '/#projects')
  await page.locator('.ws-project .ws-open').first().click()
  await loc('.pe-board canvas[width="1080"]').waitFor()
  await options()
  await tap('Video editor')
  await loc('.pm-screen').waitFor()
  await options()
  await tap('Colour settings')
  await tap('Increase brightness')
  assert.equal(await page.getByLabel('Brightness', { exact: true }).inputValue(), '101')
  await tap('Decrease brightness')
  assert.equal(await page.getByLabel('Brightness', { exact: true }).inputValue(), '100')
  await tap('Back to canvas')
  await loc('.pe-board').waitFor()
  await page.locator('.ss-tabs').getByRole('button',{name:'Layout',exact:true}).tap()
  const rot = input('Rotation')
  const checkRotation = (value) =>
    page.waitForFunction((v) => document.querySelector('input[aria-label=Rotation]')?.value === v, value)
  await tap('Increase rotation')
  await checkRotation('1')
  await tap('Decrease rotation')
  await checkRotation('0')
  await rot.press('Shift+ArrowDown')
  await checkRotation('-10')
  await rot.fill('67')
  await rot.press('Escape')
  await checkRotation('-10')
  await rot.fill('300')
  await rot.press('Enter')
  await checkRotation('180')
  assert.ok(await page.getByRole('button', { name: 'Increase rotation' }).isDisabled())
  await rot.fill('0')
  await rot.press('Enter')
  const before = await page.locator('.pe-layer').count()
  await tap('Insert')
  await tap('Progress bar')
  await page.keyboard.press('Escape')
  await loc('dialog[open]').waitFor({ state: 'hidden' })
  await tap('Progress bar')
  await input('Percent').fill('105')
  assert.equal(await page.getByRole('button', { name: 'Insert graphic' }).isEnabled(), false)
  await input('Percent').fill('64')
  await input('Measure').fill('Scholarships funded')
  await loc('dialog[open] canvas[data-rendered]').waitFor()
  await screen('progress')
  await tap('Insert graphic')
  await loc('.pe-folder-heading').waitFor()
  assert.ok((await page.locator('.pe-layer').count()) > before)
  await tap('Undo')
  assert.equal(await page.locator('.pe-layer').count(), before)
  await tap('Redo')
  await loc('.pe-folder-heading').waitFor()
  await tap('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const [record] = await (await page.request.get(url + '/api/projects')).json()
  const saved = await (await page.request.get(url + '/api/projects/' + record.id)).json()
  const group = saved.pages[0].layers.filter((l) => l.folderName === 'Progress bar')
  assert.ok(group.length > 2 && new Set(group.map((l) => l.folderId)).size === 1)
  assert.ok(group.some((l) => l.en === 'Scholarships funded'))
  for (const [width, height] of [
    [768, 1024],
    [360, 806],
    [320, 640],
    [806, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(160)
    await tap('Insert')
    await tap('Compare values')
    const dialog = loc('dialog[open]')
    await loc('dialog[open] canvas[data-rendered]').waitFor()
    assert.ok(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), String(width))
    await screen('bars' + width)
    await tap('Insert graphic')
    await dialog.waitFor({ state: 'hidden' })
    await tap('Undo')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Project options, steppers, graphic preview, undo/redo, saved folder and responsive insertion passed.',
  )
} catch (e) {
  await screen('error')
  throw e
} finally {
  await browser.close()
}
