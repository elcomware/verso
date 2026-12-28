import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { saveLocal } from '../helpers/save-local.mjs'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/campaigns'
await mkdir(out, { recursive: true })
const proof = await build({
  stdin: {
    contents: ['features/projects/model', 'features/rendering/render', 'features/rendering/scene', 'features/rendering/artGuard', 'features/catalog/Campaigns']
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
const at = (s) => page.locator(s)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const field = (name) => page.getByLabel(name, { exact: true }).first()
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
try {
  await page.goto(url + '/#packs')
  await page.route(url + '/proofs.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: proof.outputFiles[0].text }),
  )
  await page.addScriptTag({ url: url + '/proofs.js' })
  const report = await page.evaluate(async () => {
    const {
      fonts,
      formats,
      paint,
      renderBlob,
      compose,
      measureCopy,
      campaigns,
      campaignProject,
      campaignVideo,
      importProject,
    } = proofs
    const cv = document.createElement('canvas'),
      sheet = document.createElement('canvas')
    const ctx = sheet.getContext('2d'),
      issues = [],
      sheets = {}
    await fonts
    let total = 0,
      lowest = 21
    for (const format of ['portrait', 'square', 'story', 'landscape']) {
      const [w, h] = formats[format],
        tw = 186,
        th = Math.round((tw * h) / w)
      const names = Object.keys(campaigns)
      sheet.width = 6 * (tw + 6)
      sheet.height = names.length * 2 * (th + 6)
      ctx.fillStyle = '#ccc'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      for (const [row, name] of names.entries()) {
        for (const [j, locale] of ['en', 'fr'].entries()) {
          for (const inverse of [false, true]) {
            const design = campaignProject(name, format, locale, inverse)
            let doc
            try {
              doc = importProject(JSON.stringify(design))
            } catch (err) {
              for (const page of design.pages)
                for (const layer of page.layers) {
                  try {
                    importProject(JSON.stringify({ ...design, pages: [{ ...page, layers: [layer] }] }))
                  } catch {
                    throw Error(name + format + JSON.stringify(layer))
                  }
                }
              throw Error(name + format + err.message)
            }
            const film = importProject(JSON.stringify(campaignVideo(design)))
            if (
              !film.videoProject ||
              film.pages.some((p) => !p.timing) ||
              film.pages.reduce((s, p) => s + p.duration, 0) !== 14
            )
              issues.push('video ' + name)
            for (const [i, p] of doc.pages.entries()) {
              const id = [name, format, locale, inverse, i].join('/')
              if (!p[locale].alt || p.layers.length < 5 || (await paint(cv, p, format, locale, 1)))
                issues.push('overflow/content ' + id)
              const png = await createImageBitmap(await renderBlob(cv))
              if (png.width !== w || png.height !== h) issues.push('export ' + id)
              ctx.drawImage(
                png,
                3 + (i + 3 * Number(inverse)) * (tw + 6),
                3 + (row * 2 + j) * (th + 6),
                tw,
                th,
              )
              png.close()
              const scene = compose(p, format, locale)
              const copy = scene.items.filter((a) => a.l.kind === 'text')
              for (const [k, a] of copy.entries()) {
                if (a.x < 0 || a.y < 0 || a.x + a.w > scene.w || a.y + a.h > scene.h)
                  issues.push('outside ' + id + ' ' + a.l.id)
                for (const b of copy.slice(k + 1)) {
                  if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
                    issues.push('overlap ' + id + ' ' + a.l.id + ' ' + b.l.id)
                }
              }
              await paint(cv, p, format, locale, 0.25, 0, '', true)
              const metrics = measureCopy(cv, scene)
              if (metrics.length !== copy.length) issues.push('missing copy ' + id)
              for (const m of metrics)
                if (m.ratio < m.goal) issues.push('contrast ' + id + ' ' + m.name + ' ' + m.ratio)
              lowest = Math.min(lowest, ...metrics.map((m) => m.ratio))
              total++
            }
          }
        }
      }
      sheets[format] = sheet.toDataURL('image/jpeg', 0.92)
    }
    return { issues, sheets, total, lowest }
  })
  for (const [key, data] of Object.entries(report.sheets))
    await writeFile(out + '/' + key + '.jpg', Buffer.from(data.split(',')[1], 'base64'))
  console.log(report.total, 'PNG exports, minimum sampled contrast', report.lowest)
  assert.deepEqual(report.issues, [])
  assert.equal(report.total, 720)
  const click = (name) => btn(name).tap()
  const series = async (name, lang) => {
    await click('Preview ' + name)
    await click(lang === 'fr' ? 'Campagne' : 'Campaign series')
    await at('.campaign-thumbs canvas[data-rendered]').nth(2).waitFor()
  }
  const saved = async (name, count) => {
    await saveLocal(page)
    const rows = await (await page.request.get(url + '/api/projects')).json()
    const row = rows.find((r) => r.name.startsWith(name + ' · '))
    const doc = await (await page.request.get(url + '/api/projects/' + row.id)).json()
    assert.equal(doc.pages.length, count)
    assert.ok(doc.pages.every((p) => p.layers.length >= 4))
    return doc
  }
  await at('.show-plans').tap()
  if (await btn('Preview Ultimate').count()) await click('Preview Ultimate')
  await btn('Testing Ultimate').waitFor()
  await page.getByTitle('Close plan').tap()
  await series('Campus life', 'en')
  await click('Switch series language')
  await field('Series format').selectOption('story')
  await click('Invert tone')
  await click('Preview page 2')
  for (const [width, height] of [
    [320, 650],
    [390, 844],
    [768, 1024],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await btn('Use series').scrollIntoViewIfNeeded()
    assert.deepEqual(
      await at(
        'dialog[open],.pk-detail,.campaign-options,.campaign-tabs,.campaign-thumbs,.pk-actions',
      ).evaluateAll((els) =>
        els
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
      ),
      [],
    )
    await shot('series-' + width)
  }
  await click('Use series')
  await at('.pe-board').waitFor()
  const doc = await saved('Campus life', 3)
  assert.equal(doc.locale, 'fr')
  assert.equal(doc.format, 'story')
  assert.equal(doc.pages[0].light, false)
  await page.goto(url + '/#packs')
  await series('Field report', 'fr')
  await click('Modifier la vidéo · 14 s')
  await at('.pm-root').waitFor()
  assert.equal(await at('.pm-clip').count(), 3)
  const film = await saved('Field report', 3)
  assert.equal(film.locale, 'fr')
  assert.equal(film.pages[2].timing.keys.length, 2)
  assert.equal(film.pages[1].timing.dissolve, 0.35)
  await page.goto(url + '/#packs')
  await at('.show-plans').tap()
  await click('Essayer Free')
  await btn('En essai · Free').waitFor()
  await page.getByTitle('Fermer les offres').tap()
  await series('Product pulse', 'fr')
  await btn('View plan options').waitFor()
  assert.equal(await btn('Use series').count(), 0)
  assert.equal(await btn('Edit as video · 14 s').count(), 0)
  assert.equal(await btn('Utiliser la série').count(), 0)
  assert.equal(await btn('Modifier la vidéo · 14 s').count(), 0)
  await click('Free cover')
  await at('.pe-board').waitFor()
  const sample = await saved('Product pulse', 1)
  assert.ok(!sample.pages[0].layers.some((l) => l.id === 'Sequence'))
  assert.deepEqual(errors, [])
  console.log('Mobile layouts, editable campaign, three timed clips and Free sample saved locally.')
} finally {
  await browser.close()
}
