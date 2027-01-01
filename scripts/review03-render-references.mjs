// Render the owner's locally supplied approved frames; never make app captures here.
// Usage: node scripts/review03-render-references.mjs 04 06 11.03
// No arguments renders all 228 frame pairs. Output is ignored, never committed.
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(root, 'frontend/package.json'))
const { chromium } = require('playwright')
const design = path.join(root, '.local/design/review-03')
const out = path.join(root, '.local/design/evidence')
const screens = JSON.parse(await fs.readFile(path.join(design, 'screens.json'), 'utf8'))
assert.equal(screens.length, 228)
const selectors = process.argv.slice(2)
const wanted = screens.filter(s => !selectors.length || selectors.some(key => s.ref === key || s.ref.startsWith(key+'.') || s.id === key))
assert.ok(wanted.length, 'No matching approved screen references')
await fs.mkdir(out, { recursive:true })
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined,headless:true,args:['--no-sandbox']})
const manifest = []
try {
  for (const screen of wanted) {
    assert.match(screen.id,/^[a-zA-Z0-9_-]+$/)
    const context = await browser.newContext({viewport:{width:screen.w,height:screen.h},deviceScaleFactor:screen.scale})
    try {
      const page = await context.newPage()
      await page.route('**/*', r => /^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort())
      for (const theme of ['light','dark']) {
        await page.goto(pathToFileURL(path.join(design,'Reference','frames',`${screen.id}-${theme}.html`)).href,{waitUntil:'load'})
        await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].map(img=>img.decode()))})
        const file = `${screen.id}-${theme}-ref.png`
        const bytes = await page.screenshot({path:path.join(out,file),animations:'disabled'})
        assert.equal(bytes.readUInt32BE(16), screen.w*screen.scale)
        assert.equal(bytes.readUInt32BE(20), screen.h*screen.scale)
        manifest.push([screen.ref,screen.id,theme,bytes.readUInt32BE(16),bytes.readUInt32BE(20),createHash('sha256').update(bytes).digest('hex'),file].join('\t'))
        console.log(screen.ref, screen.id, theme)
      }
    } finally { await context.close() }
  }
} finally { await browser.close() }
await fs.writeFile(path.join(out,`manifest-${selectors.length?selectors.join('-'):'all'}.tsv`),'ref\tstate\ttheme\twidth\theight\tsha256\tfile\n'+manifest.join('\n')+'\n')
