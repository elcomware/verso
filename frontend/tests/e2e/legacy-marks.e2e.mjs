import assert from 'node:assert/strict'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'esbuild'
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/legacy-marks'
await mkdir(out, { recursive: true })
const proof = await build({
  stdin: {
    contents: ['features/projects/model', 'features/rendering/render', 'features/brand/legacyMarks', 'features/export/export']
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
  const { createHash } = await import('node:crypto')
  const forbidden = [
    'abf0423353f1d3875781fa6e62604a7a6e1919655604a6c6465948a027cbaaed',
    'ea4045b250ff3e7dd43f6136c288dd221b76460a3e623e9cc34e3027e3dbd476',
    '5f80af15c8f59924bebd08c668f6a2a9128aac47ee93c5f1ba000cf2c79640c8',
  ]
  const catalogue = JSON.parse(await readFile('../internal/adapters/accounts/organisation.json', 'utf8'))
  const privateCopy = catalogue.items.flatMap((item) =>
    Object.values(item).flat(Infinity).filter((v) => typeof v === 'string' && v.length >= 35),
  )
  assert.ok(privateCopy.length >= 6)
  for (const entry of await readdir('dist', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const content = await readFile(entry.parentPath + '/' + entry.name)
    assert.ok(!forbidden.includes(createHash('sha256').update(content).digest('hex')))
    assert.ok(!content.includes('elcomware_brand_assets/'))
    for (const line of privateCopy) assert.ok(!content.includes(line), entry.name)
    assert.ok(!/^(ew|ink|light)\.png$/.test(entry.name))
    for (const match of content.toString().matchAll(/data:image\/png;base64,([\w+/=]+)/g)) {
      assert.ok(
        !forbidden.includes(createHash('sha256').update(Buffer.from(match[1], 'base64')).digest('hex')),
      )
    }
  }
  // Synthetic marks only. No private artwork enters the browser fixture.
  const colors = ['#aa0000', '#00aa00', '#0000aa']
  const marks = await page.evaluate(
    (colors) =>
      colors.map((color, i) => {
        const c = document.createElement('canvas')
        c.width = i ? 2000 : 512
        c.height = 512
        const ctx = c.getContext('2d')
        ctx.fillStyle = color
        ctx.fillRect(0, 0, c.width, c.height)
        return c.toDataURL().split(',')[1]
      }),
    colors,
  )
  let grant = false,
    requests = 0
  await page.route(url + '/api/account/legacy-marks', (route) => {
    requests++
    return route.fulfill({ status: grant ? 200 : 403, json: grant ? marks : {} })
  })
  await page.evaluate(async () => {
    const { createProject, jpeg, needsMark } = proofs
    const doc = createProject()
    if (needsMark(doc.pages[0])) throw Error('new project requested mark')
    await jpeg(doc, 0)
    window.old = doc
  })
  assert.equal(requests, 0)
  await page.evaluate(() => {
    const p = old.pages[0]
    delete p.brand
    p.logo = 'mark'
    p.layers = [{ id: 'logo', kind: 'brand', x: 0.1, y: 0.1, w: 0.4 }]
    old.pages = [
      p,
      { ...p, id: 'dark', logo: 'full', light: true },
      { ...p, id: 'light', logo: 'full', light: false },
    ]
    window.before = JSON.stringify(old)
  })
  const attempt = () => page.evaluate(() => proofs.jpeg(old, 0))
  await assert.rejects(attempt(), /Logo unavailable/)
  grant = true
  const seen = await page.evaluate(async () => {
    const copy = await proofs.prepareMarks(old)
    const out = []
    for (const pg of copy.pages) {
      const cv = document.createElement('canvas')
      await proofs.paint(cv, pg, 'portrait', 'en', 1)
      out.push([...cv.getContext('2d').getImageData(150, 150, 1, 1).data].slice(0, 3))
    }
    if (before !== JSON.stringify(copy) || before !== JSON.stringify(old))
      throw Error('project data changed')
    return out
  })
  assert.deepEqual(seen, [
    [170, 0, 0],
    [0, 170, 0],
    [0, 0, 170],
  ])
  assert.equal(requests, 2)
  grant = false
  await assert.rejects(attempt(), /Logo unavailable/)
  assert.equal(requests, 3)
  assert.deepEqual(errors, [])
  console.log(
    'Bundle scan and synthetic marks passed. Revoked exports refused. Original pages unchanged.',
  )
} finally {
  await browser.close()
}
