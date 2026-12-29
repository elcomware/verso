import test from 'node:test'
import assert from 'node:assert/strict'
import {cameraView,timeline,presenterConflict,objectFrame} from '../../src/features/animation/engine.ts'
import {cutLayers,layersAt} from '../../src/features/animation/timing.ts'
const layer=(id,motion)=>({id,kind:'box',motion})
const page=(...layers)=>({duration:6,id:'second',layers})
const sample=(p,t,doc)=>layersAt(p,t,doc).layers.map(l=>l[objectFrame])

test('after previous uses complete drawing, fill and hold, then an independent exit',()=>{
  const p=page(layer('shape',{startTime:200,drawDuration:1000,fillMode:'fade_in',fillDelay:200,fillDuration:800,
    pauseAfter:100,exitEffect:'fade_out',exitDuration:400}),layer('next',{afterPrevious:true,interactionType:'rise'}))
  const before=JSON.stringify(p)
  assert.equal(sample(p,.1)[0].visible,false)
  assert.equal(sample(p,.7)[0].draw,.5)
  assert.equal(sample(p,1.3)[0].fill,0)
  assert.equal(sample(p,1.8)[0].fill,.5)
  assert.equal(sample(p,2.5)[0].out,.5)
  assert.equal(sample(p,2.5)[1].start,2300)
  assert.equal(sample(p,2.7)[0].visible,false)
  assert.equal(JSON.stringify(p),before)
})
test('voiceover cue follows the active transcript in absolute film time, even when not burnt in',()=>{
  const p=page(layer('voice',{voiceoverAnchorId:1,startTime:800}))
  const doc={pages:[{id:'first',duration:2.5},p],locale:'en',captions:{burn:false,cues:[{start:2840}]}}
  assert.equal(sample(p,1,doc)[0].start,340)
  doc.captions.cues[0].start=3620
  assert.equal(sample(p,1,doc)[0].visible,false)
  doc.locale='fr'
  assert.equal(sample(p,1,doc)[0].missingCue,true)
  assert.equal(sample(p,1,doc)[0].start,800)
})
test('scene cuts and backward seeks preserve stroke phase and proportional easing',()=>{
  const p=page(layer('a',{drawDuration:4000,easingCurve:'easeInOutQuad'}),layer('b',{afterPrevious:true}))
  const right={...p,duration:4,layers:cutLayers(p.layers,1/3,1,2000)}
  assert.equal(sample(p,1)[0].draw,.125)
  for(const time of [3.2,.7,1,0,3.2]){
    const a=sample(p,time+2),b=sample(right,time)
    for(let i=0;i<2;i++)assert.equal(a[i].draw,b[i].draw)
  }
})
test('camera pans within the board, frames rotated artwork and returns home',()=>{
  const p=page(layer('a',{cameraAction:'pan_to_object'}),layer('b',{startTime:1000,cameraAction:'zoom_to_fit',cameraPadding:0}),
    layer('c',{startTime:2000,cameraAction:'zoom_out_scene'}))
  p.layers[1].angle=90
  const view=t=>cameraView(layersAt(p,t).layers.map(l=>({l,x:50,y:30,w:200,h:100})),1000,800)
  assert.ok(view(.8).x<500)
  assert.equal(view(1.8).zoom,4)
  assert.deepEqual(view(3),{x:500,y:400,zoom:1})
  assert.deepEqual(view(1.3),view(1.3))
})
test('warn on presenter collisions without shifting narration, ignore invisible layers and honour windows',()=>{
  const p=page(layer('one',{presenterEnabled:true}),layer('two',{presenterEnabled:true,startTime:300}))
  assert.equal(presenterConflict(p,timeline(p),'one').id,'two')
  assert.equal(timeline(p).get('two').start,300)
  p.layers[0].window={start:0,end:.05}
  assert.equal(presenterConflict(p,timeline(p),'one'),undefined)
  p.layers[1].hidden=true
  assert.equal(timeline(p).size,1)
})
