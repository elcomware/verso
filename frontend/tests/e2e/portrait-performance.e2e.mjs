// Warm local gallery. Measure the whole user-visible batch, including the
// browser paint opportunity after all four new preview bitmaps were blitted.
import assert from 'node:assert/strict'
import { measure, p95, rounded, url, write } from '../helpers/bench-profile.mjs'

await measure(async (page, browser) => {
  await page.goto(url + '/#posters')
  await page.getByRole('button', { name:'Design ideas', exact:true }).click()
  await page.getByRole('combobox', { name:'Artwork', exact:true }).selectOption('people')
  const ready = '.vi-options canvas[data-rendered]'
  await page.locator(ready).nth(3).waitFor()
  const next = page.getByRole('button', { name:'More ideas', exact:true })
  await next.waitFor()
  const cdp = await page.context().newCDPSession(page)
  async function snapshot() {
    await cdp.send('HeapProfiler.collectGarbage')
    const {usedSize} = await cdp.send('Runtime.getHeapUsage')
    return {heapBytes:usedSize, ...await cdp.send('Memory.getDOMCounters')}
  }
  const before = await snapshot()
  const batchesMs = []
  for (let pass = 0; pass < 20; pass++) {
    const elapsed = await next.evaluate(async (button, selector) => {
      const old = Array.from(document.querySelectorAll(selector))
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      const start = performance.now()
      button.click()
      while (old.some(c => c.isConnected) || document.querySelectorAll(selector).length !== 4) {
        if (performance.now() - start > 10000) throw Error('Incomplete portrait batch')
        await frame()
      }
      await frame()
      return performance.now() - start
    }, ready)
    batchesMs.push(rounded(elapsed))
    assert.equal(await page.evaluate(() => document.querySelectorAll('.vi-options canvas').length), 4)
  }
  const after = await snapshot()
  await cdp.detach()
  assert.deepEqual(await (await page.request.get(url + '/api/projects')).json(), [])
  await write('portraits', {browser:browser.version(), batchesMs, p95Ms:p95(batchesMs), before, after})
})
