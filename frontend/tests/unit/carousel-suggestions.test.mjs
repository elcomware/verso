import test from 'node:test'
import assert from 'node:assert/strict'
import { styles, topics } from '../../src/features/creative/ideaTopics.ts'
import { families, storyText, suggestion, withStoryText } from '../../src/features/composition/carouselSuggestions.ts'

const slots=[0,1,2,3]
test('mixed proposals keep the illustrated first set and show all 24 new compositions over eight more batches',()=>{
  for (const style of Object.keys(styles)){
    const seen=new Set()
    for(const slot of slots)assert.equal(suggestion('mix',style,slot,0),undefined)
    for(let edition=1;edition<=8;edition++){
      const batch=slots.map(slot=>suggestion('mix',style,slot,edition))
      assert.equal(batch[1],undefined)
      assert.equal(new Set(batch.filter(Boolean).map(x=>x.key)).size,3)
      for(const {key,variant} of batch.filter(Boolean))seen.add(key+'-'+variant)
      for(const slot of slots)assert.equal(suggestion('illustrated',style,slot,edition),undefined)
    }
    assert.equal(seen.size,24)
    for(const family of families)for(const slot of slots){
      assert.deepEqual(suggestion(family,style,slot,8),{key:family,variant:slot})
      assert.ok(seen.has(family+'-'+slot))
    }
  }
})
test('editing the cover, steps and closing retains both languages, symbols and the source topic',()=>{
  for(const original of Object.values(topics)){
    const before=structuredClone(original),copy=storyText(original,'en')
    assert.equal(copy.slides.length,5)
    copy.label='My notes'
    copy.slides[0].title='A new title'
    copy.slides[2].body='Try two new colours.'
    copy.slides[4].title='Save these ideas'
    const edited=withStoryText(original,'en',copy)
    assert.deepEqual(storyText(edited,'en'),copy)
    assert.deepEqual(storyText(edited,'fr'),storyText(original,'fr'))
    assert.deepEqual(edited.steps.map(s=>s.symbol),original.steps.map(s=>s.symbol))
    const fr=storyText(edited,'fr')
    fr.slides[0].title='Atelier du jeudi'
    const bilingual=withStoryText(edited,'fr',fr)
    assert.deepEqual(storyText(bilingual,'fr'),fr)
    assert.deepEqual(storyText(bilingual,'en'),copy)
    assert.deepEqual(original,before)
  }
})
