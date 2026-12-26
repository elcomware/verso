import { chromium } from 'playwright'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const result = await build({
  stdin: {
    contents: "export * from './src/model'; export * from './src/render'",
    resolveDir: process.cwd(),
  },
  bundle: true,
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
    const { paint, templates, formats, makePage } = renderTest
    const issues = []
    let n = 0
    for (const locale of ['en', 'fr'])
      for (const format of Object.keys(formats)) {
        const row = document.createElement('div')
        row.style = 'display:flex;gap:10px;margin-bottom:10px'
        document.body.appendChild(row)
        for (const i of templates.keys()) {
          const cv = document.createElement('canvas')
          const p = makePage(i)
          const [w, h] = formats[format]
          if (await paint(cv, p, format, locale, 1, 1)) issues.push([locale, format, i])
          if (cv.width !== w || cv.height !== h) throw Error('bad pixel dimensions')
          const tile = document.createElement('canvas')
          tile.width = 245
          tile.height = Math.round((245 * h) / w)
          tile.getContext('2d').drawImage(cv, 0, 0, tile.width, tile.height)
          row.appendChild(tile)
          n++
        }
      }
    return { n, issues }
  })
  await page.screenshot({ path: out + '/layouts.png', fullPage: true })
  console.log(issues)
  assert.equal(issues.n, 84)
  assert.deepEqual(issues.issues, [])
} finally {
  await browser.close()
}
