// A timeline tap selects a scene. Only an explicit tool enters an editor.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/video-editor'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7500)
const el = (selector) => page.locator(selector)
const label = (name) => page.getByLabel(name, { exact: true })
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const tap = (name) => button(name).tap()
const settle = async () =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
const screenshot = async (name) => {
  await settle()
  await page.screenshot({ path: out + '/' + name + '.png' })
}
const check = async (selectors) => {
  await settle()
  for (const selector of selectors) {
    const item = el(selector).first()
    const status = await item.evaluate((e) => {
      const { left, right, top, bottom } = e.getBoundingClientRect()
      return {
        left,
        right,
        top,
        bottom,
        overflow: e.scrollWidth - e.clientWidth,
        width: innerWidth,
        height: innerHeight,
      }
    })
    assert.ok(
      status.left >= -1 &&
        status.right <= status.width + 1 &&
        status.top >= -1 &&
        status.bottom <= status.height + 1 &&
        status.overflow <= 1,
      selector + ' ' + JSON.stringify(status),
    )
  }
}
try {
  await page.goto(url + '/#motion')
  await el('.pm-screen canvas').waitFor()
  await tap('Duplicate clip')
  await el('.pm-bin input[type=search]').fill('no matching clip')
  await tap('No matches · Clear search')
  assert.equal(await el('.pm-assets button').count(), 2)
  await el('.pm-assets button').first().tap()
  await el('.pm-title').last().tap()
  assert.equal(await el('.pm-clip').last().getAttribute('aria-pressed'), 'true')
  await tap('Text')
  const before = await label('Scene text').inputValue()
  await label('Scene text').fill('Studio journal')
  assert.equal(await el('.pm-title').last().textContent(), 'Studio journal')
  await tap('Undo')
  assert.equal(await label('Scene text').inputValue(), before)
  await tap('Redo')
  assert.equal(await label('Scene text').inputValue(), 'Studio journal')
  const count = await label('Text layer').locator('option').count()
  await tap('Add text layer')
  assert.equal(await label('Text layer').locator('option').count(), count + 1)
  for (const name of [
    'Toggle bold',
    'Toggle italic',
    'Toggle underline',
    'Align right',
    'Align center',
    'Align left',
  ]) {
    await tap(name)
    assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
  }
  await label('Scene text').fill('New scene')
  await tap('Video settings')
  await tap('Edit text')
  assert.equal(await label('Scene text').inputValue(), 'Studio journal')
  await label('Text layer').selectOption({ index: count })
  assert.equal(await label('Scene text').inputValue(), 'New scene')
  await tap('Video settings')
  await label('Preview size').selectOption('0.75')
  await tap('Focus preview')
  await tap('Exit focus')
  await label('Preview size').selectOption('1')
  await tap('Zoom in')
  assert.equal(await label('Timeline zoom').inputValue(), '1.25')
  await tap('Fit timeline')
  assert.equal(await label('Timeline zoom').inputValue(), '1')
  for (const [width, height] of [
    [1366, 768],
    [1600, 1000],
    [1920, 1080],
    [1024, 768],
    [768, 1024],
    [360, 806],
    [320, 640],
    [806, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await settle()
    for (const selector of ['.pm-title', '.pm-clip', '.pm-screen canvas']) {
      await el(selector).first().tap()
      assert.ok(await el('.pm-root').isVisible())
      assert.equal(await page.getByRole('dialog').count(), 0)
      assert.equal(await el('.pm-sheet-open').count(), 0)
      assert.equal(await el('.pm-text').count(), 0)
    }
    if (await button('Browse project media').isVisible()) {
      await tap('Browse project media')
      await el('.pm-library-open .pm-assets button').first().tap()
      assert.equal(await el('.pm-library-open').count(), 0)
      assert.ok(await el('.pm-root').isVisible())
    }
    await screenshot('editor-' + width)
    await check([
      '.pm-root',
      '.pm-monitor',
      '.pm-controls',
      '.pm-monitor .pe-tools',
      '.pm-options',
      '.pm-options .pm-tabs',
      '.pm-screen canvas',
    ])
    if (await button('Timeline controls').isVisible()) {
      await tap('Timeline controls')
      await tap('Zoom in')
      await tap('Fit timeline')
      await tap('Timeline controls')
    }
    await tap('Safe area')
    await tap('Text settings')
    await label('Scene text').fill('A field guide ' + width)
    await screenshot('text-' + width)
    await el('.pm-type-tools').scrollIntoViewIfNeeded()
    await check(['.pm-options', '.pm-type-tools', '.pm-screen canvas'])
    if (await el('.pm-options-close').isVisible()) await tap('Done')
    await tap('Video settings')
    if (await el('.pm-options-close').isVisible()) await tap('Done')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Video editor passed: eight layouts, scene selection, text editing, undo, styles, fit and focus.',
  )
} catch (error) {
  await screenshot('failure')
  console.error(errors)
  throw error
} finally {
  await browser.close()
}
