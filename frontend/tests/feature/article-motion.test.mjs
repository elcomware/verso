import assert from 'node:assert/strict'
import test from 'node:test'
import { importProject } from '../../src/features/projects/model.ts'
import { motionFromArticle } from '../../src/features/articles/articleMotion.ts'
import { newArticle } from '../../src/features/articles/articlePlan.ts'

test('Video adaptation keeps a separate editable project with no publishing state',()=>{
  const book={
    ...newArticle('UTC','fr','book'), title:'La mer', excerpt:'[Lire](https://example.org)',
    by:'Secret author', site:'https://example.org', receipt:'Receipt code',
    scheduledAt:'2028-01-02T11:00:00Z', status:'queued',
    blocks:[{kind:'image',src:'https://example.org/private.jpg',text:''},
      ...Array.from({length:20},(_,i)=>[
        {kind:'h2',text:'Chapitre '+i},
        {kind:'paragraph',text:'Les vagues '.repeat(20)},
      ]).flat()]
  }
  const snapshot=JSON.stringify(book)
  const serialized=JSON.stringify(motionFromArticle(book))
  const project=importProject(serialized)
  assert.equal(JSON.stringify(book),snapshot)
  assert.notEqual(project.id,book.id)
  assert.equal(project.locale,'fr')
  assert.equal(project.videoProject,true)
  assert.equal(project.format,'story')
  assert.equal(project.pages.length,8)
  assert.equal(project.pages[0].fr.title,'La mer')
  assert.equal(project.pages[0].fr.body,'Lire')
  assert.equal(project.pages[1].fr.title,'Chapitre 0')
  assert.ok(Array.from(project.pages[1].fr.body).length<=115)
  assert.ok(project.pages.every(p=>p.duration===5 && p.layers.some(l=>l.field==='title')))
  assert.doesNotMatch(serialized,/example\.org|Secret author|Receipt code|2028-01-02|queued/)
})
test('A short note gets one scene and can retain an embedded photograph',()=>{
  const photo='data:image/jpeg;base64,/9j/2Q=='
  const source={...newArticle('UTC','en'),title:'Test',blocks:[
    {kind:'paragraph',text:'A note'},
    {kind:'image',text:'',src:photo}
  ]}
  const project=importProject(JSON.stringify(motionFromArticle(source)))
  assert.equal(project.pages.length,1)
  assert.equal(project.pages[0].en.body,'A note')
  assert.equal(project.pages[0].layers.find(l=>l.kind==='image').photo,photo)
  assert.notEqual(motionFromArticle(source).id,project.id)
})
