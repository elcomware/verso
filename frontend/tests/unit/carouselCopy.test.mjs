import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guides } from '../../src/features/packs/carousels/guides.ts'
import { slideCopy } from '../../src/features/composition/carouselCopy.ts'
import { elements } from '../../src/features/layers/elements/catalog.ts'

test('each pack has a five-panel script with matching artwork in both languages', () => {
  const catalog=new Map(elements.map(item=>[item.id,item]))
  for(const name of Object.keys(guides)) {
    const icons=new Set()
    const titles=[new Set(), new Set()]
    for(let i=0;i<5;i++){
      const en=slideCopy(name,i,0), fr=slideCopy(name,i,1)
      assert.equal(catalog.get(en.scene)?.category,'Illustrations',name)
      assert.equal(en.scene,fr.scene)
      assert.equal(en.icon,fr.icon)
      assert.ok(catalog.has(en.icon),name)
      if(i)icons.add(en.icon)
      for(const [lang,slide] of [en,fr].entries()){
        titles[lang].add(slide.title)
        assert.ok(slide.title.trim() && slide.body.trim() && slide.caption.startsWith(slide.title),name)
        assert.ok(slide.alt.includes(slide.body))
        assert.doesNotMatch(slide.body,/lorem|placeholder|undefined/i)
      }
      assert.notEqual(en.body,fr.body)
    }
    assert.equal(icons.size,4,name)
    assert.deepEqual(titles.map(t=>t.size),[5,5],name)
  }
})

test('the dashboard example follows a late order through the final decision', () => {
  const en=[1,2,3,4].map(i=>slideCopy('Product pulse',i,0).body)
  assert.match(en[0],/late orders/)
  assert.match(en[1],/promised date/)
  assert.match(en[2],/Monday/)
  assert.match(en[3],/customer/)
})
