// Compare untextured and textured sheets. Rows contain three compositions
// in English and French, light then dark. The logo is a synthetic test brand.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { saveLocal } from '../helpers/save-local.mjs'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/artwork'
await mkdir(out, { recursive: true })
const proof = await build({
  stdin: {
    contents: ['features/projects/model', 'features/rendering/render', 'features/rendering/scene', 'features/catalog/editions', 'features/rendering/artGuard', 'features/rendering/artwork', 'features/rendering/artParts']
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
  await page.goto(url + '/#canvas')
  await page.route(url + '/proofs.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: proof.outputFiles[0].text }),
  )
  await page.addScriptTag({ url: url + '/proofs.js' })
  const report = await page.evaluate(async () => {
    const {
      blankPage,
      fonts,
      formats,
      photos,
      paint,
      renderBlob,
      compose,
      measureCopy,
      treatment,
      tune,
      toggleSize,
      families,
      createProject,
      studioSurface,
      importProject,
    } = proofs
    const issues = [],
      sheets = {}
    const cv = document.createElement('canvas'),
      sheet = document.createElement('canvas')
    const ctx = sheet.getContext('2d')
    const mark = document.createElement('canvas')
    mark.width = 250
    mark.height = 90
    const logo = mark.getContext('2d')
    await fonts
    let total = 0,
      decoded = 0,
      lowest = 21
    for(const textured of [false,true]) for (const format of ['portrait', 'story', 'square', 'landscape']) {
      const [w, h] = formats[format],
        tw = 186,
        th = Math.round((tw * h) / w)
      sheet.width = 12 * (tw + 8)
      sheet.height = 6 * (th + 28)
      ctx.fillStyle = '#e5e6e8'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      ctx.font = '12px sans-serif'
      for (let row = 0; row < 6; row++) {
        for (let column = 0; column < 12; column++) {
          const style = row + (column >= 8 ? 19 : column >= 4 ? 13 : 6)
          const light = column % 4 < 2
          const locale = column % 2 === 0 ? 'en' : 'fr'
          const sample = blankPage()
          logo.clearRect(0, 0, 250, 90)
          logo.fillStyle = light ? '#212631' : '#faf9f5'
          logo.font = '700 66px DM'
          logo.fillText('NORD', 8, 66)
          sample.brand = { ...sample.brand, logo: mark.toDataURL(), accent: '#B46D38', name: 'Nord' }
          sample.en.title = 'Room to grow.'
          sample.fr.title = 'Voir plus loin.'
          sample.en.body = 'The next chapter begins here.'
          sample.fr.body = 'Le prochain chapitre commence ici.'
          sample.light = light
          sample.logo = 'full'
          sample.style = style
          sample.layers = [
            { id: 'logo', kind: 'brand', x: 0.075, y: 0.075, w: 0.17 },
            {
              id: 'h',
              kind: 'text',
              field: 'title',
              x: 0.075,
              y: 0.3,
              w: 0.82,
              size: 90,
              face: 'DM',
              tracking: -3,
            },
            { id: 'b', kind: 'text', field: 'body', x: 0.075, y: 0.45, w: 0.7, size: 39, face: 'DM' },
            { id: 'image', kind: 'image', photo: photos[6][1], x: 0.075, y: 0.65, w: 0.32, h: 0.22 },
          ]
          Object.assign(sample, tune(sample, format, { mask: 82,...(textured && studioSurface) }))
          const id = [families[style], locale, light, format, textured].join('/')
          // Six families × two compositions × two tones × four ratios × two languages.
          // Inspect the decoded full-resolution PNGs alongside the other preview sheets.
          const original = !textured && column < 8
          const scale = original ? 1 : 0.25
          if (await paint(cv, sample, format, locale, scale)) issues.push('overflow ' + id)
          const x = column * (tw + 8) + 4,
            y = row * (th + 28) + 4
          if (original) {
            const png = await createImageBitmap(await renderBlob(cv))
            if (png.width !== w || png.height !== h) issues.push('dimensions ' + id)
            ctx.drawImage(png, x, y, tw, th)
            png.close()
            decoded++
          } else ctx.drawImage(cv, x, y, tw, th)
          ctx.fillStyle = '#171c21'
          ctx.fillText(
            families[style] + ' · ' + locale.toUpperCase() + ' · ' + (light ? 'light' : 'dark'),
            x,
            y + th + 16,
          )
          await paint(cv, sample, format, locale, scale, 0, '', true)
          const metrics = measureCopy(cv, compose(sample, format, locale))
          if (metrics.length !== 2 || metrics.some((m) => m.ratio < m.goal)) issues.push('contrast ' + id)
          lowest = Math.min(lowest, ...metrics.map((m) => m.ratio))
          total++
        }
      }
      sheets[(textured ? "studio-" : "")+format] = sheet.toDataURL('image/jpeg', 0.9)
    }
    const sample = { ...blankPage(), style: 17 }
    sample.en.title = 'Heading'
    const draw = async (p, format = 'square') => {
      await paint(cv, p, format, 'en', 0.51)
      const png = await renderBlob(cv)
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(reader.error)
        reader.onload = () => resolve(reader.result)
        reader.readAsDataURL(png)
      })
    }
    // Same procedural paths, exported both before and after each edit.
    // Square exceeds the native plate cache threshold in draw().
    sheet.width = 4 * 240
    sheet.height = 3 * 266
    ctx.fillStyle = '#e5e6e8'
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    ctx.font = '13px sans-serif'
    let count = 0
    for (const [code, [index, recipe]] of Object.entries(proofs.examples)) {
      const style = +code
      const page = { ...blankPage(), style, light: count % 2 === 0 }
      Object.assign(page, tune(page, 'square', { mask: 82, ...studioSurface }))
      const key = code + '/' + index
      const select = (part) => ({ ...page, ...tune(page, 'square', { parts: { [key]: part } }) })
      const edited = select(recipe)
      const before = await draw(page)
      const after = await draw(edited)
      const x = (count % 4) * 240 + 5
      const y = Math.floor(count / 4) * 266 + 5
      ctx.drawImage(cv, x, y, 230, 230)
      ctx.fillStyle = '#171c21'
      ctx.fillText(families[style] + ' · ' + proofs.pieces[style][index][0], x, y + 249)
      if (before === after) issues.push('invisible example ' + key)
      if (before !== (await draw(page))) issues.push('stale plate ' + key)
      const saved = importProject(JSON.stringify({ ...createProject(), pages: [edited] })).pages[0]
      if (after !== (await draw(saved))) issues.push('changed on export ' + key)
      if (after === (await draw(select({ ...recipe, mask: 'none' })))) issues.push('missing mask ' + key)
      for (const format of [...Object.keys(formats), 'custom-650x910']) {
        const moving = async (p) => {
          await paint(cv, p, format, 'fr', 0.16, 0.45)
          return cv.toDataURL()
        }
        const value = await moving(edited)
        if (value !== (await moving(saved))) issues.push('changed on reflow ' + key + ' ' + format)
      }
      count++
    }
    if (count !== 12) issues.push('missing editable examples')
    sheets.examples = sheet.toDataURL('image/jpeg', 0.95)
    const plain = await draw(sample)
    Object.assign(
      sample,
      tune(sample, 'square', { seed: 91, anchor: 'top-left', role: 'paper', intensity: 70, mask: 65 }),
    )
    const first = await draw(sample)
    const variant = (material,depth)=>draw({...sample,...tune(sample,'square',{material,depth})})
    const versions=new Set([first])
    for(const m of ['paper','linen','steel']){
      if(await variant(m,0)!==first)issues.push('zero texture changed legacy pixels '+m)
      const a=await variant(m,35)
      const b=await variant(m,90)
      if(a!==await variant(m,35))issues.push('texture unstable '+m)
      versions.add(a)
      versions.add(b)
    }
    if(versions.size!==7 || await variant('plain',100)!==first)issues.push('missing material or depth')

    if (first === plain) issues.push('settings not visible')
    Object.assign(sample, toggleSize(sample, 'story'))
    Object.assign(sample, tune(sample, 'story', { scale: 55, anchor: 'top-right', seed: 49 }))
    const vertical = await draw(sample, 'story')
    if (first !== (await draw(sample))) issues.push('local adjustment leaked')
    const saved = importProject(JSON.stringify({ ...createProject(), pages: [sample] })).pages[0]
    if (vertical !== (await draw(saved, 'story')) || first !== (await draw(saved)))
      issues.push('saved pattern changed')
    if (treatment(saved, 'story').scale !== 55) issues.push('lost local scale')
    for (const patch of [
      { seed: 92 },
      { skew: 12 },
      { mask: 0 },
      { intensity: 12 },
      { anchor: 'bottom-right' },
      { role: 'ink' },
      { scale: 82 },
    ]) {
      if (first === (await draw({ ...sample, ...tune(sample, 'square', patch) })))
        issues.push('did not alter image ' + JSON.stringify(patch))
    }
    for (const patch of [
      { material: 'cloth' },
      { depth: -1 },
      { depth: 101 },
      { depth: 1.7 },
      { seed: 10000 },
      { skew: -25 },
      { mask: 101 },
      { intensity: 123 },
      { anchor: 'bad' },
      { role: 'RGB' },
      { scale: 0 },
    ]) {
      let failed = false
      try {
        importProject(
          JSON.stringify({ ...createProject(), pages: [{ ...sample, ...tune(sample, 'square', patch) }] }),
        )
      } catch {
        failed = true
      }
      if (!failed) issues.push('accepted invalid ' + JSON.stringify(patch))
    }
    // White margins appear beneath the headline only in the landscape crop.
    const bg = document.createElement('canvas')
    bg.width = 1600
    bg.height = 900
    const dc = bg.getContext('2d')
    dc.fillStyle = '#fff'
    dc.fillRect(0, 0, 1600, 900)
    dc.fillStyle = '#222'
    dc.fillRect(465, 0, 670, 900)
    const photo = {
      ...blankPage(),
      shade: 0,
      light: false,
      picture: bg.toDataURL('image/jpeg'),
      layers: [{ id: 'h', kind: 'text', field: 'title', size: 82, x: 0.08, y: 0.32, w: 0.82 }],
    }
    photo.en.title = 'Focus'
    const ratio = async (f) => {
      await paint(cv, photo, f, 'en', 0.25, 0, '', true)
      return measureCopy(cv, compose(photo, f, 'en'))[0].ratio
    }
    if ((await ratio('story')) < 4.5 || (await ratio('landscape')) >= 3) issues.push('crop awareness')
    Object.assign(photo, toggleSize(photo, 'landscape'))
    Object.assign(photo, tune(photo, 'landscape', { mask: 95 }))
    if ((await ratio('landscape')) < 4.5 || treatment(photo, 'story').mask !== 0)
      issues.push('copy protection')
    Object.assign(photo, tune(photo, 'landscape', { overlay: 80, mask: 0 }))
    if ((await ratio('landscape')) < 4.5 || treatment(photo, 'story').overlay !== 0)
      issues.push('photo override')
    return { total, decoded, lowest, issues, sheets }
  })
  for (const [format, data] of Object.entries(report.sheets))
    await writeFile(out + '/' + format + '.jpg', Buffer.from(data.split(',')[1], 'base64'))
  console.log('Bilingual proofs', report.total, 'minimum contrast', report.lowest, report.issues)
  assert.equal(report.total, 576)
  assert.equal(report.decoded, 192)
  await btn('Backgrounds').tap()
  await btn('Soft').tap()
  await btn('Petal').tap()
  await btn('Adjust pattern').tap()
  await field('Pattern scale').fill('120')
  await field('Skew').fill('-12')
  await field('Intensity').fill('72')
  await field('Surface').selectOption('paper')
  await field('Texture').fill('38')
  await field('Text mask').fill('78')
  await field('Seed').fill('54')
  await btn('Increase seed').tap()
  assert.equal(await field('Seed').inputValue(),'55')
  await btn('Decrease seed').tap()
  await field('Anchor').selectOption('top-left')
  await field('Colour role').selectOption('ink')
  await btn('Next variation').tap()
  await shot('desktop')
  await page.getByRole('checkbox', { name: /Adjust only this size/ }).check()
  await field('Seed').fill('581')
  await field('Surface').selectOption('linen')
  await field('Texture').fill('56')
  await field('Pattern scale').fill('80')
  await at('.bg-parts summary').tap()
  const component = (name) => at('.bg-part-body').getByLabel(name, { exact: true })
  await btn('Use example').tap()
  assert.equal(await component('Shape mask').inputValue(), 'circle')
  await btn('Reset shape').tap()
  assert.equal(await component('Shape mask').inputValue(), 'none')
  await component('Shape').selectOption('3')
  await component('Shape mask').selectOption('arch')
  await component('Shape scale').fill('119')
  await component('Rotation').fill('-3')
  await component('Opacity').fill('84')
  const stage = at('.bg-part-body canvas')
  await stage.scrollIntoViewIfNeeded()
  const box = await stage.boundingBox()
  const origin = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(...origin)
  await page.mouse.down()
  await page.mouse.move(origin[0] + box.width / 5, origin[1] - box.height / 10, { steps: 4 })
  await page.mouse.up()
  await stage.press('ArrowRight')
  await stage.press('Shift+ArrowDown')
  assert.equal(await component('X offset').inputValue(), '21')
  assert.equal(await component('Y offset').inputValue(), '0')
  await component('Show only this shape in preview').check()
  await stage.scrollIntoViewIfNeeded()
  await shot('shapes')
  for (const [width, height] of [
    [1024, 768],
    [768, 1024],
    [360, 806],
    [320, 640],
    [806, 360],
  ]) {
    await page.setViewportSize({ width, height })
    await stage.scrollIntoViewIfNeeded()
    assert.equal(await component('Shape').inputValue(), '3')
    assert.equal(await component('X offset').inputValue(), '21')
    assert.ok(await component('Show only this shape in preview').isChecked())
    await shot('shapes-' + width)
    await field('Text mask').scrollIntoViewIfNeeded()
    await shot('editor-' + width)
    const clean = await at('.tool-sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
    assert.ok(clean, 'horizontal overflow ' + width)
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await btn('Close tools').tap()
  await saveLocal(page)
  const [item] = await (await page.request.get(url + '/api/projects')).json()
  const saved = await (await page.request.get(url + '/api/projects/' + item.id)).json()
  const art = saved.pages[0].artwork
  assert.equal(saved.pages[0].style, 17)
  assert.equal(art.base.parts, undefined)
  assert.deepEqual(art.sizes[saved.format].parts, {
    '17/3': { x: 21, y: 0, angle: -3, scale: 119, opacity: 84, mask: 'arch' },
  })
  assert.equal(art.base.material, 'paper')
  assert.equal(art.base.depth, 38)
  assert.equal(art.sizes[saved.format].material, 'linen')
  assert.equal(art.sizes[saved.format].depth, 56)
  assert.equal(art.base.seed, 7973)
  assert.equal(art.base.intensity, 72)
  assert.equal(art.base.skew, -12)
  assert.equal(art.sizes[saved.format].seed, 581)
  await btn('My projects').tap()
  await at('.ws-open').filter({ hasText: item.name }).first().tap()
  await btn('Backgrounds').tap()
  assert.equal(await field('Seed').inputValue(), '581')
  assert.equal(await field('Surface').inputValue(),'linen')
  await at('.bg-parts summary').tap()
  await component('Shape').selectOption('3')
  assert.equal(await component('Shape mask').inputValue(), 'arch')
  assert.equal(await component('X offset').inputValue(), '21')
  await page.getByRole('checkbox', { name: /Adjust only this size/ }).uncheck()
  await at('.bg-parts summary').tap()
  await component('Shape').selectOption('3')
  assert.equal(await component('Shape mask').inputValue(), 'none')
  assert.equal(await field('Seed').inputValue(), '7973')
  assert.equal(await field('Surface').inputValue(),'paper')
  await component('Shape mask').selectOption('diamond')
  await btn('Reset adjustments').tap()
  assert.equal(await component('Shape mask').inputValue(), 'none')
  assert.equal(await field('Seed').inputValue(), '0')
  await btn('Detailed').tap()
  await btn('Cadence').tap()
  await at('.bg-guide summary').tap()
  assert.match(await at('.bg-guide p').innerText(), /acoustic fins/)
  await at('.bg-guide summary').tap()
  await btn('Classic').tap()
  await btn('Solid').tap()
  await btn('Studio').tap()
  for (const name of ['Prism','Spectrum','Folio','Observatory','Delta','Loom']){
    await btn(name).tap()
    assert.equal(await btn(name).getAttribute('aria-pressed'),'true')
  }
  await btn('Soft').tap()
  await btn('Fold').tap()
  await at('.bg-grid').scrollIntoViewIfNeeded()
  await shot('gallery')
  await btn('Close tools').tap()
  await field('Language').selectOption('fr')
  await btn('Backgrounds').tap()
  await at('.bg-parts summary').tap()
  assert.equal(await component('Forme').inputValue(), '1')
  await btn('Appliquer l’exemple').tap()
  assert.equal(await component('Découpe').inputValue(), 'diamond')
  assert.equal(await component('Décalage X').inputValue(), '-6')
  await btn('Rétablir la forme').tap()
  assert.equal(await component('Découpe').inputValue(), 'none')
  await btn('Motifs des packs').tap()
  const tile = name => at('.bg-motifs [data-pack="' + name + '"]')
  assert.equal(await at('.bg-motifs button').count(), 15)
  assert.equal(await tile('Studio collection').isEnabled(), true)
  await btn('Sombre').tap()
  await tile('Studio collection').tap()
  assert.equal(await tile('Studio collection').getAttribute('aria-pressed'), 'true')
  await shot('motifs-dark')
  await btn('Clair').tap()
  assert.equal(await tile('Studio collection').getAttribute('aria-pressed'), 'true')
  await tile('Field report').tap()
  assert.equal(await tile('Studio collection').getAttribute('aria-pressed'), 'false')
  assert.equal(await tile('Field report').getAttribute('aria-pressed'), 'true')
  for (const [width, height] of [[320, 680], [390, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height })
    await tile('Field report').scrollIntoViewIfNeeded()
    const clipped = await at('.bg-studio, .bg-source, .bg-motif-tone, .bg-motifs, .bg-motifs button').evaluateAll(nodes =>
      nodes.filter(el => el.scrollWidth > el.clientWidth + 2).map(el => el.className || el.dataset.pack))
    assert.deepEqual(clipped, [], String(width) + ' px ' + JSON.stringify(clipped))
    if (width === 390 || width === 1366) await shot('motifs-light-' + width)
  }
  await btn('Retirer le motif').tap()
  assert.equal(await at('.bg-motifs [aria-pressed="true"]').count(), 0)
  assert.deepEqual(report.issues, [])
  assert.deepEqual(errors, [])
  console.log('Twelve masked examples, PNG exports, eight reflows, bilingual shape controls, drag, keys, size overrides, save/reopen and crop contrast passed.')
} catch (e) {
  console.log(errors)
  await shot('failure')
  throw e
} finally {
  await browser.close()
}
