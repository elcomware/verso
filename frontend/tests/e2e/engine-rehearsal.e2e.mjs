// EW-049. Opt in with packaging/checks/acceptance.sh engine-rehearsal.
// Both engines are required. This does not test Apple's Safari.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, firefox } from 'playwright'

const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/engine-rehearsal'
await mkdir(out, { recursive: true })
const checks = []
const samples = {}
const difference = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length
for (const engine of [firefox, chromium]) {
  const name = engine.name()
  const browser = await engine.launch(engine === chromium ? {
    executablePath: process.env.STUDIO_BROWSER || undefined,
    args: ['--disable-gpu', '--disable-accelerated-2d-canvas', '--disable-webgl'],
  } : {
    firefoxUserPrefs: {
      'gfx.webrender.software': true,
      'layers.acceleration.disabled': true,
      'webgl.disabled': true,
    },
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1400, height: 900 }, acceptDownloads: true, serviceWorkers: 'block',
    })
    page.setDefaultTimeout(18000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin === origin) return route.continue()
      errors.push('Unexpected external request')
      return route.abort()
    })
    const button = label => page.getByRole('button', { name: label, exact: true })
    await page.goto(origin + '/?start=post#canvas')
    await page.locator('.pe-board canvas[width="1080"][height="1350"]').waitFor()
    const fonts = await page.evaluate(async () => {
      const sample = 'École de Lomé • Été'
      const ok = []
      for (const pair of ['400 40px Inter', '700 40px Montserrat', '400 40px LiberationSerif']) {
        const faces = await document.fonts.load(pair, sample)
        if (faces.length && faces.every(face => face.status === 'loaded')) ok.push(pair)
      }
      const canvas = document.createElement('canvas')
      if (canvas.getContext('webgl') || canvas.getContext('webgl2')) throw Error('WebGL still available')
      return ok
    })
    assert.equal(fonts.length, 3)
    console.log(name, browser.version(), 'local fonts loaded without WebGL')
    for (const [lang, title] of [['en', 'Created in Lomé'], ['fr', 'Été à Lomé']]) {
      await page.getByLabel('Language', { exact: true }).selectOption(lang)
      await page.locator('[data-layer="title"]').press('Enter')
      const input = page.locator('.direct-copy')
      await input.waitFor()
      await page.keyboard.insertText(title)
      await page.keyboard.press('Control+Enter')
      await input.waitFor({ state: 'hidden' })
      await page.evaluate(() => document.fonts.ready)
      await page.locator('.pe-layer.chosen').getByText(title, { exact: true }).waitFor()
      const box = await page.locator('[data-layer="title"]').evaluate(node =>
        ['left', 'top', 'width', 'height'].map(key => parseFloat(node.style[key])))
      const [left, top, width, height] = box
      assert.ok(left >= 0 && top >= 0 && width > 0 && height > 0)
      assert.ok(left + width <= 1080 && top + height <= 1350)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await button(lang === 'fr' ? 'Aperçu' : 'Preview').click()
      const preview = page.getByRole('dialog', { name: /^(Preview|Aperçu)$/ })
      await preview.locator('canvas[lang="' + lang + '"][data-rendered$=":' + lang + '"]').first().waitFor()
      await preview.getByRole('button', { name: lang === 'fr' ? 'Fermer' : 'Close', exact: true }).click()
      await preview.waitFor({ state: 'detached' })
      const file = out + '/' + name + '-' + lang
      await page.screenshot({ path: file + '-editor.png' })
      await button(lang === 'fr' ? 'Exporter' : 'Export').click()
      const download = page.waitForEvent('download')
      await button('Save PNG').click()
      await (await download).saveAs(file + '.png')
      const bytes = await readFile(file + '.png')
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1350])
      // Decode each real download in its own browser. Compare pixels, not PNG encoders.
      const { pixels, ink } = await page.evaluate(async ({ encoded, box }) => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + encoded
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = 108
        canvas.height = 135
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0, 108, 135)
        const pixels = [...ctx.getImageData(0, 0, 108, 135).data]
        // The portrait starter has a white title on a dark field.
        const [x, y, w, h] = box.map(Math.round)
        canvas.width = w
        canvas.height = h
        ctx.drawImage(image, -x, -y)
        const rgba = ctx.getImageData(0, 0, w, h).data
        const ink = { left: w, right: -1, top: h, bottom: -1 }
        for (let i = 0; i < w * h; i++) {
          if (rgba[4 * i] < 190) continue
          ink.left = Math.min(ink.left, i % w)
          ink.right = Math.max(ink.right, i % w)
          ink.top = Math.min(ink.top, Math.floor(i / w))
          ink.bottom = Math.max(ink.bottom, Math.floor(i / w))
        }
        return { pixels, ink }
      }, { encoded: bytes.toString('base64'), box })
      assert.ok(ink.right > ink.left && ink.bottom > ink.top, 'Title missing from export')
      assert.ok(new Set(pixels).size > 40, 'Blank or flat export')
      assert.ok(pixels.every((v, i) => i % 4 !== 3 || v === 255), 'Unexpected transparent sample')
      samples[name + lang] = pixels
      const result = { name, version: browser.version(), lang, bytes: bytes.length, fonts, box, ink }
      console.log(name, lang, bytes.length, 'bytes')
      checks.push(result)
    }
    assert.ok(difference(samples[name + 'en'], samples[name + 'fr']) > 0)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
const differences = {}
for (const lang of ['en', 'fr']) {
  const [a, b] = checks.filter(row => row.lang === lang)
  assert.deepEqual(a.box.map(Math.round), b.box.map(Math.round), 'Title layer geometry differs in ' + lang)
  differences[lang] = difference(samples['chromium' + lang], samples['firefox' + lang])
}
await writeFile(out + '/comparison.json', JSON.stringify({ checks, differences }, null, 2) + '\n')
console.log('Mean absolute RGBA channel differences on decoded 108 × 135 samples', differences)
