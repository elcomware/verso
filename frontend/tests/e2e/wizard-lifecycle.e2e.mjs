// Run with packaging/checks/acceptance.sh wizard-lifecycle in Chromium on a fresh profile.
// Repeatedly mount a real review preview. Profile the closed state in a single
// document, before any reload can hide a leak by discarding the renderer.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 800 }, serviceWorkers: 'block' })
page.setDefaultTimeout(7000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)) })
await page.route('**/*', route => {
  const url = new URL(route.request().url())
  if (url.origin === base || ['blob:', 'data:'].includes(url.protocol)) return route.continue()
  errors.push('External request ' + url.origin)
  return route.abort()
})
const client = await page.context().newCDPSession(page)
const entry = page.locator('.cw-entry')
const wizard = page.locator('dialog.cw-shell')
const next = wizard.locator('.cw-bottom .cw-primary')
const caption = wizard.locator('#cw-caption')
const preview = wizard.locator('.cw-preview canvas[data-rendered]')
const open = () => entry.click()
const carried = 'Every family should know which documents the school has received.'

async function checkFocus(action) {
  const issue = await wizard.evaluate(el => el.contains(document.activeElement) ? '' : document.activeElement.tagName)
  if (issue) errors.push(action + ' moved focus outside the wizard to ' + issue)
}

async function expectPreview(text, action = 'Open saved review') {
  await preview.waitFor()
  assert.equal(await caption.inputValue(), text)
  assert.equal(await wizard.locator('.cw-strip [aria-pressed=true]').innerText(), 'Carousel')
  await checkFocus(action)
  await preview.evaluate(canvas => {
    if (!canvas.width || !canvas.height) throw Error('Empty preview')
    // Track actual objects without keeping the removed dialogs or buffers alive.
    window.removedPreviews ??= []
    window.removedPreviews.push([new WeakRef(canvas.closest('dialog')), new WeakRef(canvas)])
  })
}

async function close(escape) {
  if (escape) await page.keyboard.press('Escape')
  else await wizard.locator('.cw-top button').last().click()
  await wizard.waitFor({ state: 'detached' })
  assert.equal(await page.locator('.cw-preview canvas').count(), 0)
  assert.ok(await entry.evaluate(el => el === document.activeElement), 'Closing must return focus to the opener')
}

async function measure(rounds) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  await client.send('HeapProfiler.collectGarbage')
  const { metrics } = await client.send('Performance.getMetrics')
  const values = Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
  const { documents, nodes, jsEventListeners } = await client.send('Memory.getDOMCounters')
  const detached = await page.evaluate(() => {
    const tracked = window.removedPreviews
    const retained = i => tracked.filter(pair => pair[i].deref()).length
    return { tracked: tracked.length, dialogs: retained(0), canvases: retained(1) }
  })
  return { rounds, documents, nodes, listeners: jsEventListeners, heapBytes: values.JSHeapUsedSize, ...detached }
}

try {
  await client.send('Performance.enable')
  await client.send('HeapProfiler.enable')
  await page.goto(base + '/#create')
  await open()
  await wizard.locator('.cw-examples button').first().click()
  await next.click()
  for(const box of await wizard.locator('.cw-formats input').all())await box.uncheck()
  await wizard.getByLabel('Carousel', { exact: true }).check()
  await next.click()
  await wizard.locator('.cw-options button').first().click()
  await next.click()
  await wizard.locator('.cw-strip').getByRole('button', { name: 'Carousel', exact: true }).click()
  await next.click()
  await preview.waitFor()
  await caption.fill(carried)
  // Observe a real debounced save while still open. Closing also forces a save.
  await page.waitForFunction(text => {
    const key = Object.keys(localStorage).find(k => k.endsWith('.verso.content.v1'))
    return key && JSON.parse(localStorage.getItem(key)).variants?.carousel?.copy?.caption === text
  }, carried)
  await wizard.locator('.cw-start').click()
  await wizard.locator('.cw-confirm button').first().click()
  await expectPreview(carried, 'Cancel new brief by button')
  await close(false)

  const samples = []
  let text = carried
  // Warm caches and event delegation before comparing equal batches.
  for (let round = -2; round <= 18; round++) {
    await open()
    await expectPreview(text)
    if (round % 6 === 0) {
      await wizard.locator('.cw-start').click()
      await wizard.locator('.cw-confirm').waitFor()
      await page.keyboard.press('Escape')
      await wizard.locator('.cw-confirm').waitFor({ state: 'detached' })
      await checkFocus('Dismiss reset with Escape')
      assert.equal(await caption.inputValue(), text)
      text = carried + ' Revision ' + round
      await caption.fill(text)
    }
    await close(round % 2 === 0)
    if (round % 6 === 0) samples.push(await measure(round))
  }
  console.table(samples)
  // Raw heap and listener totals include browser and Playwright activity. Avoid
  // brittle exact thresholds. A portal may retain its most recent React tree,
  // but a sequence of removed canvases or dialogs must not remain reachable.
  const first = samples[0], last = samples.at(-1)
  assert.equal(last.documents, first.documents, 'Document count rose without navigation')
  assert.ok(last.dialogs <= 1 && last.canvases <= 1, 'Removed wizard instances accumulated')
  assert.ok(last.listeners <= first.listeners + 10, 'Persistent listener growth')
  assert.ok(Number.isFinite(last.heapBytes) && last.heapBytes > 0, 'Missing JSHeapUsedSize')

  await page.reload()
  await open()
  await expectPreview(text)
  await wizard.locator('.cw-start').click()
  await wizard.locator('.cw-confirm .cw-primary').click()
  const topic = wizard.locator('.cw-content textarea').first()
  await topic.waitFor()
  assert.equal(await topic.inputValue(), '')
  await close(false)
  await open()
  await topic.waitFor()
  assert.equal(await topic.inputValue(), '')
  assert.equal(await caption.count(), 0)
  await close(true)
  assert.deepEqual(errors, [])
  console.log('Repeated review, cancellation, keyboard and pointer close, focus return, autosave, reload and reset passed.')
} finally {
  await browser.close()
}
