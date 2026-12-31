import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {moonFilm,doodleStarter} from '../../src/features/creative/explainers.ts'
import {moonIds} from '../../src/features/layers/elements/elementPalette.ts'
import {motionIssues} from '../../src/features/animation/fitMotion.ts'
import {importProject} from '../../src/features/projects/model.ts'
import {audioIssues,extendVideo} from '../../src/features/video/timelineSafety.ts'
import {audioAssets} from '../../tooling/audioAssets.mjs'

const source=file=>readFileSync(new URL('../../../assets/builtin/audio/moon/'+file,import.meta.url))
const subtitle=readFileSync(new URL('../../../assets/builtin/videos/moon/en.srt',import.meta.url)).toString()
const fromCopy=doc=>importProject(JSON.stringify(doc))
test('Both language variants are editable and all 13 drawings resolve through the shared library',()=>{
  for(const language of ['en','fr']){
    const p=fromCopy(moonFilm(language,subtitle))
    assert.equal(p.pages.length,12)
    assert.equal(p.pages.reduce((s,page)=>s+page.duration,0),180)
    assert.equal(p.captions.cues.length,50)
    assert.ok(p.captions.cues.at(-1).end<180000)
    assert.deepEqual(motionIssues(p),[])
    const layers=p.pages.flatMap(page=>page.layers)
    assert.equal(new Set(layers.map(l=>l.id)).size,layers.length)
    assert.deepEqual(new Set(layers.filter(l=>l.kind==='element').map(l=>l.elementId)),new Set(Object.values(moonIds)))
    assert.ok(layers.every(l=>l.motion&&!l.src&&!l.motion.paths))
    const starter=fromCopy(doodleStarter(language))
    assert.equal(starter.pages.length,1)
    assert.deepEqual(motionIssues(starter),[])
    assert.equal(starter.pages[0].duration,9)
    assert.ok(starter.pages[0].layers.find(l=>l.motion.writeMode))
    const other=moonFilm(language,subtitle)
    assert.notEqual(other.id,p.id)
    assert.notEqual(other.pages[0].id,p.pages[0].id)
  }
})
test('Doodle and Moon use one right-handed presenter for drawing and writing in both languages',()=>{
  for(const language of ['en','fr']){
    for(const film of [doodleStarter(language),moonFilm(language,subtitle)]){
      const cues=fromCopy(film).pages.flatMap(page=>page.layers.map(l=>l.motion)).filter(m=>m?.presenterEnabled)
      assert.ok(cues.some(m=>m.writeMode)&&cues.some(m=>!m.writeMode))
      for(const m of cues){
        const placing=['hand_slide_in','hand_place'].includes(m.interactionType)
        assert.equal(m.handAssetId,placing?'hand':'marker')
        assert.equal(m.handSide,'right')
        assert.equal(m.skinTone,'medium')
        assert.equal(m.handSize,82)
        assert.equal(m.shortCuff,true)
      }
    }
  }
})

test('Audio checks cover offset, trims, out of range, silent and simultaneous recordings',()=>{
  const voice={start:0,duration:6,gain:.9,muted:false,trimStart:0,trimEnd:0}
  const soundtrack={...voice,duration:9,start:2,trimStart:1,trimEnd:.5}
  assert.deepEqual(audioIssues({voice,soundtrack},5),[
    {slot:'soundtrack',loss:4.5,end:9.5},{slot:'voice',loss:1,end:6}
  ])
  assert.deepEqual(audioIssues({voice:{...voice,start:12}},5),[{slot:'voice',loss:6,end:18}])
  assert.deepEqual(audioIssues({voice:{...voice,muted:true},soundtrack:{...soundtrack,gain:0}},1),[])
  assert.deepEqual(audioIssues({voice:{...voice,trimEnd:1}},5),[])
})
test('Extend fills a still scene, preserves existing clip lengths and checks actual scene limits',()=>{
  const doc=doodleStarter('en')
  assert.equal(extendVideo(doc,16,1),null)
  assert.equal(extendVideo(doc,301,20),null)
  assert.equal(doc.pages[0].duration,9)
  const fit=fromCopy(extendVideo(doc,30.1,3))
  assert.deepEqual(fit.pages.map(p=>p.duration),[15,15,1])
  assert.ok(fit.pages.every(p=>p.timing.fps===60))
  const clip=doc.pages[0]
  clip.timing.source={asset:'clip01',seconds:12}
  assert.deepEqual(extendVideo(doc,14,2).pages.map(p=>p.duration),[9,5])
  assert.equal(extendVideo(doc,14,1),null)
})
test('The audio build guard recognises exact masters only, even for the same filename',()=>{
  const check=audioAssets().generateBundle.handler
  for(const filename of ['voice.mp3','score.mp3']){
    const bytes=source(filename)
    const bundle={[filename]:{type:'asset',source:bytes}}
    assert.doesNotThrow(()=>check(null,bundle))
    bytes[10]^=1
    assert.throws(()=>check(null,bundle),/Unapproved audio/)
  }
})
