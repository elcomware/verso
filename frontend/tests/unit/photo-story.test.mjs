import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { photoSamples, reposition, reorder, storyPage } from '../../src/features/video/guide/photoStory.ts'
import { getSceneAccess } from '../../src/features/animation/motionAccess.ts'

const image='data:image/jpeg;base64,'+readFileSync(new URL('../../../assets/builtin/images/studio/arch.jpg',import.meta.url)).toString('base64')
const local={id:'sample',src:image,thumb:'thumbnail only',name:'private-file.jpg',ratio:2,x:.5,y:.5,fit:false,caption:'One step at a time'}
const gentle={duration:4,camera:'gentle',blend:true}

test('Photo scenes round-trip with native captions, editable keys and no file references',()=>{
  const p=createProject()
  p.pages=photoSamples.map(([sample,caption],i)=>storyPage({...local,id:sample,sample,caption},i,gentle,'en'))
  const saved=JSON.stringify(p)
  assert.ok(!saved.includes(local.thumb)&&!saved.includes(local.name))
  const {pages}=importProject(saved)
  assert.equal(pages.length,3)
  for(const [i,page] of pages.entries()){
    assert.equal(page.en.title,photoSamples[i][1])
    assert.equal(page.fr.title,photoSamples[i][2])
    assert.equal(page.layers[0].photo,image)
    assert.equal(page.layers[1].field,'title')
    assert.equal(page.layers[0].libraryItem,'photo.studio-'+photoSamples[i][0])
    assert.equal(page.timing.keys[1].time,page.duration)
    assert.deepEqual(page.timing.keys.map(key=>key.scale),i===1?[108,100]:[100,108])
    assert.equal(!!page.timing.dissolve,!!i)
    assert.ok(getSceneAccess(page.timing).includes('motion.keyframe'))
  }
})

test('A whole photo remains fully in view, still shots omit zoom, and custom captions stay editable',()=>{
  const fit=storyPage({...local,fit:true},0,gentle,'fr')
  assert.equal(fit.layers[0].photoFit,'fit')
  assert.deepEqual(fit.timing.keys,[])
  assert.equal(fit.fr.title,local.caption)
  const still=storyPage({...local,caption:''},1,{duration:2,camera:'still',blend:false},'en')
  assert.equal(still.timing.effect,'Still')
  assert.equal(still.layers.length,1)
  assert.equal(still.timing.dissolve,undefined)
  const bold=storyPage({...local,sample:'arch'},0,{...gentle,camera:'punch'},'en')
  assert.equal(bold.fr.title,local.caption)
  assert.equal(bold.timing.keys.at(-1).scale,116)
})

test('Photo order keeps the selected crop with its original image',()=>{
  const shots=[local,{...local,id:'second',x:.15}]
  const moved=reorder(shots,1,-1)
  assert.equal(moved[0].x,.15)
  assert.equal(shots[0].id,'sample')
  assert.equal(reorder(moved,0,-1),moved)
  assert.deepEqual(reposition(local,1,.25,.7),{x:.25,y:.5})
  assert.deepEqual(reposition(local,1,-4,.7),{x:1,y:.5})
  assert.deepEqual(reposition({...local,ratio:.5},1,0,1),{x:.5,y:0})
  assert.deepEqual(reposition({...local,fit:true},1,.25,.7),{x:.5,y:.5})
})
