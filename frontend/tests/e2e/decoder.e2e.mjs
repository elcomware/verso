// Small offline AVC fixture. Nontrivial presentation order, multiple sync
// samples and an audio stream exercise the same file layout as real footage.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { startFilmGallery } from '../helpers/film-gallery.mjs'

const dir = await mkdtemp(join(tmpdir(), 'verso-decoder-'))
const video = join(dir, 'fixture.mp4')
let vite, browser
try {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=256x144:rate=24:duration=2',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=2', '-c:a', 'aac', '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p', '-threads', '1', '-g', '12', '-bf', '3', '-movflags', 'faststart', video])
  const bytes = await readFile(video)
  assert.ok(bytes.includes('ctts'), 'fixture must contain reordered pictures')
  vite = await startFilmGallery()
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const page = await browser.newPage()
  await page.route('**/test-decoder.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto(vite.resolvedUrls.local[0] + 'test-decoder.html')
  const result = await page.evaluate(async base64 => {
    const { renderer, saveClip, clipKey, defaults } = await import('/src/features/video/motion.ts')
    const { createProject, blankPage } = await import('/src/features/projects/model.ts')
    const source = new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], 'test.mp4', { type: 'video/mp4' })
    const project = createProject()
    const scene = blankPage()
    scene.duration = 2
    project.format = 'custom-256x144'
    project.pages = [scene]
    scene.layers = []
    const motion = { ...defaults, fps: 24, source: { asset: 'test', seconds: 2 } }
    await saveClip(clipKey(project.id, 'test'), source)
    const samples = []
    const drawImage = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function(src, ...rest) {
      if (src instanceof VideoFrame) samples.push(src.timestamp)
      return drawImage.call(this, src, ...rest)
    }
    const canvas = document.createElement('canvas')
    const draw = async (engine, index, settings = motion, page = scene) => {
      await engine.draw(canvas, project, page, index / 24, settings)
      return canvas.toDataURL()
    }
    const normal = renderer(), fast = renderer(true)
    const trimmed = renderer(true)
    try {
      const differences = []
      const checks = [0, 1, 3, 6, 10, 11, 12, 19, 25, 30, 37, 45, 46, 47]
      for (let i = 0; i < 48; i++) {
        const actual = await draw(fast, i)
        if (checks.includes(i) && actual !== await draw(normal, i)) differences.push(i)
      }
      // A backwards discontinuity must fall back to the original decoder.
      const rewind = await draw(fast, 9) === await draw(normal, 9)
      const cut = { ...motion, start: 15 / 24, speed: .5, crop: { zoom: 1.2, x: .65, y: .22 } }
      const shortened = { ...scene, duration: 1 }
      for (const i of [0, 1, 2, 3, 6, 16, 23]) {
        if (await draw(trimmed, i, cut, shortened) !== await draw(normal, i, cut, shortened))
          differences.push('cut-' + i)
      }
      return { samples, rewind, differences }
    } finally {
      normal.dispose()
      fast.dispose()
      trimmed.dispose()
      CanvasRenderingContext2D.prototype.drawImage = drawImage
    }
  }, bytes.toString('base64'))
  assert.deepEqual(result.differences, [])
  assert.equal(result.rewind, true)
  assert.deepEqual(result.samples, [...Array.from({ length: 48 }, (_, i) => i), 15, 15, 16, 16, 18, 23, 26]
    .map(i => Math.round(i * 1e6 / 24)))
  console.log('Sequential AVC export, seek fallback, crop, trim and half speed agree')
} finally {
  await browser?.close()
  await vite?.close()
  await rm(dir, { recursive: true, force: true })
}
