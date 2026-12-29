import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject, clonePage } from '../../src/features/projects/model.ts'
import { plans,videoSceneLimit,pageLimit } from '../../src/features/plans/plans.ts'
import { captionFile, parseCaptions } from '../../src/features/animation/captions.ts'

test('Video scene allowances are independent of the design page limit',()=>{
  assert.deepEqual(plans.map(p=>videoSceneLimit(p)),[5,20,20,150])
  assert.deepEqual(plans.map(p=>pageLimit(p)),[5,20,20,20])
  assert.equal(videoSceneLimit('Ultimate',{ultimate:{pages:20}}),150)
  assert.equal(videoSceneLimit('Mini',{mini:{pages:8}}),8)
  assert.equal(videoSceneLimit('Ultimate',{ultimate:{'video.scenes':47}}),47)
  assert.equal(videoSceneLimit('Free',{free:{'video.scenes':0}}),0)
})

test('150 scenes, 20 minutes and late captions round trip without allowing 150 design pages',()=>{
  const doc=createProject()
  const original=doc.pages[0]
  doc.pages=Array.from({length:150},()=>({...clonePage(original),duration:8}))
  const restore=()=>importProject(JSON.stringify(doc))
  assert.throws(restore)
  doc.contentType='video'
  doc.captions={burn:true,cues:[{start:1199500,end:1200000,text:'Last frame'}]}
  assert.deepEqual(restore().pages,doc.pages)
  assert.deepEqual(parseCaptions(captionFile(restore().captions.cues,'srt')),doc.captions.cues)
  doc.videoProject=true
  doc.contentType='poster'
  assert.deepEqual(restore().captions,doc.captions)
  doc.captions.cues[0].end++
  assert.throws(restore)
  doc.captions.cues[0].end--
  doc.pages[0].duration++
  assert.throws(restore)
  doc.pages[0].duration=1
  doc.pages.push({...clonePage(original),duration:1})
  assert.throws(restore)
})

test('Extending a legacy timeline respects the subscription and exact runtime boundary',async()=>{
  const {extendVideo}=await import('../../src/features/video/timelineSafety.ts')
  const doc=createProject()
  assert.equal(extendVideo(doc,301,20),null)
  assert.equal(extendVideo(doc,1200.01,150),null)
  const full=extendVideo(doc,1200,150)
  assert.equal(full.pages.length,80)
  assert.equal(full.videoProject,true)
  assert.equal(full.pages.reduce((n,p)=>n+p.duration,0),1200)
  assert.equal(importProject(JSON.stringify(full)).pages.length,80)
})
