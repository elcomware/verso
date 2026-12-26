// Phone-sized production UI with a simulated Wails transport. The project API
// is the real isolated Go test host. Native installation is a separate check.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/android'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 360, height: 800 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
page.setDefaultTimeout(20000)
const errors = []
const chunks = []
let size = 0,
  count = 0,
  finished = false
page.on('pageerror', (error) => errors.push(error.message))
await page.exposeFunction('deviceCall', async (name, ...args) => {
  switch (name) {
    case 'main.Bridge.Request': {
      const [method, path, body, headers] = args
      assert.ok(path.startsWith('/api/'))
      const response = await fetch(origin + path, { method, headers, body: body || undefined })
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      }
    }
    case 'main.Bridge.Begin':
      assert.match(args[0], /\.png$/i)
      size = args[1]
      return true
    case 'main.Bridge.Append': {
      assert.equal(args[0], count)
      assert.ok(args[1].length <= 512 * 1024)
      const chunk = Buffer.from(args[1], 'base64')
      chunks.push(chunk)
      count += chunk.length
      return
    }
    case 'main.Bridge.Finish':
      assert.equal(count, size)
      finished = true
      return 'shared'
    default:
      errors.push('Unexpected native call ' + name)
      throw Error(name)
  }
})
await page.route('**/*', async (route) => {
  const { hostname, pathname } = new URL(route.request().url())
  if (
    hostname !== 'wails.localhost' ||
    !['GET', 'HEAD'].includes(route.request().method()) ||
    pathname.startsWith('/api/')
  ) {
    errors.push('Unexpected web request ' + pathname)
    return route.abort()
  }
  if (/^\/assets\/dist-[\w-]+\.js$/.test(pathname))
    return route.fulfill({
      contentType: 'text/javascript',
      body: 'export const Call={ByName:(...a)=>window.deviceCall(...a)}',
    })
  return route.fulfill({ path: 'dist' + (pathname === '/' ? '/index.html' : pathname) })
})
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
try {
  await page.goto('https://wails.localhost/')
  await tap('Start designing')
  await page.locator('.sh-home').waitFor()
  await tap('Use template')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  assert.equal(await page.locator('.win-controls').count(), 0)
  await tap('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  await page.reload()
  await page.locator('.pe-title').getByText('Coastal Forms').waitFor()
  await tap('Export')
  await tap('Save PNG')
  await page.getByText('Share sheet opened', { exact: true }).waitFor()
  assert.equal(finished, true)
  assert.ok(chunks.length > 1)
  const png = Buffer.concat(chunks)
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  assert.equal(png.readUInt32BE(16), 1080)
  assert.equal(png.readUInt32BE(20), 1350)
  assert.deepEqual(errors, [])
  console.log(
    'Phone touch, Go save/reload and simulated Android share passed.',
    count,
    'bytes in',
    chunks.length,
    'chunks.',
  )
} catch (error) {
  console.error(errors, (await page.locator('body').innerText()).slice(-330))
  await page.screenshot({ path: out + '/phone-failure.png' })
  throw error
} finally {
  await browser.close()
}
