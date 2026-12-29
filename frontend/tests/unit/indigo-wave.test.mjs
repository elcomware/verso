import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {neutral,contrast} from '../../src/features/brand/brand.ts'
import {templateColours} from '../../src/features/brand/templatePalette.ts'
import {photoFrame,photoScale} from '../../src/features/canvas/geometry.ts'
import {importProject,createProject} from '../../src/features/projects/model.ts'
import {pageForSize} from '../../src/features/projects/copyVariants.ts'
import {timeline,sample} from '../../src/features/animation/engine.ts'
import {drawGroup,orderedGroup} from '../../src/features/animation/groupDrawing.ts'

function project(){
  const pages=JSON.parse(readFileSync(new URL('../../src/features/creative/assets/indigo.json',import.meta.url)))
  for (const p of pages)for(const l of p.layers){
    l.libraryPack='Violet Grid'
    l.id+='__0123456789abcdef'
    if(l.photo)l.photo='data:image/jpeg;base64,AA=='
  }
  return importProject(JSON.stringify({...createProject(),format:'square',contentType:'carousel',pages}))
}
const role=(p,key)=>p.layers.find(l=>l.id.split('__')[0].slice(4)===key)

test('Indigo Wave crops meet at the same source pixel for square, tall and wide replacement photos',()=>{
  const {pages}=project()
  const [a,b]=pages.slice(2,4).map(p=>role(p,'portrait'))
  assert.equal(a.mask,'leftHalf')
  assert.equal(b.mask,'rightHalf')
  assert.equal(a.x+a.w,1)
  assert.equal(b.x,0)
  assert.deepEqual([a.y,a.w,a.h],[b.y,b.w,b.h])
  assert.ok(Math.abs(2*a.w-a.h)<1e-7)
  for(const img of [{width:1254,height:1254},{width:1800,height:750},{width:540,height:810}]){
    const [end,start]=[a,b].map(l=>{
      const item={l,w:l.w*1080,h:l.h*1080}
      const frame=photoFrame(item),scale=photoScale(item,img)
      return (img.width-frame.width/scale)*l.cropX+(frame.x+(l===a?item.w:0))/scale
    })
    assert.equal(end,start)
    assert.ok(Math.abs(start-img.width/2)<1e-6)
  }
})

test('Indigo Wave preserves personal edits, size overrides, type and originals across two palettes',()=>{
  const doc=project(),pg=doc.pages[0]
  pg.copyOverrides={story:{fr:{title:{value:'Un titre plus long pour la version verticale'}}}}
  role(pg,'heading').ink='#12abcd'
  const snapshot=structuredClone(doc)
  let current=doc
  for(const kit of [{...neutral,ink:'#152932',paper:'#f8f4e9',accent:'#ef5e31'},
    {...neutral,ink:'#fff7ee',paper:'#2a213f',accent:'#0b7464'}]){
    current=templateColours(current,kit)
    assert.deepEqual(templateColours(current,kit),current)
    assert.equal(role(current.pages[0],'heading').ink,'#12abcd')
    assert.equal(pageForSize(current.pages[0],'story').fr.title,'Un titre plus long pour la version verticale')
    for(const [i,p] of current.pages.entries()){
      assert.equal(p.fill,kit.ink)
      assert.equal(role(p,'rim').ink,kit.accent)
      assert.ok(contrast(role(p,'cta-words').ink,role(p,'cta-pill').ink)>=4.5)
      assert.ok(contrast(role(p,'body').ink,p.fill)>=4.5)
      assert.deepEqual(p.layers.map(l=>[l.face,l.photo]),doc.pages[i].layers.map(l=>[l.face,l.photo]))
      assert.deepEqual(p.fr,doc.pages[i].fr)
    }
  }
  assert.deepEqual(doc,snapshot)
})

test('the nested orbit and a separate headline can be animated, saved and scrubbed independently',()=>{
  const doc=project(),p=doc.pages[0],group=role(p,'rim').folderId
  const layers=drawGroup(p,group,'en',1400).map(l=>l.field==='title'?{...l,motion:{interactionType:'rise',startTime:1800,drawDuration:600}}:l)
  const saved=importProject(JSON.stringify({...doc,pages:[{...p,layers}]})).pages[0]
  const clips=timeline(saved),title=role(saved,'heading')
  assert.ok(orderedGroup(saved.layers.filter(l=>l.folderId===group)))
  assert.equal(clips.size,3)
  assert.deepEqual([2100,2400,1800].map(t=>sample(clips.get(title.id),title.motion,t).draw),[.5,1,0])
  assert.ok(p.layers.every(l=>!l.motion))
})
