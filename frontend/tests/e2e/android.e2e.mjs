// Real bundled UI, Wails JS and isolated Go host. Simulate the Android
// WebView's asset interception and Java bridge. Hardware remains a separate check.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { createProject, makePage } from '../../src/features/projects/model.ts'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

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
const assets = new Set()
const transfers = []
const confirmations = []
const videoWrites = []
let active
let outcome = 'decline'
let videoFixture = false
let inboxProbes = 0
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
    case 'github.com/elcomware/verso/internal/adapters/host.Bridge.IncomingFile':
      // An ordinary launch probes the Android inbox without opening a picker.
      assert.deepEqual(args, [false])
      inboxProbes++
      return ''
    case 'github.com/elcomware/verso/internal/adapters/host.Bridge.Request': {
      const [method, path, body, headers] = args
      assert.ok(path.startsWith('/api/'))
      // Test-only Max entitlement on the second launch. All projects and
      // manual queue actions continue to use the real local Go host.
      if (videoFixture && method === 'GET' && path === '/api/billing') {
        return {
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ tier: 'max', configured: true, activated: true, sandbox: true }),
        }
      }
      if (videoFixture && method !== 'GET') videoWrites.push(path)
      if (method === 'POST' && path === '/api/deliveries') assert.equal(JSON.parse(body).auto, false)
      if (method === 'POST' && path.endsWith('/confirm')) confirmations.push({ path, body: JSON.parse(body) })
      const response = await fetch(origin + path, { method, headers, body: body || undefined })
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      }
    }
    case 'github.com/elcomware/verso/internal/adapters/host.Bridge.Begin': {
      assert.equal(active, undefined)
      const [filename, size] = args
      assert.ok(size > 0)
      const job = { filename, size, count: 0, chunks: [], result: 'cancelled' }
      transfers.push(job)
      if (outcome === 'decline') return false
      active = job
      return true
    }
    case 'github.com/elcomware/verso/internal/adapters/host.Bridge.Append': {
      assert.equal(args[0], active.count)
      assert.ok(args[1].length <= 512 * 1024)
      const chunk = Buffer.from(args[1], 'base64')
      active.chunks.push(chunk)
      active.count += chunk.length
      return
    }
    case 'github.com/elcomware/verso/internal/adapters/host.Bridge.Finish':
      assert.equal(active.count, active.size)
      active.result = outcome
      if (outcome === 'denied') throw Error('Sharing is unavailable')
      active = undefined
      return outcome
    case 'github.com/elcomware/verso/internal/adapters/host.Bridge.Abort':
      active = undefined
      return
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
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const tap = (name, root) => button(name, root).first().tap()
const api = async (path) => {
  const result = await fetch(origin + '/api/' + path)
  assert.equal(result.status, 200, path)
  return result.json()
}
const planner = page.getByRole('dialog', { name: 'Post planner' })
const delivery = planner.getByRole('article', { name: /Facebook/ })
async function schedule() {
  await tap('Project options')
  await tap('Schedule post')
  await planner.waitFor()
}
const panel = page.getByRole('dialog', { name: 'Export design' })
async function cancelled(save) {
  await tap(save, panel)
  await panel.getByRole('alert').filter({ hasText: 'Export cancelled. Your design is still here.' }).waitFor()
  assert.ok(await button(save, panel).isEnabled())
  assert.equal(await page.getByText('Share requested', { exact: true }).count(), 0)
  assert.equal(active, undefined)
}
try {
  // New installations have no sample projects. Seed a private five-page
  // fixture with a photo large enough to exercise multiple bridge chunks.
  const fixture = { ...createProject(), name: 'Phone transfer', pages: Array.from({length: 5}, (_, i) => makePage(i)) }
  const photo = await readFile(new URL('../../../assets/builtin/images/studio/hero.jpg', import.meta.url))
  fixture.pages[0].picture = 'data:image/jpeg;base64,' + photo.toString('base64')
  const seeded = await fetch(origin + '/api/projects/' + fixture.id, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fixture),
  })
  assert.ok(seeded.ok, await seeded.text())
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
  await page.getByRole('button',{name:'My projects',exact:true}).first().click()
  await page.locator('.ws-project .ws-open').first().click()
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  assert.equal(await page.locator('.win-controls').count(), 0)
  await tap('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  await page.reload()
  await page.locator('.pe-title').getByText(fixture.name).waitFor()

  // EW-084. A local reminder, the OS handoff and a publication receipt
  // are independent. No account is connected to any social provider.
  assert.ok((await api('channels')).every((c) => !c.connected))
  assert.deepEqual(await api('deliveries'), [])
  await schedule()
  await tap('Facebook', planner)
  await tap('Add to queue', planner)
  await planner.getByText('One manual post is due').waitFor()
  const [pending] = await api('deliveries')
  assert.equal(pending.status, 'manual')
  assert.ok(!pending.auto && !pending.confirmedAt && !pending.verifiedAt && !pending.receipt)
  const unchanged = async () => {
    assert.deepEqual(await api('deliveries'), [pending])
    assert.equal((await api('deliveries/due')).due, 1)
    assert.deepEqual(confirmations, [])
  }
  await tap('Close planner', planner)
  await tap('Export')
  await tap('JPEG Current page', panel)
  await cancelled('Save JPG')
  assert.equal(transfers.length, 1)
  assert.match(transfers[0].filename, /\.jpg$/i)
  assert.equal(transfers[0].chunks.length, 0)
  await unchanged()
  outcome = 'cancelled'
  await tap('PNG Current page', panel)
  await panel.getByRole('alert').waitFor({ state: 'hidden' })
  await cancelled('Save PNG')
  assert.equal(transfers.length, 2)
  assert.equal(transfers[1].count, transfers[1].size)
  await unchanged()
  outcome = 'shared'
  await tap('Save PNG', panel)
  await page.getByText('Share requested', { exact: true }).waitFor()
  await panel.waitFor({ state: 'hidden' })
  assert.equal(transfers.length, 3)
  const { chunks, count, filename, result } = transfers[2]
  assert.match(filename, /\.png$/i)
  assert.equal(result, 'shared')
  assert.ok(chunks.length > 1)
  const png = Buffer.concat(chunks)
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  assert.equal(png.readUInt32BE(16), 1080)
  assert.equal(png.readUInt32BE(20), 1350)
  assert.ok(png.equals(Buffer.concat(transfers[1].chunks)), 'Retry changed the rendered PNG')
  await unchanged()
  await schedule()
  await tap('View queue', planner)
  outcome = 'cancelled'
  await tap('Image', delivery)
  await planner.getByText('Export cancelled.').waitFor()
  await unchanged()
  outcome = 'shared'
  await tap('Image', delivery)
  await planner.getByText('Share requested. Confirm after posting.').waitFor()
  const { image } = await api('deliveries/' + pending.id + '/media')
  assert.match(transfers.at(-1).filename, /\.jpg$/i)
  assert.ok(Buffer.concat(transfers.at(-1).chunks).equals(Buffer.from(image.split(',')[1], 'base64')))
  await unchanged()
  await tap('Close planner', planner)

  // Recreating the activity starts at the app root, with the saved work
  // still available directly from Home.
  videoFixture = true
  await page.goto('about:blank')
  await page.goto('https://wails.localhost/')
  await page.locator('.sh-home').waitFor()
  await page.getByRole('button',{name:'My projects',exact:true}).first().click()
  await page.locator('.ws-project .ws-open').first().click()
  await page.locator('.pe-title').getByText(fixture.name).waitFor()
  // EW-086. Use the actual local export as the saved-video fixture on
  // WebCodecs-capable browsers, then disable the encoder for the offline path.
  // Create a short derivative via the local Go API. This leaves the five
  // saved pages and their queue entry unchanged during the encoder test.
  const row = (await api('projects')).find(item => item.name === fixture.name)
  const original = await api('projects/' + row.id)
  const clip = {
    ...original, name: 'Phone clip', id: crypto.randomUUID(), revision: 0,
    pages: [{ ...original.pages[0], duration: 1 }],
  }
  const created = await fetch(origin + '/api/projects/' + clip.id, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clip),
  })
  assert.ok(created.ok, await created.text())
  await page.reload()
  await page.locator('.pe-title').getByText(clip.name).waitFor()
  const file = out + '/saved.mp4'
  const supportsEncoder = await page.evaluate(async () =>
    typeof VideoEncoder !== 'undefined' &&
    (await VideoEncoder.isConfigSupported({
      codec: 'avc1.42002a', width: 1080, height: 1350, bitrate: 5_000_000, framerate: 30,
    })).supported)
  if (supportsEncoder) {
    const priorTransfers = transfers.length
    await tap('Export')
    await panel.getByRole('button', { name: /^MP4/ }).tap()
    await tap('Save MP4', panel)
    // The settings sheet closes when rendering starts. Wait for the native
    // share acknowledgement before inspecting the new bridge transfer.
    await page.getByText('Share requested', { exact: true }).waitFor({ timeout: 90000 })
    await panel.waitFor({ state: 'hidden' })
    assert.equal(transfers.length, priorTransfers + 1)
    const rendered = transfers.at(-1)
    assert.match(rendered.filename, /\.mp4$/i)
    assert.equal(rendered.result, 'shared')
    await writeFile(file, Buffer.concat(rendered.chunks))
  } else {
    // Test the handoff on a decoder-only browser too.
    execFileSync('ffmpeg', [
      '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=navy:size=320x180:rate=24:duration=1',
      '-an', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file,
    ])
  }
  const bytes = await readFile(file)
  assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
  const before = transfers.length
  await page.evaluate(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined }))
  await page.context().setOffline(true)
  assert.ok(await page.evaluate(() => !navigator.onLine && typeof VideoEncoder === 'undefined'))
  await tap('Export')
  await panel.getByRole('button', { name: /^MP4/ }).tap()
  await panel
    .getByRole('alert')
    .filter({ hasText: /This device cannot encode this video\..*H\.264/ })
    .waitFor()
  assert.ok(await button('Save MP4', panel).isDisabled())
  await panel.getByText('Share a saved MP4', { exact: true }).tap()
  const picker = panel.getByLabel('Saved MP4', { exact: true })
  const consent = panel.getByRole('checkbox', { name: 'I have permission to share this file' })
  const share = button('Share this video', panel)
  await picker.setInputFiles({ name: 'bad.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a movie') })
  await panel.getByText('Choose a playable MP4 file.').waitFor()
  assert.equal(await share.count(), 0)
  await picker.setInputFiles(file)
  assert.equal(await consent.isChecked(), false)
  assert.equal(await share.isDisabled(), true)
  assert.equal(transfers.length, before)
  assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
  await page.screenshot({ path: out + '/saved-phone.png' })
  await consent.tap()
  // Consent must be obtained again when changing the selected file.
  await picker.setInputFiles({ name: 'replacement.mp4', mimeType: 'video/mp4', buffer: bytes })
  await page.waitForFunction(() => document.querySelector('.saved-video input[type=checkbox]')?.checked === false)
  assert.equal(await share.isDisabled(), true)
  await page.setViewportSize({width: 806, height: 360})
  await consent.tap()
  outcome = 'cancelled'
  await share.scrollIntoViewIfNeeded()
  await page.screenshot({ path: out + '/saved-landscape.png' })
  assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1))
  await share.tap()
  await panel.getByText('Sharing cancelled.').waitFor()
  assert.equal(await share.isDisabled(), true)
  assert.equal(active, undefined)
  await unchanged()
  await page.setViewportSize({width: 360, height: 806})
  outcome = 'denied'
  await consent.tap()
  await share.tap()
  await panel.getByText(/Could not share this file/).waitFor()
  assert.equal(active, undefined)
  await unchanged()
  outcome = 'shared'
  await consent.tap()
  await share.tap()
  // A prior export may still have a visible toast. Wait for this handoff to finish.
  await panel.waitFor({ state: 'hidden' })
  await page.getByText('Share requested', { exact: true }).waitFor()
  assert.equal(transfers.length, before + 3)
  assert.match(transfers.at(-1).filename, /\.mp4$/i)
  assert.equal(transfers.at(-1).result, 'shared')
  assert.ok(Buffer.concat(transfers.at(-1).chunks).equals(bytes), 'The saved MP4 changed during handoff')
  assert.deepEqual(videoWrites, [], 'Offline sharing should not submit a render or change the project')
  await unchanged()
  assert.deepEqual(await api('projects/' + row.id), original)
  await page.context().setOffline(false)
  if (await panel.isVisible()) await panel.getByTitle('Close export').tap()

  // Only the operator's explicit action may change this local status.
  await schedule()
  await tap('View queue', planner)
  await tap('I posted this', delivery)
  await delivery.getByText('Posted manually').waitFor()
  const [recorded] = await api('deliveries')
  assert.deepEqual(confirmations, [
    { path: '/api/deliveries/' + pending.id + '/confirm', body: { posted: true } },
  ])
  assert.equal(recorded.id, pending.id)
  assert.equal(recorded.status, 'confirmed')
  assert.ok(recorded.confirmedAt && !recorded.verifiedAt && !recorded.receipt)
  assert.equal((await api('deliveries/due')).due, 0)

  // The Android picker may resume the webview before delivering its change
  // event. An empty inbox probe must not cancel the deliberate file selection.
  videoFixture = false
  await page.goto('https://wails.localhost/?picker#home')
  await page.locator('.sh-home').waitFor()
  const prior = await api('projects')
  const selectFile = async (action, file) => {
    const pending = page.waitForEvent('filechooser')
    await tap(action, page.getByRole('dialog'))
    const chooser = await pending
    const probes = inboxProbes
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await chooser.setFiles(file)
    return probes
  }
  // A real navigation must still invalidate an outstanding selection, even
  // when the user returns to the same route before the OS delivers it.
  await tap('Open file')
  const waiting = page.waitForEvent('filechooser')
  await tap('Choose file', page.getByRole('dialog'))
  const stale = await waiting
  await page.evaluate(() => { location.hash = 'projects' })
  await page.locator('.ws-project').waitFor()
  await page.evaluate(() => { location.hash = 'home' })
  await page.locator('.sh-home').waitFor()
  assert.ok(await stale.element().evaluate(n => n.isConnected))
  await stale.setFiles({ name: 'stale.jpg', mimeType: 'image/jpeg', buffer: photo })
  assert.deepEqual(await api('projects'), prior)
  await tap('Open file')
  const malformed = await selectFile('Choose file', {
    name: 'damaged.verso', mimeType: 'application/vnd.verso.project+zip', buffer: Buffer.from('bad data'),
  })
  await page.getByRole('dialog').getByText(/Invalid or damaged Verso file/).waitFor()
  assert.ok(inboxProbes > malformed)
  assert.deepEqual(await api('projects'), prior)
  const valid = await selectFile('Choose another file', {
    name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo,
  })
  await page.locator('.pe-board canvas').first().waitFor()
  assert.ok(inboxProbes > valid)
  await tap('Save project')
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const imported = (await api('projects')).filter(row => !prior.some(old => old.id === row.id))
  assert.equal(imported.length, 1)
  const design = await api('projects/' + imported[0].id)
  assert.match(design.pages[0].layers.find(layer => layer.kind === 'image').photo, /^data:image\/jpeg/)
  assert.deepEqual(await api('projects/' + row.id), original)
  console.log('Phone resume ignored a stale selection, retained damaged-file feedback and saved a new JPEG project.')
  assert.deepEqual(errors, [])
  console.log(
    'Wails JS phone simulation, Go save/reload, cancellation, PNG/JPEG handoff, offline saved MP4 and manual confirmation passed.',
    count,
    'bytes in',
    chunks.length,
    'chunks. Local WebCodecs encoding:', supportsEncoder,
  )
} catch (error) {
  console.error(errors, (await page.locator('body').innerText()).slice(-330))
  await page.screenshot({ path: out + '/phone-failure.png' })
  throw error
} finally {
  await browser.close()
}
