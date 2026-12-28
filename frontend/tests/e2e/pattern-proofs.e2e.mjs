// Inspect the pixels and type from exported bilingual pattern designs at full size.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/pattern-proofs'
await mkdir(out, { recursive: true })
const bundle = await build({
  stdin: {
    contents: ['features/projects/model', 'features/rendering/render', 'features/rendering/scene', 'features/rendering/artGuard', 'features/typography/glyphs', 'features/backgrounds/PatternDesigns', 'features/export/export']
      .map(s => "export * from './src/" + s + "'").join(';'),
    resolveDir: process.cwd(),
  },
  define: { 'import.meta': '{}' },
  bundle: true, format: 'iife', globalName: 'proofs', write: false,
  loader: { '.jpg': 'dataurl' },
})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route(url + '/proofs.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text }))
  await page.goto(url + '/#canvas')
  await page.locator('.pe-board canvas[width="1080"]').waitFor()
  await page.addScriptTag({ url: '/proofs.js' })
  const report = await page.evaluate(async () => {
    const { formats, patterns, patternDesign, compose, glyphWarning, paint, imageFile, measureCopy, fonts, importProject } = proofs
    await fonts
    const issues = [], sheets = {}
    const bg = document.createElement('canvas')
    const sheet = document.createElement('canvas')
    const ctx = sheet.getContext('2d')
    let total = 0, minimum = 21
    for (const [format, [width, height]] of Object.entries(formats)) {
      const tw = 260, th = Math.round(height * tw / width)
      sheet.width = 4 * (tw + 6)
      sheet.height = 4 * (th + 6)
      ctx.fillStyle = '#dfdfdf'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      for (const [column, locale] of ['en', 'fr'].entries()) {
        for (const [i, brief] of patterns.entries()) {
          const id = [brief.id, format, locale].join('/')
          const doc = importProject(JSON.stringify(patternDesign(brief, format, locale)))
          const p = doc.pages[0]
          const scene = compose(p, format, locale)
          const copy = scene.items.filter(it => it.l.kind === 'text' && !it.l.hidden && it.raw)
          if (p.background || p.picture || p.layers.some(l => l.photo || l.locked) ||
            !p.layers.some(l => l.kind === 'box') || p.style === 12 || copy.length !== 4 ||
            !p[locale].caption || !p[locale].alt || scene.overflow) issues.push(id + ' content or overset')
          for (const [k, a] of copy.entries()) {
            const warning = glyphWarning(a)
            if (warning) issues.push(id + ' ' + warning.message)
            for (const b of copy.slice(k + 1))
              if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
                issues.push(id + ' overlap ' + a.l.id + ' ' + b.l.id)
          }
          await paint(bg, p, format, locale, 1, 0, '', true)
          const metrics = measureCopy(bg, scene)
          if (metrics.length !== copy.length) issues.push(id + ' unmeasured text')
          for (const m of metrics) {
            minimum = Math.min(minimum, m.ratio)
            if (m.ratio < m.goal) issues.push(id + ' contrast ' + m.id + ' ' + m.ratio.toFixed(2))
          }
          const { blob } = await imageFile(doc, 0, 'png')
          const png = await createImageBitmap(blob)
          if (png.width !== width || png.height !== height) issues.push(id + ' dimensions')
          ctx.drawImage(png, 3 + (2 * (i % 2) + column) * (tw + 6), 3 + Math.floor(i / 2) * (th + 6), tw, th)
          png.close()
          total++
        }
      }
      sheets[format] = sheet.toDataURL('image/jpeg', 0.94)
    }
    return { issues, total, minimum, sheets }
  })
  for (const [format, data] of Object.entries(report.sheets))
    await writeFile(out + '/' + format + '.jpg', Buffer.from(data.split(',')[1], 'base64'))
  console.log(report.total, 'PNG proofs, minimum sampled contrast', report.minimum)
  assert.equal(report.total, 112)
  assert.deepEqual(report.issues, [])
  // A template gallery grant does not unlock a denied background. Exercise
  // the list, preview, stock-photo shortcut, and page replacement separately.
  const gallery = await browser.newPage({ viewport: { width: 1440, height: 930 } })
  gallery.setDefaultTimeout(11000)
  gallery.on('pageerror', e => errors.push(e.message))
  await gallery.route('**/api/billing', async route => {
    const response = await route.fetch()
    const billing = await response.json()
    const matrix = billing.matrix ?? { free: {}, mini: {}, max: {}, ultimate: {} }
    Object.assign(matrix.free, {
      pages: 5, 'tool.templates': 1, 'background.19': 0, 'background.17': 1,
    })
    matrix.mini['background.19'] = 1
    await route.fulfill({ response, json: { ...billing, tier: 'free', preview: false, matrix } })
  })
  await gallery.goto(url + '/#templates')
  await gallery.getByLabel('Template collection').selectOption({ label: 'Patterns' })
  const details = gallery.locator('.sh-details')
  await details.getByText(/Background · Mini/).waitFor()
  assert.equal(await gallery.locator('.sh-open').count(), 8)
  assert.ok(await details.getByRole('button', { name: 'Use template' }).isDisabled())
  assert.ok(await details.getByRole('button', { name: /Find free images/ }).isDisabled())
  await details.getByRole('button', { name: 'Expand preview' }).click()
  const preview = gallery.getByRole('dialog', { name: 'Signal & form' })
  assert.ok(await preview.getByRole('button', { name: 'Use template' }).isDisabled())
  await preview.getByRole('button', { name: 'Close', exact: true }).click()
  await gallery.locator('.sh-open').filter({ hasText: 'The garden' }).click()
  await details.getByRole('button', { name: 'Use template' }).click()
  await gallery.locator('.pe-board canvas[width="1080"]').waitFor()
  await gallery.setViewportSize({ width: 360, height: 806 })
  await gallery.getByRole('button', { name: 'More', exact: true }).click()
  await gallery.getByRole('button', { name: 'Templates', exact: true }).first().click()
  const layouts = gallery.getByRole('dialog', { name: 'Page templates' })
  await layouts.getByLabel('Find a page template').fill('patterns')
  assert.ok(await layouts.getByRole('button', { name: /Signal & form/ }).isDisabled())
  assert.ok(await layouts.getByRole('button', { name: /The garden/ }).isEnabled())
  assert.deepEqual(errors, [])
  console.log('Template, preview, photo shortcut and mobile replacement respect background permissions.')
} finally {
  await browser.close()
}
