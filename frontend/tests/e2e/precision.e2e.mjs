import { designFolds } from '../helpers/design-folds.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { chromium } from 'playwright'
import { createProject } from '../../src/features/projects/model.ts'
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
  (name === 'Rotation' ? page : page.locator('.vo-settings')).getByLabel(name, { exact: true }).first()
const screen = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const options = async () => {
  await loc('.pe-title b').tap()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await tap('Project options')
  await page.getByRole('dialog', { name: 'Project options' }).waitFor()
  await page.keyboard.press('Escape')
}
try {
  const project=createProject()
  assert.ok((await page.request.put(url+'/api/projects/'+project.id,{data:project})).ok())
  await page.goto(url + '/#projects')
  await page.locator('.ws-project .ws-designs .ws-open').first().click()
  await loc('.pe-board canvas[width="1080"]').waitFor()
  await options()
  await tap('Video editor')
  await loc('.pm-screen').waitFor()
  await options()
  await tap('Colour settings')
  await openVideoGroups(page, 'Colour adjustments')
  await tap('Increase brightness')
  assert.equal(await page.getByLabel('Brightness', { exact: true }).inputValue(), '101')
  await tap('Decrease brightness')
  assert.equal(await page.getByLabel('Brightness', { exact: true }).inputValue(), '100')
  await tap('Back to canvas')
  await loc('.pe-board').waitFor()
  await page.locator('.ss-tabs').getByRole('button',{name:'Layout',exact:true}).tap()
  await designFolds(page, 'Position')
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
  if(page.viewportSize().width<=680)await tap('More')
    await tap('Graphics')
  await tap('Progress bar')
  assert.equal(await page.locator('dialog[open]').count(),0)
  await designFolds(page, 'Graphic')
  await loc('.vo-settings').waitFor()
  assert.equal(await input('Percent').inputValue(),'72')
  await input('Percent').fill('105')
  assert.equal(await page.getByRole('button', { name: 'Apply changes' }).isEnabled(), false)
  await input('Percent').fill('64')
  await input('Measure').fill('Scholarships funded')
  await input('Position').selectOption('top')
  await input('Accent colour').fill('#de7700')
  await tap('Apply changes')
  await screen('progress')
  assert.ok((await page.locator('.pe-layer').count()) > before)
  await tap('Undo')
  assert.equal(await input('Percent').inputValue(),'72')
  await tap('Undo')
  assert.equal(await page.locator('.pe-layer').count(), before)
  await tap('Redo')
  await tap('Redo')
  await tap('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const saved = await (await page.request.get(url + '/api/projects/' + project.id)).json()
  const group = saved.pages[0].layers.filter((l) => l.folderName === 'Progress bar')
  const bar = group.find(l=>l.name==='Progress')
  assert.ok(Math.abs(bar.w/group.find(l=>l.name==='Track').w-.64)<1e-6)
  assert.equal(bar.ink,'#de7700')
  assert.ok(group[0].y<.1)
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
    if(page.viewportSize().width<=680)await tap('More')
    await tap('Graphics')
    await tap('Compare values')
    if(!await loc('.pe-group-inspector').isVisible()) await tap('Group settings')
    await designFolds(page, 'Graphic')
    const settings = loc('.vo-settings')
    await settings.waitFor()
    assert.ok(await settings.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), String(width))
    await screen('bars' + width)
    await input('Value 2').fill('0')
    await tap('Apply changes')
    assert.equal(await input('Value 2').inputValue(),'0')
    await tap('Close inspector')
    await tap('Undo')
    await tap('Undo')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Project options, steppers, graphic inspector, undo/redo, saved folder and responsive insertion passed.',
  )
} catch (e) {
  await screen('error')
  throw e
} finally {
  await browser.close()
}
