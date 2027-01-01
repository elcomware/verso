// Run through the isolated acceptance profile. No synthetic tracks or mock decoders.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { addAudio, editAudio } from '../helpers/audio-tracks.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { saveLocal } from '../helpers/save-local.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/moon-film'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const p=await browser.newPage({viewport:{width:1440,height:900},locale:'en-GB',serviceWorkers:'block'})
p.setDefaultTimeout(18000)
const errors=[]
p.on('pageerror',e=>errors.push(String(e.stack||e.message)))
const moon='The Moon That Almost Missed Class'
const starter='Doodle animation'
const soundtrack='Moon · Instrumental.mp3'
const voice='Moon · English narration.mp3'
const button=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
const gallery=p.locator('.cg-library')
const selected=gallery.locator('.cg-selected')
const clips=p.locator('.pm-clip')
const timeline=p.getByRole('slider',{name:'Timeline playhead'})
const mixer=p.locator('.pm-mixer')
const gain=mixer.getByLabel('Volume',{exact:true})
const shot=name=>p.screenshot({path:out+'/'+name+'.png'})

async function selectTemplate(category,name) {
  await p.goto(url+'/#create')
  await button('Video',p.getByRole('navigation',{name:'Start with'})).click()
  await button(category,gallery).click()
  await gallery.locator('.cg-card').filter({hasText:name}).click()
  await selected.getByRole('heading',{name,exact:true}).waitFor()
}
async function openCopy(count) {
  await button('Open a copy',selected).click()
  await p.locator('.pm-root').or(selected.getByRole('alert')).first().waitFor()
  if(await selected.getByRole('alert').count())throw Error(await selected.getByRole('alert').innerText())
  await clips.last().waitFor()
  assert.equal(await clips.count(),count)
}
async function documentByName(name) {
  const list=await (await p.request.get(url+'/api/projects')).json()
  const saved=list.find(entry=>entry.name===name)
  assert.ok(saved,'Missing saved project '+name)
  return (await p.request.get(url+'/api/projects/'+saved.id)).json()
}
async function track(label,filename) {
  await editAudio(p,label)
  const lane=label==='Music'?'soundtrack':'voice'
  await p.locator('.pm-sound[data-slot="'+lane+'"][aria-label$='+JSON.stringify(' · '+filename)+']').waitFor()
  await openVideoGroups(p, 'Volume & playback')
  await gain.waitFor()
}
// A mounted monitor can still be blank while assets are loading. Require
// actual painted artwork, allowing different canvas scales on each device.
async function rendered(selector,closing=false) {
  await p.waitForFunction(({selector,closing})=>{
    const source=document.querySelector(selector)
    if(!source?.width||!source.height)return false
    const canvas=document.createElement('canvas')
    canvas.width=96;canvas.height=54
    const c=canvas.getContext('2d')
    // The handwritten closing line is the last content to appear.
    if(closing) c.drawImage(source,0,source.height*.76,source.width*.56,source.height*.13,0,0,96,54)
    else c.drawImage(source,0,0,96,54)
    const data=c.getImageData(0,0,96,54).data
    let distinct=0
    for(let i=0;i<data.length;i+=4)if(data[i+3]>200 && Math.abs(data[i]-data[0])>40)distinct++
    return distinct>100
  },{selector,closing})
}
try {
  await selectTemplate('Explainers',moon)
  const scenes=selected.locator('.cg-slides button')
  assert.equal(await scenes.count(),12)
  // Force rapid preview changes while fonts and geometry may still be loading.
  for(const n of [2,5,1,4,11,7,12]){
    await button('Scene '+n,selected).click()
    await button('Play scene · 15 s',selected).click()
    await button('Stop · 15 s',selected).click()
  }
  await button('Scene 12',selected).click()
  assert.equal(await scenes.last().getAttribute('aria-pressed'),'true')
  await rendered('.cg-film canvas',true)
  await shot('gallery-scene-twelve')
  const preview=selected.locator('.cg-film canvas')
  const finalImage=await preview.evaluate(c=>c.toDataURL())
  await button('Play scene · 15 s',selected).click()
  await p.waitForFunction(last=>document.querySelector('.cg-film canvas')?.toDataURL()!==last,finalImage)
  await rendered('.cg-film canvas')
  await button('Stop · 15 s',selected).click()
  await rendered('.cg-film canvas',true)
  await openCopy(12)
  assert.equal(await timeline.getAttribute('aria-valuemax'),'10800')
  await button('Audio settings').click()
  await mixer.getByRole('group',{name:'Track to edit'}).waitFor()
  await track('Voiceover',voice)
  await track('Music',soundtrack)
  await gain.fill('32')
  await track('Voiceover',voice)
  await gain.fill('87')
  await shot('project-audio')
  await saveLocal(p)
  const film=await documentByName(moon)
  assert.ok(film.videoProject)
  assert.equal(film.format,'landscape')
  assert.equal(film.pages.length,12)
  assert.ok(film.pages.every(pg=>pg.duration===15&&pg.timing.fps===60))
  assert.ok(film.captions.cues.length>30)
  const drawings=film.pages.flatMap(pg=>pg.layers.filter(l=>l.kind==='element'))
  assert.equal(new Set(drawings.map(l=>l.elementId)).size,13)
  assert.ok(drawings.every(l=>!l.paths&&l.motion&&l.elementId>=232&&l.elementId<=244))
  await p.locator('.sv-modes [data-stage="design"]').click()
  await p.locator('.pe-board canvas').first().waitFor()
  await p.locator('.sv-modes [data-stage="video"]').click()
  // Returning from Design remounts the audio mixer. Wait for both tracks
  // to decode before asking the monitor to start its shared audio clock.
  await button('Audio settings').click()
  await track('Voiceover',voice)
  assert.equal(await gain.inputValue(),'87')
  await track('Music',soundtrack)
  assert.equal(await gain.inputValue(),'32')
  await clips.last().click()
  assert.equal(await clips.last().getAttribute('aria-pressed'),'true')
  const start=Number(await timeline.getAttribute('aria-valuenow'))
  assert.ok(start>=9900&&start<10800)
  await button('Play',p.locator('.pm-controls')).click()
  await p.waitForFunction(start=>Number(document.querySelector('.pm-ruler')?.getAttribute('aria-valuenow'))>start+4,start)
  await button('Pause',p.locator('.pm-controls')).click()
  await timeline.press('End')
  assert.equal(await timeline.getAttribute('aria-valuenow'),'10800')
  await rendered('.pm-screen canvas',true)
  await shot('last-scene')
  await p.reload()
  await button('Audio settings').click()
  await track('Voiceover',voice)
  assert.equal(await gain.inputValue(),'87')
  await track('Music',soundtrack)
  assert.equal(await gain.inputValue(),'32')
  await selectTemplate('Doodles',starter)
  await rendered('.cg-film canvas')
  await openCopy(1)
  assert.equal(await timeline.getAttribute('aria-valuemax'),'540')
  await button('Audio settings').click()
  await mixer.waitFor()
  await p.locator('.pm-empty-audio:enabled').waitFor()
  assert.equal(await p.locator('.pm-sound').count(),0,'The new starter inherited the previous mix')
  await saveLocal(p)
  const doodle=await documentByName(starter)
  assert.notEqual(doodle.id,film.id)
  assert.equal(doodle.pages.length,1)
  assert.ok(doodle.pages[0].layers.some(l=>l.elementId===242&&l.motion?.presenterEnabled))
  await timeline.press('End')
  await rendered('.pm-screen canvas')
  await shot('doodle-starter')
  // Reuse both original library recordings on a separate project. Their
  // edit boundaries and levels must not leak back to the three-minute film.
  await timeline.press('Home')
  for(const [slot,add,name,trim] of [
    ['Music','Use music',soundtrack,'Trim music to video'],
    ['Voiceover','Use voiceover',voice,'Trim voice to video'],
  ]) {
    await addAudio(p,slot)
    const demo=mixer.locator('.pm-recording audio').first()
    await demo.waitFor()
    assert.equal(await demo.getAttribute('aria-label'),name.slice(0,-4))
    if(slot==='Music')await shot('reuse-music')
    await button(add,mixer).click()
    await track(slot,name)
    await openVideoGroups(p, 'Track timing')
    await button(trim,mixer).click()
    assert.ok(Math.abs(Number(await mixer.getByLabel('Trim from end',{exact:true}).inputValue())-171)<.15)
  }
  await saveLocal(p)
  await button('My projects').click()
  await p.locator('.ws-open').filter({hasText:moon}).first().click()
  await button('Audio settings').click()
  await track('Voiceover',voice)
  assert.equal(await gain.inputValue(),'87')
  await openVideoGroups(p, 'Track timing')
  assert.equal(await mixer.getByLabel('Trim from end',{exact:true}).inputValue(),'0')
  await track('Music',soundtrack)
  assert.equal(await gain.inputValue(),'32')
  await openVideoGroups(p, 'Track timing')
  assert.equal(await mixer.getByLabel('Trim from end',{exact:true}).inputValue(),'0')
  assert.deepEqual(errors,[])
  console.log('Moon film passed. Gallery, 12 scenes, 13 shared drawings, 60 fps, narration, music, mix persistence, Design, Video, playback, independent doodle starter and library reuse.')
} catch(error) {
  await shot('failure').catch(()=>{})
  console.error('Moon film failure',p.url(),errors,await p.locator('[role=alert]').allTextContents())
  throw error
} finally {
  await browser.close()
}
