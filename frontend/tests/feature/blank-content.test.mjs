import assert from 'node:assert/strict'
import test from 'node:test'
import { blankContent, blankFormats } from '../../src/features/creation/blankContent.ts'
import { importProject } from '../../src/features/projects/model.ts'
import { neutral } from '../../src/features/brand/brand.ts'

test('Each visual gallery starts an editable project without sample copy', () => {
  const format = {create:'portrait',posters:'portrait',quick:'portrait',info:'portrait',diagrams:'landscape',videos:'story'}
  for (const locale of ['en','fr']) {
    for (const kind of Object.keys(blankFormats)) {
      const fresh=blankContent(kind,locale,30)
      assert.equal(fresh.locale,locale)
      if (kind==='posters') assert.equal(fresh.name,locale==='fr'?'Affiche sans titre':'Untitled poster')
      assert.equal(fresh.format,format[kind])
      assert.equal(!!fresh.videoProject,kind==='videos')
      assert.equal(fresh.pages.length,kind==='quick'?3:1)
      assert.equal(new Set(fresh.pages.map(p=>p.id)).size,fresh.pages.length)
      for (const page of fresh.pages) {
        assert.equal(page.logo,'none')
        assert.equal(page.style,12)
        assert.ok(Object.values(page.en).concat(Object.values(page.fr)).every(s=>s===''))
      }
      assert.deepEqual(importProject(JSON.stringify(fresh)).pages,fresh.pages)
    }
  }
})

test('Blank carousels honour the current limit and have independent pages in the workspace brand',()=>{
  const brand={...neutral,name:'Test workshop'}
  const p=blankContent('quick','fr',2,brand)
  assert.equal(p.pages.length,2)
  assert.equal(p.name,'Carrousel sans titre')
  assert.ok(p.pages.every(page=>page.brand?.name===brand.name))
  p.pages[0].fr.title='Première page'
  assert.equal(p.pages[1].fr.title,'')
  assert.equal(blankContent('quick','en',1).pages.length,1)
})
