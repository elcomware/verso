import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assessPreview,checkPreview} from '../../src/features/video/performance/check.ts'

test('only animation modes need a test and a slow sample never blocks editing',()=>{
  assert.equal(assessPreview('edit',undefined,24),'idle')
  assert.equal(assessPreview('3d',undefined,24),'checking')
  const sample={kind:'timed',ms:35,width:512,height:288}
  assert.equal(assessPreview('3d',sample,24),'ready')
  assert.equal(assessPreview('3d',sample,30),'slow')
  assert.equal(assessPreview('doodle',{...sample,ms:1000},24),'slow')
  assert.equal(assessPreview('animate',{kind:'unknown'},24),'unknown')
})

function environment(t,ctx) {
  const canvas={getContext:kind=>kind==='2d'?ctx:null}
  const fake={
    document:{createElement:()=>canvas},
    requestAnimationFrame:run=>setTimeout(run,0),
    cancelAnimationFrame:clearTimeout,
  }
  for(const [key,value] of Object.entries(fake)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key])
  }
  return canvas
}

test('a working stage needs no device metadata or separate WebGL probe',async t=>{
  const ctx={getImageData(){}}
  const canvas=environment(t,ctx)
  let frames=0
  const result=await checkPreview('3d',new AbortController().signal,async()=>c=>{
    assert.equal(c,ctx)
    frames++
  })
  assert.equal(result.kind,'timed')
  assert.ok(frames>=2&&frames<=4)
  assert.equal(canvas.width,0)
  assert.equal(canvas.height,0)
})

test('a missing drawing context reports the minimum requirement',async t=>{
  environment(t,null)
  const sample=await checkPreview('animate',new AbortController().signal)
  assert.equal(assessPreview('animate',sample,24),'unavailable')
})

test('blocked pixel reads are inconclusive, not a hard failure',async t=>{
  environment(t,{getImageData(){throw Error('Readback disabled')}})
  const sample=await checkPreview('3d',new AbortController().signal,async()=>()=>{})
  assert.equal(assessPreview('3d',sample,24),'unknown')
})

test('switching modes cancels queued checks and releases their canvas',async t=>{
  const canvas=environment(t,{})
  const stop=new AbortController()
  let started=false
  const result=checkPreview('3d',stop.signal,async()=>{started=true;return ()=>{}})
  stop.abort()
  await result
  assert.equal(started,false)
  assert.equal(canvas.width,0)
})
