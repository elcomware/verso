// Check every generator pack and layout using real canvas pixels, including
// bilingual labels, portable import and category-specific editable artwork.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { loadComposition } from '../helpers/composition.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage()
  await loadComposition(page, url)
  const proof = await page.evaluate(async () => {
    const surface = document.createElement('canvas')
    let total = 0
    const issues = []
    for (const item of art.packs) {
      for (const style of ['editorial','vintage','modern','bold']) {
        for (let slot = 0; slot < 4; slot++) {
          const key = [item.name,style,slot].join('/')
          const input = { kind:'poster', item, style, locale:'en' }
          const option = art.propose(input, 0, slot)
          if (!option) {
            issues.push(key + ' missing')
            continue
          }
          const project = art.importProject(JSON.stringify(option.project))
          const [poster] = project.pages
          const artIds = poster.layers.filter(l => l.kind === 'element').map(l => l.elementId)
          if (!artIds.length || poster.picture || poster.layers.some(l => l.photo || l.locked) ||
              project.contentType !== 'poster' || poster.fill !== option.r.paper) issues.push(key + ' editable art')
          if (item.name === 'Field report' && !artIds.includes(191)) issues.push(key + ' missing botanical detail')
          if (item.name === 'Product pulse' && !artIds.includes(195)) issues.push(key + ' missing chart')
          for (const lang of ['en','fr']) {
            const scene = art.compose(poster, project.format, lang)
            const copy = scene.items.filter(t => t.l.kind === 'text')
            if (scene.overflow || !poster[lang].caption || !poster[lang].alt) issues.push(key + ' copy')
            for (const [i, row] of copy.entries()) {
              if (row.size < 23 || !row.raw) issues.push(key + ' small/missing ' + row.l.id)
              for (const other of copy.slice(i + 1)) {
                if (row.x < other.x + other.w && row.y < other.y + other.h &&
                    row.x + row.w > other.x && row.y + row.h > other.y)
                  issues.push(key + ' collision ' + row.l.id + '/' + other.l.id)
              }
            }
            await art.paint(surface, poster, project.format, lang, 1, 0, '', true)
            const measured = art.measureCopy(surface, scene)
            if (measured.length !== copy.length) issues.push(key + ' unmeasured')
            for (const m of measured) if (m.ratio < m.goal) issues.push(key + ' contrast ' + m.id)
            total++
          }
        }
      }
    }
    return { issues, total, packs:art.packs.length }
  })
  assert.deepEqual(proof.issues, [])
  assert.ok(proof.packs >= 15)
  assert.equal(proof.total, proof.packs * 4 * 4 * 2)
  console.log(proof.total, 'bilingual poster layouts passed editable art, import, fit and contrast checks.')
} finally {
  await browser.close()
}
