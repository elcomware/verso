import { chromium } from 'playwright'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const result = await build({
  stdin: {
    contents:
      "export * from './src/features/projects/model'; export * from './src/features/rendering/render'; export * from './src/features/rendering/scene'; export * from './src/features/catalog/editions'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  loader: { '.jpg': 'dataurl' },
  format: 'iife',
  globalName: 'renderTest',
  write: false,
})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 1580, height: 980 } })
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<link rel="stylesheet" href="/styles.css"><body style="background:#ccc;padding:10px">',
      })
    if (path === '/test.js')
      return route.fulfill({ contentType: 'text/javascript', body: result.outputFiles[0].text })
    return route.fulfill({ path: path === '/styles.css' ? 'src/style.css' : 'public' + path })
  })
  await page.goto('https://test.invalid/')
  await page.addScriptTag({ url: '/test.js' })
  const issues = await page.evaluate(async () => {
    const { paint, templates, formats, makePage, compose, editions, reflow, importProject, createProject } =
      renderTest
    const issues = []
    let n = 0
    const designs = [...templates.map((_, i) => makePage(i)), ...editions.map((e) => e.page)]
    for (const { page } of editions) importProject(JSON.stringify({ ...createProject(), pages: [page] }))
    // Reuse the proof surface so 196 native-size backing stores cannot accumulate.
    const cv = document.createElement('canvas')
    for (const locale of ['en', 'fr'])
      for (const format of Object.keys(formats)) {
        const row = document.createElement('div')
        row.style = 'display:flex;gap:10px;margin-bottom:10px'
        document.body.appendChild(row)
        for (const i of designs.keys()) {
          const p = reflow(designs[i], 'portrait', format)
          if (JSON.stringify(reflow(p, format, 'portrait')) !== JSON.stringify(designs[i]))
            throw Error('resize lost original layout')
          if (i >= templates.length) {
            const texts = compose(p, format, locale)
              .items.filter((it) => it.l.kind === 'text' && it.raw)
              .sort((a, b) => a.y - b.y)
            for (let n = 1; n < texts.length; n++) {
              if (texts[n - 1].y + texts[n - 1].h > texts[n].y + 1)
                issues.push([locale, format, i, 'collision', texts[n].l.id])
            }
          }
          const [w, h] = formats[format]
          if (await paint(cv, p, format, locale, 1, 1)) issues.push([locale, format, i])
          if (cv.width !== w || cv.height !== h) throw Error('bad pixel dimensions')
          const tile = document.createElement('canvas')
          tile.width = 245
          tile.height = Math.round((245 * h) / w)
          tile.getContext('2d').drawImage(cv, 0, 0, tile.width, tile.height)
          cv.width = 0
          row.appendChild(tile)
          n++
        }
      }
    return { n, issues }
  })
  await page.screenshot({ path: out + '/layouts.png', fullPage: true })
  console.log(issues)
  assert.equal(issues.n, 196)
  assert.deepEqual(issues.issues, [])
} finally {
  await browser.close()
}
