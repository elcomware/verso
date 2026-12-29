import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/pack-proofs'
await mkdir(out, { recursive: true })
const proof = await build({
  stdin: {
    contents: ['features/projects/model', 'features/rendering/render', 'features/rendering/scene', 'features/rendering/artGuard', 'features/catalog/guidedProjects', 'features/catalog/editions', 'features/catalog/Campaigns', 'features/video/motion']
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
      materialize,
      sampleBrand,
      campaignProject,
      campaignVideo,
      renderer,
      renderBlob,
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
    const motion = renderer()
    const strip = document.createElement('canvas')
    strip.width = 6 * 180
    strip.height = packs.length * 225
    const frames = strip.getContext('2d')
    let sampled = 0
    const sheet = document.createElement('canvas')
    const context = sheet.getContext('2d')
    sheet.width = 1100
    sheet.height = 388 * packs.length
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
      context.fillText(pack.name + ' · EN', 8, 388 * row + 17)
      context.fillText(pack.name + ' · FR', 8, 388 * row + 211)
      const edit = materialize({
        title: 'Custom headline',
        rows: pack.copy.map((label) => ({ label, detail: '' })),
        pack, kit: sampleBrand(pack), format: 'portrait', picture: '',
      }, true)
      if (edit.pages[0].fr.title !== 'Custom headline') issues.push(pack.name + ' replaced custom copy')
      // Sample the real 14-second timeline at each transition, midpoint and end.
      // The first frame of a dissolve must match the last frame of the prior cut.
      for (const [offset, locale] of ['en', 'fr'].entries()) {
        const film = importProject(JSON.stringify(campaignVideo(campaignProject(pack.name, 'portrait', locale))))
        let previous
        for (const [i, shot] of film.pages.entries()) {
          const id = [pack.name, locale, i].join('/')
          const last = shot.duration - 1 / shot.timing.fps
          for (const time of [0, 0.5, shot.duration / 2, last]) {
            if (await motion.draw(cv, film, shot, time, shot.timing, 1 / 3)) issues.push(id + ' motion overflow')
            if (cv.width !== 360 || cv.height !== 450) issues.push(id + ' motion dimensions')
            if (previous && time === 0 && previous !== cv.toDataURL()) issues.push(id + ' discontinuity')
            if (time === shot.duration / 2)
              frames.drawImage(cv, (offset * 3 + i) * 180, row * 225, 180, 225)
            if (time === last) previous = cv.toDataURL()
            sampled++
          }
        }
      }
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
          if (!asset.endsWith('background')) {
            for (const key of ['title', 'caption', 'alt'])
              if (!p.fr[key] || p.fr[key] === p.en[key]) issues.push(name + ' untranslated ' + key + index)
            for (const layer of p.layers)
              if (/^(Step-|Note-|Type$)/.test(layer.id) && (!layer.fr || layer.fr === layer.en))
                issues.push(name + ' untranslated ' + layer.id)
          }
          for (const [offset, locale] of ['en', 'fr'].entries()) {
            const id = [name, index, locale].join('/')
            if (await paint(cv, p, doc.format, locale)) issues.push(id + ' overflow')
            const png = await createImageBitmap(await renderBlob(cv))
            if (png.width !== w || png.height !== h) issues.push(id + ' dimensions')
            if (!index) {
              const width = (154 * w) / h
              context.drawImage(png, Math.round(183 * col + (183 - width) / 2), (row * 2 + offset) * 194 + 26, width, 154)
            }
            png.close()
            const scene = compose(p, doc.format, locale)
            const copy = scene.items.filter((it) => it.l.kind === 'text' && it.raw && !it.l.hidden)
            for (const [k, a] of copy.entries())
              for (const b of copy.slice(k + 1))
                if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
                  issues.push(id + ' overlap ' + a.l.id + ' ' + b.l.id)
            await paint(cv, p, doc.format, locale, 0.28, 0, '', true)
            const metrics = measureCopy(cv, scene)
            if (metrics.length !== copy.length) issues.push(id + ' missing text')
            for (const item of metrics)
              if (item.ratio < item.goal) risks.push([id, item.name, item.ratio.toFixed(2)])
          }
        }
      }
    }
    motion.dispose()
    return {
      rows, issues, risks, sampled,
      image: sheet.toDataURL('image/jpeg', 0.92),
      clips: strip.toDataURL('image/jpeg', 0.92),
    }
  })
  const { image, clips, ...summary } = report
  await writeFile(out + '/pack-clips.jpg', Buffer.from(clips.split(',')[1], 'base64'))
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
  assert.equal(report.rows.length, 15)
  assert.equal(report.sampled, 360)
  assert.equal(report.rows.reduce((n, r) => n + r.pages, 0), 142)
  assert.ok(report.rows.every((r) => r.designs === 6))
  assert.deepEqual(report.issues, [])
  assert.deepEqual(report.risks, [])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
