// An isolated browser profile with real WebCodecs, local audio and project API fixtures.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const temp = await mkdtemp(join(tmpdir(), 'verso-mp4-'))
const server = await createServer({ cacheDir: join(temp, 'vite'), server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined, args: ['--disable-gpu'] })
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const origin = server.resolvedUrls.local[0]
  let project
  await page.route('**/fixture.html', route => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }))
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    const json = path === '/api/billing' ? { tier: 'ultimate', sandbox: true, activated: true, configured: true }
      : path === '/api/kits' ? { brand: null, packs: [] }
      : path === '/api/projects' ? [{ id: project.id }]
      : path === '/api/projects/' + project.id ? project : []
    return route.fulfill({ json })
  })
  await page.goto(origin + 'fixture.html')
  project = await page.evaluate(async () => {
    const { studioFetch } = await import('/src/adapters/platform.ts')
    await studioFetch('/api/billing')
    const { blankPage, createProject } = await import('/src/features/projects/model.ts')
    const { defaults } = await import('/src/features/animation/timing.ts')
    const { importTrack, shoreline, saveMix } = await import('/src/features/video/motionAudio.ts')
    const scene = { ...blankPage(), duration: 5, timing: { ...defaults, fps: 60 }, layers: [{
      id: 'square', name: 'Badge', kind: 'box', x: 0.1, y: 0.1, w: 0.5, h: 0.5, ink: '#006688',
      motion: { interactionType: 'draw_trace', startTime: 4700, drawDuration: 1000 },
    }] }
    const p = { ...createProject(), videoProject: true, revision: 1, pages: [scene], format: 'custom-3840x2160' }
    await importTrack(p.id, shoreline(), 'voice')
    await saveMix(p.id, { gain: 0.8, muted: false, trimEnd: 26 }, 'voice')
    await importTrack(p.id, new File([shoreline()], 'Muted soundtrack.wav'), 'soundtrack')
    await saveMix(p.id, { gain: 1, muted: true }, 'soundtrack')
    return p
  })
  await page.goto(origin + '#motion')
  await page.locator('.pm-root').waitFor()
  await page.waitForFunction(() => document.body.innerText.includes('Muted soundtrack.wav'))
  const panel = page.locator('dialog.export-design')
  const open = () => page.getByTitle('Export', { exact: true }).first().click()
  const save = panel.getByRole('button', { name: 'Save MP4', exact: true })
  const keep = panel.getByLabel('Keep this cut')
  const back = panel.getByRole('button', { name: 'Return to editing' })
  const inspect = async name => {
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    if (process.env.STUDIO_RESULTS) await page.screenshot({ path: join(process.env.STUDIO_RESULTS, name + '.png') })
  }
  await open()
  await keep.waitFor()
  assert.equal(await panel.getByRole('button', { name: /^MP4/ }).getAttribute('aria-pressed'), 'true')
  const summary = await panel.innerText()
  assert.match(summary, /3840 × 2160 px · 1 scene · 0:05/)
  assert.match(summary, /H\.264 · 60 fps · (Opus|AAC)/)
  assert.match(summary, /Voiceover · Shoreline/i)
  assert.match(summary, /5 s \/ 6 s · 1 s cut/)
  assert.match(summary, /Muted soundtrack\.wav/)
  assert.match(summary, /Scene 1 · Badge · Animation cut short/)
  assert.equal(await save.isDisabled(), true)
  await inspect('mp4-warning')
  await keep.check()
  assert.equal(await save.isEnabled(), true)
  const format = panel.getByRole('button', { name: /^MP4/ })
  await format.click()
  await page.keyboard.press('Escape')
  assert.equal(await format.getAttribute('aria-expanded'), 'false')
  await format.click()
  await panel.getByRole('button', { name: /^WebP/ }).click()
  await panel.getByRole('button', { name: /^MP4/ }).click()
  await keep.waitFor()
  assert.equal(await save.isDisabled(), true)
  await keep.check()
  await back.click()
  await panel.waitFor({ state: 'hidden' })
  await open()
  await keep.waitFor()
  assert.equal(await save.isDisabled(), true)
  await page.evaluate(() => document.documentElement.dataset.theme = 'dark')
  await page.setViewportSize({ width: 360, height: 800 })
  await inspect('mp4-mobile')
  const colours = await panel.locator('.types .chosen').evaluate(node => {
    const style = getComputedStyle(node)
    return [style.backgroundColor, style.color]
  })
  const luminance = rgb => rgb.match(/\d+/g).slice(0, 3).reduce((sum, c, i) => {
    const srgb = Number(c) / 255
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
    return sum + [0.2126, 0.7152, 0.0722][i] * linear
  }, 0)
  const [light, dark] = colours.map(luminance).sort((a, b) => b - a)
  assert.ok((light + 0.05) / (dark + 0.05) >= 4.5, 'Dark theme needs a legible selected format')
  await page.setViewportSize({ width: 800, height: 360 })
  await keep.check()
  await save.scrollIntoViewIfNeeded()
  await inspect('mp4-landscape')
  await back.click()
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.evaluate(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined }))
  await open()
  await panel.getByRole('alert').filter({ hasText: /H\.264/ }).waitFor()
  assert.equal(await save.isDisabled(), true)
  await inspect('mp4-failure')
  assert.deepEqual(errors, [])
  console.log('MP4 default, timing warnings, opt-in reset, return to editing, compact layouts and unsupported encoder passed.')
} finally {
  await browser?.close()
  await server.close()
  await rm(temp, { recursive: true, force: true })
}
