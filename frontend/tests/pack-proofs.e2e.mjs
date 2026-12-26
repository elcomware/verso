import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/pack-proofs'
await mkdir(out, { recursive: true })
const proof = await build({
  stdin: {
    contents: ['model', 'render', 'scene', 'artGuard', 'pro/guidedProjects', 'editions']
      .map((s) => "export * from './src/" + s + "'")
      .join(';'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'iife',
  globalName: 'proofs',
  loader: { '.jpg': 'dataurl' },
  write: false,
})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  hasTouch: true,
  acceptDownloads: true,
})
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.setDefaultTimeout(9000)
try {
  await page.goto(url + '/#packs')
  await page.route(url + '/proofs.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: proof.outputFiles[0].text }),
  )
  await page.addScriptTag({ url: url + '/proofs.js' })
  const report = await page.evaluate(async () => {
    const {
      packAssets,
      packs,
      packProject,
      photos,
      importProject,
      fonts,
      compose,
      measureCopy,
      paint,
      formats,
    } = proofs
    await fonts
    const issues = [],
      rows = [],
      risks = []
    const patterns = new Map()
    const cv = document.createElement('canvas')
    const sheet = document.createElement('canvas')
    const context = sheet.getContext('2d')
    sheet.width = 1100
    sheet.height = 194 * packs.length
    context.fillStyle = '#e7e7e7'
    context.fillRect(0, 0, sheet.width, sheet.height)
    context.font = 'bold 15px sans-serif'
    for (const [row, pack] of packs.entries()) {
      const inventory = {
        pack: pack.name,
        sources:
          pack.sector === 'Technology' ? ['Generated dashboard'] : pack.images.map((i) => photos[i][0]),
        designs: 0,
        pages: 0,
      }
      rows.push(inventory)
      context.fillStyle = '#202226'
      context.fillText(pack.name, 8, 194 * row + 17)
      for (const [col, asset] of packAssets.entries()) {
        const name = pack.name + ' / ' + asset
        let doc
        try {
          doc = importProject(JSON.stringify(packProject(pack, asset)))
        } catch (error) {
          throw new Error(name + ' — ' + error.message)
        }
        if (asset === 'Pattern background') {
          const layers = doc.pages[0].layers
          const geometry = JSON.stringify(
            layers.map(({ kind, x, y, w, h, angle = 0 }) => [kind, x, y, w, h, angle]),
          )
          if (patterns.has(geometry)) issues.push(name + ' duplicates ' + patterns.get(geometry))
          patterns.set(geometry, name)
        }
        inventory.designs++
        const [w, h] = formats[doc.format]
        for (const [index, p] of doc.pages.entries()) {
          inventory.pages++
          if (p.brand?.logo || p.logo !== 'none') issues.push(name + ' mark')
          if (!p.picture && !p.layers?.length) issues.push(name + ' blank')
          if (await paint(cv, p, doc.format, doc.locale, 0.28)) issues.push(name + ' overflow ' + index)
          if (!index) {
            const width = (154 * w) / h
            context.drawImage(cv, Math.round(183 * col + (183 - width) / 2), row * 194 + 26, width, 154)
          }
          const scene = compose(p, doc.format, doc.locale)
          await paint(cv, p, doc.format, doc.locale, 0.28, 0, '', true)
          for (const item of measureCopy(cv, scene))
            if (item.ratio < item.goal) risks.push([name, index, item.name, item.ratio.toFixed(2)])
        }
      }
    }
    return { rows, issues, risks, image: sheet.toDataURL('image/jpeg', 0.92) }
  })
  const { image, ...summary } = report
  await writeFile(out + '/pack-proofs.jpg', Buffer.from(image.split(',')[1], 'base64'))
  await writeFile(out + '/inventory.json', JSON.stringify(summary, null, 2))
  console.log(
    report.rows.length,
    'packs',
    report.rows.reduce((n, r) => n + r.designs, 0),
    'designs',
    report.rows.reduce((n, r) => n + r.pages, 0),
    'pages',
  )
  console.log('Sampled contrast warnings', report.risks)
  assert.equal(report.rows.length, 13)
  assert.ok(report.rows.every((r) => r.designs === 6))
  assert.deepEqual(report.issues, [])
  assert.deepEqual(report.risks, [])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
