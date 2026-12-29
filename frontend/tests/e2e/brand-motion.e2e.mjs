// EW-033. Synthetic marks only. The loopback fixture never requests private artwork.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { presets } from '../../src/features/animation/brandMotion.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/brand-motion'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
  acceptDownloads: true,
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7500)
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const tap = (name) => button(name).tap()
const settings = page.locator('.pm-brand')
try {
  await page.goto(url + '/#projects')
  const marks = await page.evaluate(() =>
    [512, 2000, 2000].map((w) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = 512
      const ctx = c.getContext('2d')
      ctx.fillRect(0, 0, w, 512)
      return c.toDataURL().split(',')[1]
    }),
  )
  await page.route('**/api/account/legacy-marks', (r) => r.fulfill({ json: marks }))
  const doc = createProject()
  doc.pages = presets.map((effect, i) => {
    const pg = blankPage()
    delete pg.brand
    pg.duration = 1
    pg.fill = '#ffffff'
    pg.logo = i % 2 ? 'full' : 'mark'
    pg.en.title = 'Next chapter\nNow open'
    pg.en.body = 'Read this line in place.'
    pg.fr.title = 'À découvrir'
    pg.fr.body = 'Texte fixe.'
    pg.layers = [
      { kind: 'brand', id: 'logo', x: 0.1, y: 0.06, w: 0.3 },
      {
        kind: 'text',
        field: 'title',
        id: 'headline',
        x: 0.1,
        y: 0.31,
        w: 0.8,
        size: 108,
        ink: '#101010',
      },
      { kind: 'text', field: 'body', id: 'copy', x: 0.1, y: 0.77, w: 0.8, size: 60, ink: '#101010' },
    ]
    pg.timing = {
      ...defaults,
      effect,
      fps: 24,
      seconds: 0.5,
      keys: [
        { time: 0, scale: 128 },
        { time: 0.5, scale: 100 },
      ],
    }
    return pg
  })
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name: 'sequence.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  })
  await tap('Video editor')
  await tap('Motion settings')
  await openVideoGroups(page, 'Brand motion')
  for (const effect of ['Fade', 'Line reveal', 'Slide', 'Focus shift', 'Still']) {
    await tap(effect)
    assert.equal(await button(effect).getAttribute('aria-pressed'), 'true')
    assert.equal(await button('Add keyframe').count(), 0)
    assert.equal(await button('Remove keyframe').count(), 0)
  }
  await page.getByLabel('Whole frame').selectOption('Zoom')
  await openVideoGroups(page, 'Keyframes')
  await button('Remove keyframe').waitFor()
  await tap('Still')
  await tap('Text settings')
  await openVideoGroups(page, 'Language & captions')
  await page.getByLabel('Video language').selectOption('fr')
  await tap('Motion settings')
  await openVideoGroups(page, 'Animation de marque')
  await tap('Mise au point')
  await tap('Fixe')
  for (const [width, height] of [
    [320, 640],
    [806, 360],
    [768, 1024],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    if (!(await settings.isVisible())) await tap('Motion settings')
    await openVideoGroups(page, 'Animation de marque')
    await settings.scrollIntoViewIfNeeded()
    const bounds = await settings.evaluate((el) =>
      [...el.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect()
        return [r.x, r.right, r.height, b.scrollWidth - b.clientWidth]
      }),
    )
    for (const [x, right, h, overflow] of bounds)
      assert.ok(
        x >= -1 && right <= width + 1 && h >= 43 && overflow <= 1,
        width + ' ' + JSON.stringify(bounds),
      )
    await page.screenshot({ path: out + '/motion-' + width + '.png' })
    if (await page.locator('.pm-options-close').isVisible()) await tap('Done')
  }
  await tap('Text settings')
  await openVideoGroups(page, 'Langue et sous-titres')
  await page.getByLabel('Video language').selectOption('en')
  await saveLocal(page, false)
  const [summary] = await (await page.request.get(url + '/api/projects')).json()
  const saved = await (await page.request.get(url + '/api/projects/' + summary.id)).json()
  assert.deepEqual(
    saved.pages.map((p) => p.timing.effect),
    presets,
  )
  assert.deepEqual(
    saved.pages.map((p) => p.timing.keys),
    doc.pages.map((p) => p.timing.keys),
  )
  await page.reload()
  await tap('Motion settings')
  await openVideoGroups(page, 'Brand motion')
  assert.equal(await button('Still').getAttribute('aria-pressed'), 'true')
  await tap('Export')
  await page.locator('.types').getByRole('button', { name: 'MP4 motion' }).click()
  const download = page.waitForEvent('download', { timeout: 120000 })
  await tap('Save MP4')
  const file = out + '/motion.mp4'
  await (await download).saveAs(file)
  const pixels = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-vf', 'scale=270:338', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'],
    { maxBuffer: 16 * 1024 * 1024 },
  )
  const size = 270 * 338
  assert.equal(pixels.length, size * 120)
  // Compare luminance against the settled frame from the same cut.
  const delta = (frame, ref, top, bottom) => {
    let total = 0
    for (let j = top * 270; j < bottom * 270; j++)
      total += Math.abs(pixels[frame * size + j] - pixels[ref * size + j])
    return total / ((bottom - top) * 270)
  }
  for (const [i, effect] of presets.entries()) {
    const first = i * 24
    let changes = 0
    for (let j = first; j < first + 24; j++) {
      const ink = []
      for (let y = 0; y < 85; y++)
        for (let x = 0; x < 270; x++) if (pixels[j * size + y * 270 + x] < 80) ink.push([x, y])
      assert.ok(ink.length > 650, effect + ' logo missing')
      const [left, top] = ink[0],
        [right, bottom] = ink.at(-1)
      assert.ok(
        Math.abs((right - left + 1) / (bottom - top + 1) - (i % 2 ? 1573 / 250 : 445 / 226)) < 0.45,
        effect + ' distorted mark',
      )
      assert.ok(delta(j, first + 23, 0, 85) < 1, effect + ' moved logo')
      assert.ok(delta(j, first + 23, 244, 324) < 1, effect + ' moved body')
      assert.ok(
        pixels.subarray(j * size + 244 * 270, j * size + 324 * 270).some((px) => px < 64),
        'body missing',
      )
      if (delta(j, first + 23, 94, 229) > 2) changes++
    }
    assert.ok(i ? changes >= 4 && changes <= 12 : changes === 0, effect + ' changed frames ' + changes)
  }
  assert.deepEqual(errors, [])
  console.log(
    'Five brand presets saved, reloaded and exported. Tested 120 MP4 frames for logo shape and position, body stability and headline motion. EN/FR and four viewport sizes passed.',
  )
} catch (error) {
  console.error((await page.locator('body').innerText()).slice(-850))
  await page.screenshot({ path: out + '/failure.png' })
  throw error
} finally {
  await browser.close()
}
