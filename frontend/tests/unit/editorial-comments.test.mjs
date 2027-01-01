import test from 'node:test'
import assert from 'node:assert/strict'
import {validEditorial,newArticle,articleFile,readArticleFile} from '../../src/features/articles/articlePlan.ts'
const comment={id:'comment-1',blockId:'passage-1',revision:0,created:1770000000000,anchor:'First passage',text:'Verify this claim.',state:'open'}
test('editorial comments have bounded stable anchors and unique IDs',()=>{
  assert.ok(validEditorial({comments:[comment]}))
  for(const invalid of [{...comment,id:'../secret'},{...comment,blockId:''},{...comment,text:' '},{...comment,revision:-1},{...comment,created:0},{...comment,state:'done'},{...comment,anchor:'a'.repeat(161)}])
    assert.equal(validEditorial({comments:[invalid]}),false)
  assert.equal(validEditorial({comments:[comment,comment]}),false)
})

test('editable portable article retains comments and their block IDs, including orphan anchors',()=>{
  const draft=newArticle('UTC','en','article')
  draft.title='A draft'
  draft.blocks[0].text='First passage'
  draft.editorial={comments:[{...comment,blockId:draft.blocks[0].id},{...comment,id:'orphan',blockId:'removed',state:'resolved'}]}
  const restored=readArticleFile(articleFile(draft))
  assert.notEqual(restored.blocks[0].id,draft.blocks[0].id)
  assert.deepEqual(restored.editorial.comments,[{...draft.editorial.comments[0],blockId:restored.blocks[0].id},draft.editorial.comments[1]])
  const ambiguous=JSON.parse(articleFile(draft));ambiguous.blocks.push(ambiguous.blocks[0]);assert.throws(()=>readArticleFile(JSON.stringify(ambiguous)),/Ambiguous comment anchor/)
})
