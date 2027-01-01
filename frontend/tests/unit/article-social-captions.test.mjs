import test from 'node:test'
import assert from 'node:assert/strict'
import {validEditorial,validArticleCaptions,writeArticleCaption,newArticle,articleFile,readArticleFile} from '../../src/features/articles/articlePlan.ts'
import {channels} from '../../src/features/publishing/copy.ts'

test('private article social caption maps have exact network IDs, bounded Unicode text and no invalid controls',()=>{
  assert.ok(validArticleCaptions(Object.fromEntries(channels.map(c=>[c.id,'']))))
  assert.ok(validEditorial({socialCaptions:{linkedin:'é'.repeat(4000),instagram:'',threads:'Line one\nLine two'}}))
  for(const invalid of [{},{unknown:'text'},{LinkedIn:'text'},{linkedin:5},{linkedin:null},{linkedin:'é'.repeat(4001)},{linkedin:'bad\x01'},null,[]])
    assert.equal(validEditorial({socialCaptions:invalid}),false)
})
test('network drafts remain separate from excerpt, preserve other metadata and omit reset keys',()=>{
  const a=newArticle('UTC','fr','article')
  a.title='Titre';a.excerpt='Extrait public';a.blocks[0].text='Article'
  a.editorial=writeArticleCaption({notes:'Private note'},'linkedin','Légende privée')
  a.editorial=writeArticleCaption(a.editorial,'instagram','')
  assert.deepEqual(a.editorial,{notes:'Private note',socialCaptions:{linkedin:'Légende privée',instagram:''}})
  const restored=readArticleFile(articleFile(a))
  assert.deepEqual(restored.editorial,a.editorial)
  assert.equal(restored.excerpt,a.excerpt)
  assert.equal(restored.editorial.socialCaptions.instagram,'')
  assert.equal(restored.editorial.socialCaptions.threads??restored.excerpt,a.excerpt)
  const reset=writeArticleCaption(a.editorial,'instagram')
  assert.deepEqual(reset.socialCaptions,{linkedin:'Légende privée'})
  assert.deepEqual(writeArticleCaption(reset,'linkedin'),{notes:'Private note'})
  assert.equal(writeArticleCaption({socialCaptions:{linkedin:'Only caption'}},'linkedin'),undefined)
  assert.throws(()=>articleFile({...newArticle('UTC','en','book'),editorial:{socialCaptions:{linkedin:'No book migration'}}}),/Invalid document/)
})
