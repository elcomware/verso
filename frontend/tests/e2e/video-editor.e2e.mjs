// A timeline tap selects a scene. Only an explicit tool enters an editor.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/video-editor'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1366, height: 768 }, hasTouch: true })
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
// The editor switches surfaces without changing the artwork or the user's
// workspace theme. Check rendered colour pairs after each responsive reflow.
const checkMotionPalette = async () => {
  const failures = await page.evaluate(() => {
    const luminance = (rgb) => {
      const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map((n) => {
        const c = Number(n) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const failures = []
    for (const selector of [
      '.pe-head', '.pm-controls', '.pm-scroll', '.pm-bin', '.pm-options',
      '.pm-ruler small', '.pm-clip .pm-scene-title', '.pm-clip', '.pm-sound',
      '.pm-tabs button', '.pm-text textarea', '.pm-text .copy-scope', '.pm-options-close',
      '.pm-bin input[type=search]',
    ]) {
      for (const node of document.querySelectorAll(selector)) {
        if (!node.getClientRects().length) continue
        let parent = node
        while (parent && getComputedStyle(parent).backgroundColor === 'rgba(0, 0, 0, 0)') {
          parent = parent.parentElement
        }
        const bg = parent ? luminance(getComputedStyle(parent).backgroundColor) : 1
        const fg = luminance(getComputedStyle(node).color)
        if (bg > 0.15 || (fg + 0.05) / (bg + 0.05) < 4.5) failures.push(selector)
        if (node.hasAttribute('placeholder')) {
          const placeholder = luminance(getComputedStyle(node, '::placeholder').color)
          if ((placeholder + 0.05) / (bg + 0.05) < 4.5) failures.push(selector + '::placeholder')
        }
      }
    }
    return failures
  })
  assert.deepEqual(failures, [], 'Expected dark video controls and readable text')
}
try {
  await page.goto(url + '/#motion')
  await el('.pm-screen canvas').waitFor()
  await checkMotionPalette()
  const groups = el('.pm-options details.sv-fold')
  assert.ok(await groups.count() >= 3)
  assert.equal(await el('.pm-options details.sv-fold[open]').count(), 0)
  await openVideoGroups(page, 'Clip timing', 'Clip actions')
  await groups.first().locator('summary').tap()
  assert.ok(await label('Clip length').isHidden())
  assert.ok(await button('Move clip earlier').isVisible())
  await groups.last().locator('summary').tap()
  assert.ok(await button('Move clip earlier').isHidden())
  await tap('Duplicate clip')
  await tap('Search scenes')
  await el('.pm-bin input[type=search]').fill('no matching clip')
  await tap('No matches · Clear search')
  assert.equal(await el('.pm-assets button').count(), 2)
  assert.equal(await el('.pm-timeline .pm-title').count(), 0, 'No duplicate title row')
  assert.equal(await el('.pm-clip .pm-scene-title').count(), 2, 'One title on each scene card')
  await el('.pm-assets button').first().tap()
  await el('.pm-clip').last().tap()
  assert.equal(await el('.pm-clip').last().getAttribute('aria-pressed'), 'true')
  await tap('Text')
  await openVideoGroups(page, 'Text content')
  const before = await label('Scene text').inputValue()
  await label('Scene text').fill('Studio journal')
  assert.equal(await el('.pm-clip .pm-scene-title').last().textContent(), 'Studio journal')
  await tap('Undo')
  assert.equal(await label('Scene text').inputValue(), before)
  await tap('Redo')
  assert.equal(await label('Scene text').inputValue(), 'Studio journal')
  const count = await label('Text layer').locator('option').count()
  await tap('Add text layer')
  assert.equal(await label('Text layer').locator('option').count(), count + 1)
  await openVideoGroups(page, 'Typography')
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
    for (const selector of ['.pm-clip', '.pm-screen canvas']) {
      // A blank frame holds the new-scene shortcuts. Tap the space beside
      // them, which must behave like tapping the frame itself.
      const start=el('.pm-screen .pm-start-scene')
      if(selector==='.pm-screen canvas'&&await start.isVisible())await start.tap({position:{x:3,y:3}})
      else await el(selector).first().tap()
      assert.ok(await el('.pm-root').isVisible())
      assert.equal(await page.getByRole('dialog').count(), 0)
      assert.equal(await el('.pm-sheet-open').count(), 0)
      assert.equal(await el('.pm-text').count(), 0)
    }
    if (await button('Browse project media').isVisible()) {
      await tap('Browse project media')
      const firstScene=el('.pm-library-open .pm-assets button').first()
      await firstScene.waitFor()
      await settle()
      const row=await firstScene.boundingBox()
      const layers=await el('.pm-library-open .ss-layers-bar').boundingBox()
      assert.ok(row.y+row.height<=layers.y+1, 'Layers overlap the first scene at '+width+'px')
      await firstScene.tap()
      assert.equal(await el('.pm-library-open').count(), 0)
      assert.ok(await el('.pm-root').isVisible())
    }
    await checkMotionPalette()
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
    await openVideoGroups(page, 'Text content', 'Typography')
    await label('Scene text').fill('A field guide ' + width)
    await checkMotionPalette()
    await screenshot('text-' + width)
    await el('.pm-type-tools').scrollIntoViewIfNeeded()
    await check(['.pm-options', '.pm-type-tools', '.pm-screen canvas'])
    if (await el('.pm-options-close').isVisible()) await tap('Done')
    await tap('Video settings')
    if (await el('.pm-options-close').isVisible()) await tap('Done')
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await tap('Back to canvas')
  await el('.pe-board canvas').first().waitFor()
  await el('.pe-root:not(.pm-root)').waitFor()
  await page.emulateMedia({ colorScheme: 'light' })
  await page.waitForSelector('html[data-theme=light]')
  assert.equal(await el('.pe-root').evaluate((node) => getComputedStyle(node).backgroundColor), 'rgb(241, 242, 237)')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForSelector('html[data-theme=dark]')
  await tap('Video editor')
  await el('.pm-clip').first().waitFor()
  await checkMotionPalette()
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
