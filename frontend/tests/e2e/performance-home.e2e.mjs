// Browser launch is outside the interval. Use a fresh process and profile for each navigation.
import { setTimeout as sleep } from 'node:timers/promises'
import { measure, p95, rounded, rss, url, waitFrames, write } from '../helpers/bench-profile.mjs'

const starts = []
let browserVersion, idle
for (let i = 0; i < 20; i++) {
  await measure(async (page, browser) => {
    browserVersion = browser.version()
    const start = performance.now()
    await page.goto(url + '/#home')
    const create = page.getByRole('button', { name: 'New content', exact:true }).first()
    await create.click({ trial: true })
    await page.evaluate(() => document.fonts.ready)
    await waitFrames(page)
    starts.push(rounded(performance.now() - start))
    console.log('Home', i + 1, starts.at(-1))
    if (i === 19) {
      await sleep(60000)
      idle = await rss(browser)
    }
  })
}
// Separate same-origin control, using the same viewport, browser and idle
// period. Report raw values alongside Home. Do not subtract from its budget.
const blank = await measure(async (page, browser) => {
  const control = url + '/empty-baseline'
  await page.route(control, (r) => r.fulfill({
    contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Empty</title>',
  }))
  await page.goto(control)
  await waitFrames(page)
  await sleep(60000)
  return rss(browser)
})
await write('home', { browser: browserVersion, starts, p95Ms: p95(starts), idle, blank })
