// Real bundled UI, Wails JS and isolated Go host. Simulate the Android
// WebView's asset interception and Java bridge. Hardware remains a separate check.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/android'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 360, height: 806 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
page.setDefaultTimeout(20000)
const errors = []
const chunks = []
const assets = new Set()
let size = 0,
  count = 0,
  finished = false
page.on('pageerror', (error) => errors.push(error.message))
// WailsJSBridge.invokeAsync returns through _wailsAndroidCallback. Keep
// @wailsio/runtime intact so a broken runtime import or dispatch fails this test.
await page.addInitScript(() => {
  window.wails = {
    invoke(message) {
      if (message === 'wails:runtime:ready') window.studioRuntimeReady = true
      return '{}'
    },
    async invokeAsync(id, payload) {
      try {
        const { object, method, args } = JSON.parse(payload)
        if (object !== 0 || method !== 0) throw Error('Unexpected Wails runtime call ' + payload)
        const result = await window.deviceCall(args.methodName, ...args.args)
        const reply = typeof result === 'string' ? { text: result } : { data: result ?? null }
        window._wailsAndroidCallback(id, JSON.stringify({ ok: true, ...reply }), null)
      } catch (error) {
        window._wailsAndroidCallback(id, null, error.message)
      }
    },
  }
})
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
  const { origin: webOrigin, pathname } = new URL(route.request().url())
  const method = route.request().method()
  if (
    webOrigin !== 'https://wails.localhost' ||
    !['GET', 'HEAD'].includes(method) ||
    pathname.startsWith('/api/')
  ) {
    errors.push('Unexpected web request ' + pathname)
    return route.abort()
  }
  // The runtime probes for an optional script supplied only by some hosts.
  if (method === 'HEAD' && pathname === '/wails/custom.js') return route.fulfill({ status: 404 })
  // Android resolves / to /index.html before calling Go. Wails only returns
  // bytes on 200, so following a redirect here would conceal a broken APK.
  const path = pathname === '/' ? '/index.html' : pathname
  try {
    const response = await fetch(origin + path, { redirect: 'manual' })
    assert.equal(response.status, 200, path + ' returned ' + response.status)
    const body = Buffer.from(await response.arrayBuffer())
    assert.ok(body.length > 0, path + ' returned no bytes')
    const contentType = response.headers.get('content-type') ?? ''
    if (path === '/index.html') assert.match(contentType, /^text\/html\b/)
    if (path.endsWith('.js')) assert.match(contentType, /^(text|application)\/javascript\b/)
    if (path.endsWith('.css')) assert.match(contentType, /^text\/css\b/)
    assets.add(path)
    return route.fulfill({ contentType, body })
  } catch (error) {
    errors.push(path + ': ' + error.message)
    return route.abort('connectionrefused')
  }
})
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
try {
  await page.goto('https://wails.localhost/')
  assert.ok(assets.has('/index.html'))
  assert.ok([...assets].some((path) => path.endsWith('.js')))
  assert.ok([...assets].some((path) => path.endsWith('.css')))
  await page.locator('.sh-home').waitFor()
  assert.equal(new URL(page.url()).hash, '#home')
  assert.equal(await page.locator('.launch, .win-controls').count(), 0)
  await page.evaluate(() => {
    location.hash = 'landing'
  })
  await page.waitForURL('**/#home')
  assert.equal(await page.locator('.launch').count(), 0)
  assert.equal(await page.evaluate(() => window.studioRuntimeReady), true)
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
  // Recreating the activity starts at the app root, with the saved work
  // still available directly from Home.
  await page.goto('about:blank')
  await page.goto('https://wails.localhost/')
  await page.locator('.sh-home').waitFor()
  await tap('Open design')
  await page.locator('.pe-title').getByText('Coastal Forms').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Android index, Wails JS, direct Home, phone touch, Go save/reload and simulated Android share passed.',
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
