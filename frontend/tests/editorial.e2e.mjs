import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
const out = process.env.STUDIO_RESULTS || 'test-results/editorial'
await mkdir(out, { recursive: true })
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const bundle = await build({
  stdin: {
    contents: `
export * from './src/pro/EditorialData'
export * from './src/render'
export * from './src/scene'
export * from './src/model'
import {createRoot} from 'react-dom/client'
import {EditorialLayouts} from './src/pro/EditorialLayouts'
import React from 'react'
export function mount(){
 const root=createRoot(document.body.appendChild(document.createElement('main')))
 root.render(<EditorialLayouts locale="en" format="portrait" term="" apply={p=>window.chosen=p}/>)
}`,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  format: 'iife',
  globalName: 'ed',
  bundle: true,
  jsx: 'automatic',
  loader: { '.jpg': 'dataurl' },
  write: false,
  outdir: './fixtures',
})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 806 } })
  await page.goto(url + '/#canvas')
  for (const ext of ['js', 'css'])
    await page.route(url + '/ed.' + ext, (r) =>
      r.fulfill({
        contentType: ext === 'js' ? 'text/javascript' : 'text/css',
        body: bundle.outputFiles.find((f) => f.path.endsWith(ext)).text,
      }),
    )
  await page.addScriptTag({ url: url + '/ed.js' })
  await page.addStyleTag({ url: url + '/ed.css' })
  const report = await page.evaluate(async () => {
    const {
      campaigns,
      editorialPage,
      reflowEditorial,
      editorialMatches,
      editorialNotice,
      paint,
      fonts,
      compose,
      formats,
      createProject,
      importProject,
    } = window.ed
    await fonts
    const cv = document.createElement('canvas'),
      sheet = document.createElement('canvas')
    sheet.width = 1000
    sheet.height = 1260
    const ctx = sheet.getContext('2d')
    const issues = []
    let total = 0
    for (const [i, c] of campaigns.entries())
      for (const light of [true, false])
        for (const f of Object.keys(formats)) {
          const p = editorialPage(c, f, light)
          const other = f === 'portrait' ? 'wide' : 'portrait'
          const source = editorialPage(c, other, light)
          const resized = reflowEditorial(source,other,f)
          if (JSON.stringify(p.layers)!==JSON.stringify(resized.layers)) issues.push('format '+c.id+'/'+f)
          source.fr.title='Exemple'
          source.layers.find(l=>l.field==='title').x=.171
          source.layers.push({id:'user-box',kind:'box',ink:'#ebeaf2'})
          const custom = reflowEditorial(source,other,f)
          if (custom.fr.title!=='Exemple'||custom.layers.find(l=>l.field==='title')?.x!==.171||
            !custom.layers.some(l=>l.id==='user-box')) issues.push('custom reflow '+c.id+'/'+f)
          importProject(JSON.stringify({...createProject(),format:f,pages:[custom]}))
          importProject(JSON.stringify({ ...createProject(), format: f, pages: [p] }))
          for (const l of ['en', 'fr']) {
            if (
              !p[l].caption ||
              !p[l].alt ||
              !p[l].footer ||
              !p[l].title ||
              !p[l].body ||
              Boolean(editorialNotice(p, l)) !== Boolean(c.review)
            )
              issues.push('copy')
            const sc = compose(p, f, l)
            const tag = [c.id, f, l].join('/')
            if (sc.overflow) issues.push(tag + ' overflow')
            const texts = sc.items.filter((it) => it.l.kind === 'text')
            for (const a of texts)
              for (const b of sc.items)
                if (
                  a !== b &&
                  b.l.kind !== 'box' &&
                  a.x < b.x + b.w - 1 &&
                  a.x + a.w > b.x + 1 &&
                  a.y < b.y + b.h - 1 &&
                  a.y + a.h > b.y + 1
                )
                  issues.push(tag + ' ' + a.l.id + ' vs ' + b.l.id)
            await paint(cv, p, f, l, 0.22)
            if (f === 'portrait' && l === (light ? 'en' : 'fr'))
              ctx.drawImage(cv, (i % 4) * 250, (Math.floor(i / 4) + (light ? 0 : 2)) * 315, 244, 305)
            total++
          }
        }
    if (editorialMatches('founder notes').length !== 2 || editorialMatches('photography').length !== 5)
      issues.push('search')
    const doc = { ...createProject(), pages: campaigns.map((c) => editorialPage(c, 'portrait', true)) }
    const path = '/api/projects/' + doc.id
    const workspace = (await fetch('/api/billing')).headers.get('X-Studio-Workspace')
    const headers = { 'Content-Type': 'application/json' }
    if (workspace) headers['X-Studio-Workspace'] = workspace
    const saved = await fetch(path, { method: 'PUT', headers, body: JSON.stringify(doc) })
    if (!saved.ok) issues.push('save ' + saved.status + ' ' + (await saved.text()).slice(0, 140))
    else {
      const loaded = await (await fetch(path, { headers })).json()
      if (
        loaded.pages.length !== 8 ||
        loaded.pages.some(
          (g, i) =>
            g.fr.caption !== doc.pages[i].fr.caption ||
            g.en.alt !== doc.pages[i].en.alt ||
            g.edition !== doc.pages[i].edition,
        )
      )
        issues.push('reload')
    }
    return { issues: [...new Set(issues)], total, sheet: sheet.toDataURL('image/jpeg', 0.95) }
  })
  console.log(report.total, report.issues)
  await writeFile(out + '/proof.jpg', Buffer.from(report.sheet.split(',')[1], 'base64'))
  await page.evaluate(() => {
    document.body.replaceChildren()
    window.ed.mount()
  })
  const set = page.locator('.editorial-set')
  await set.waitFor()
  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await set.evaluate((s) => s.scrollWidth <= s.clientWidth + 1))
  }
  await set.getByRole('button', { name: 'Dark' }).click()
  await set.getByRole('button', { name: /Use Find the horizon/ }).click()
  assert.equal(await page.evaluate(() => window.chosen.light), false)
  assert.equal(report.total, 224)
  assert.deepEqual(report.issues, [])
} finally {
  await browser.close()
}
