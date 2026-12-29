import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stageMonitorScale,stagePlaybackBudget} from '../../src/features/video/stage3d/preview.ts'

test('3D monitor follows panel width, aspect and density, within the original preview cap',()=>{
  const landscape=(width,dpr=1)=>stageMonitorScale(1920,1080,width,dpr)*1080
  assert.equal(landscape(768),432)
  assert.equal(landscape(768,2),864)
  assert.equal(landscape(1680,2),900)
  assert.equal(landscape(220),216)
  assert.equal(landscape(0),360)
  assert.equal(stageMonitorScale(1080,1920,360,1)*1920,640)
  assert.equal(stageMonitorScale(400,160,1000,2),1)
})
test('only the playing stage drops detail under load and quickly restores the paused image',()=>{
  const budget=stagePlaybackBudget()
  const height=(play=true)=>Math.round(1080*budget.scale(1080,432/1080,play))
  let t=100
  function sample(ms,gap=ms){budget.sample(t,t+ms,24,height());t+=gap}
  sample(150)
  sample(10,42)
  sample(10,42)
  assert.equal(height(),432)
  for(let i=0;i<18;i++)sample(103)
  assert.equal(height(),216)
  assert.equal(height(false),432)
  assert.equal(height(),216)
  for(let i=0;i<50;i++)sample(5,42)
  assert.equal(height(),270)
  assert.equal(height(false),432)
})
test('late presentation reduces quality even if submitting commands is fast',()=>{
  const budget=stagePlaybackBudget()
  for(let i=1;i<8;i++)budget.sample(i*100,i*100+2,30,Math.round(budget.scale(1080,1,true)*1080))
  assert.equal(Math.round(budget.scale(1080,1,true)*1080),315)
  assert.equal(budget.scale(1080,1,false),1)
  assert.equal(stagePlaybackBudget().scale(1080,1,true),.5)
})

test('flat playback recovers on faster devices, limits downscaling for fine text, and never affects stills or 3D',()=>{
  const flat=stagePlaybackBudget(3), stage=stagePlaybackBudget()
  const height=()=>Math.round(flat.scale(1920,900/1920,true)*1920)
  let t=0
  function tick(cost){
    t+=Math.max(1000/30,cost)
    flat.sample(t,t+cost,30,height())
  }
  assert.equal(height(),540)
  for(let i=0;i<106;i++)tick(5)
  assert.equal(height(),900)
  for(let i=0;i<12;i++)tick(47)
  assert.equal(height(),405)
  assert.equal(flat.scale(1920,900/1920,false),900/1920)
  assert.equal(stage.scale(1920,1,true),540/1920)
  for(let i=0;i<160;i++)tick(5)
  assert.equal(height(),900)
})
