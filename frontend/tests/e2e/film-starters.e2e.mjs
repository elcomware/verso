// EW-040. Exercise the shipping gallery, then inspect the same scene model
// used by the monitor and MP4 exporter, including French line breaks.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { saveLocal } from '../helpers/save-local.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/film-starters'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  hasTouch: true,
  acceptDownloads: true,
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(9000)
let vite
const at = (s) => page.locator(s)
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' })
try {
  vite = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' })
  await vite.listen()
  await page.route('**/check-film.html', (route) =>
    route.fulfill({
      body: '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/src/app/shell.css">',
      contentType: 'text/html',
    }),
  )
  await page.goto(vite.resolvedUrls.local[0] + 'check-film.html')
  const report = await page.evaluate(async () => {
    const { starterKeys, buildFilmStarter } = await import('/src/features/video/FilmStartersData.ts')
    const { fonts } = await import('/src/features/rendering/render.ts')
    const { renderer } = await import('/src/features/video/motion.ts')
    const { compose } = await import('/src/features/rendering/scene.ts')
    const { importProject } = await import('/src/features/projects/model.ts')
    const { revise } = await import('/src/features/layers/layers.ts')
    await fonts
    const engine = renderer(),
      cv = document.createElement('canvas'),
      sheet = document.createElement('canvas')
    sheet.width = 216 * 8
    sheet.height = 384 * 6
    const ctx = sheet.getContext('2d')
    const problems = [],
      seen = new Set()
    let checked = 0
    for (const [row, key] of starterKeys.entries()) {
      const p = await buildFilmStarter(key, 'en')
      if (
        p.pages.some((g) => g.timing.source || g.timing.clipGain) ||
        p.pages.length > 5 ||
        p.pages.length < 3
      )
        problems.push(key + ' needs a local source')
      if (['film', 'running'].includes(key)) continue
      importProject(JSON.stringify(p))
      const last = p.pages.at(-1)
      const action = last.layers.find((l) => l.field === 'title')
      if (
        !action ||
        action.hidden ||
        action.locked ||
        action.name !== 'Closing action' ||
        revise(last, action, 'fr', 'Réserver').fr.title !== 'Réserver'
      )
        problems.push(key + ' closing action')
      for (const locale of ['en', 'fr']) {
        p.locale = locale
        for (const [i, g] of p.pages.entries()) {
          const scene = compose(g, p.format, locale)
          const text = scene.items
            .filter((it) => it.l.kind === 'text' && !it.l.hidden)
            .sort((a, b) => a.y - b.y)
          const code = key + ' ' + locale + ' ' + i
          if (text.some((it, j) => it.y + it.h > (text[j + 1]?.y ?? scene.h) + 1 || !it.raw.trim()))
            problems.push(code + ' overlap ' + JSON.stringify(text.map((t) => [t.raw, t.y, t.h])))
          if (scene.overflow || !g[locale].alt || !g[locale].caption || !g.timing.keys.length)
            problems.push(code + ' missing copy or overflow')
          await engine.draw(cv, p, g, i ? 1 : 0, g.timing, 0.2)
          ctx.drawImage(cv, (i + (locale === 'fr' ? 4 : 0)) * 216, row * 384, 216, 384)
          if (!i) {
            const first = cv.toDataURL()
            if (seen.has(first)) problems.push(code + ' duplicate cover')
            seen.add(first)
            await engine.draw(cv, p, g, 1, g.timing, 0.2)
            if (first === cv.toDataURL()) problems.push(code + ' static')
          }
          checked++
        }
      }
    }
    engine.dispose()
    return { problems, checked, keys: starterKeys, proof: sheet.toDataURL('image/jpeg', 0.88) }
  })
  await writeFile(out + '/frames.jpg', Buffer.from(report.proof.split(',')[1], 'base64'))
  console.log(report.checked, 'bilingual scene checks', report.problems)
  await vite.close()
  vite = undefined
  await page.goto(url + '/#videos')
  await at('.fs-gallery .sh-tile canvas[data-rendered]').nth(7).waitFor()
  const keys=()=>at('.fs-gallery [data-starter]').evaluateAll(tiles=>tiles.map(t=>t.dataset.starter))
  const pageOne=await keys()
  assert.equal(pageOne.length,8)
  assert.equal(pageOne[0],'reel')
  await button('Next results').click()
  await at('.fs-gallery .sh-tile canvas[data-rendered]').waitFor()
  assert.deepEqual(pageOne.concat(await keys()), ['reel',...report.keys])
  await button('Previous results').click()
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [820, 1024],
    [360, 806],
    [320, 640],
    [806, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await button('First light').scrollIntoViewIfNeeded()
    await shot('films-' + width)
    await button('First light').tap()
    if(width>1100)await button('Preview video').tap()
    await at('.fs-monitor canvas[width="367"]').waitFor()
    await shot('preview-' + width)
    for (const selector of [
      '.fs-gallery',
      '.sv-gallery-bar',
      '.sh-grid',
      '.fs-preview',
      'dialog',
      '.fs-transport',
    ]) {
      const fits = await at(selector).evaluate(
        (e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1,
      )
      assert.ok(fits, width + ' ' + selector)
    }
    await button('Close').tap()
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.getByLabel('Template language').selectOption('fr')
  await button('Premières lueurs').tap()
  await button('Expand preview').tap()
  await button('Play preview').tap()
  await page.waitForFunction(() => +document.querySelector('.fs-transport input').value > 1)
  await button('Pause preview').tap()
  await at('.fs-list button').last().tap()
  await at('.fs-transport input').fill('248')
  const pending = page.waitForEvent('download')
  await button('Save cover').tap()
  const file = await pending
  const data = await readFile(await file.path())
  assert.equal(data.readUInt32BE(16), 1080)
  assert.equal(data.readUInt32BE(20), 1920)
  await page.getByRole('dialog').getByRole('button',{name:'Use template'}).tap()
  await at('.pm-root').waitFor()
  assert.equal(await at('.pm-clip').count(), 3)
  await at('.pm-title').last().tap()
  await button('Text settings').tap()
  await openVideoGroups(page, 'Contenu du texte')
  const field = page.getByLabel('Scene text', { exact: true })
  assert.match(await field.inputValue(), /À vous/)
  await field.fill('Rendez-vous demain')
  assert.match(await at('.pm-title').last().textContent(), /demain/)
  await button('Undo').tap()
  assert.match(await field.inputValue(), /À vous/)
  await saveLocal(page)
  const list = await (await page.request.get(url + '/api/projects')).json()
  const saved = list.find((p) => p.name === 'Premières lueurs')
  assert.ok(saved)
  const loaded = await (await page.request.get(url + '/api/projects/' + saved.id)).json()
  assert.equal(loaded.videoProject, true)
  assert.equal(loaded.locale, 'fr')
  await button('My projects').tap()
  await at('.ws-open').filter({ hasText: saved.name }).first().tap()
  await at('.pm-root').waitFor()
  assert.equal(await at('.pm-clip').count(), 3)
  assert.match(await at('.pm-title').last().textContent(), /À vous/)
  console.log('Saved videoProject flag and Projects → Video reopen passed.')
  if (process.env.STUDIO_FILM_EXPORT === '1') {
    await button('Export').tap()
    await at('.types').getByRole('button', { name: 'MP4 motion' }).tap()
    const download = page.waitForEvent('download', { timeout: 120000 })
    await button('Save MP4').tap()
    const filename = out + '/tip.mp4'
    await (await download).saveAs(filename)
    const streams = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', filename]),
    ).streams
    assert.equal(streams.length, 1)
    assert.equal(streams[0].codec_type, 'video')
    assert.equal(streams[0].nb_frames, '330')
    console.log('11 s silent MP4 verified, 330 frames', streams[0].width, streams[0].height)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(report.problems, [])
  assert.equal(report.checked, 42)
  console.log(
    'Six silent stories, two catalog films, cover PNG, preview playback, responsive layouts, French CTA and undo passed.',
  )
} catch (error) {
  await shot('failure')
  console.log(errors)
  throw error
} finally {
  if (vite) await vite.close()
  await browser.close()
}
