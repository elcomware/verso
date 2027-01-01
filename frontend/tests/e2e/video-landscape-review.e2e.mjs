// A populated local review fixture, separate from the blank/trim/export functional tests.
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { defaultCaptionStyle } from '../../src/features/animation/captions.ts'
import { addAudio } from '../helpers/audio-tracks.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.STUDIO_RESULTS
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
await mkdir(out,{recursive:true})
const starter=JSON.parse(await readFile('../assets/builtin/starters/posters/showcase-in-good-hands/project.json','utf8'))
const photo=starter.pages[0].layers.find(layer=>layer.name==='Woodworking').photo
const still=out+'/workshop.jpg', clip=out+'/workshop.webm'
await writeFile(still,Buffer.from(photo.split(',')[1],'base64'))
execFileSync('ffmpeg',['-v','error','-y','-loop','1','-framerate','15','-i',still,'-t','5','-vf','scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720','-pix_fmt','yuv420p','-c:v','libvpx','-threads','2','-deadline','realtime',clip])
const sound=out+'/test-noise.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','anoisesrc=amplitude=0.06:duration=5:seed=348:sample_rate=48000',sound])
const names=['The workshop','Opening title','The first mark','Carving','Finishing touches','Credits']
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER??undefined,args:['--enable-unsafe-swiftshader']})
try {
  for(const theme of ['light','dark']){
    const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},deviceScaleFactor:2,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(15000)
    await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
    const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const shot=async name=>{await page.evaluate(()=>document.fonts.ready);await reviewShot(page,{path:out+'/'+name+'-'+theme+'.png',animations:'disabled'});console.log(theme,name)}
    // Use the app's document API, then import local video/audio through its actual UI.
    const pages=names.map((title,i)=>{
      const p=blankPage()
      p.light=false;p.duration=5
      if(i>0){p.en.title=title;p.fr.title=title}
      return p
    })
    const project={...createProject(),name:'In Good Hands',pages,format:'landscape',videoProject:true,contentType:'video',captions:{burn:true,style:defaultCaptionStyle,cues:[
      {start:1000,end:4000,text:'Every good story begins with the first mark.'},
      {start:5000,end:8000,text:'Take time to see the grain.'},
      {start:10000,end:14000,text:'Shape follows care.'},
      {start:16000,end:19000,text:'The small details matter.'},
    ]}}
    const saved=await page.request.put(base+'/api/projects/'+project.id,{data:project})
    assert.ok(saved.ok(),await saved.text())
    await page.goto(base+'/#motion')
    const clips=page.locator('.pm-clip')
    await clips.nth(5).waitFor()
    assert.equal(await clips.count(),6)
    await clips.first().click()
    await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
    await clips.first().locator('.vm-filmstrip[data-ready]').waitFor()
    await clips.first().dblclick()
    await page.getByLabel('Scene text',{exact:true}).fill('The workshop')
    await page.locator('.pm-options .pm-tabs').getByText('Video',{exact:true}).click()
    assert.equal(await clips.count(),6)
    await btn('Audio settings').click()
    for(const label of ['Voiceover','Music']){
      await addAudio(page,label)
      await page.getByLabel('Import audio file',{exact:true}).setInputFiles(sound)
      await page.getByRole('checkbox',{name:/I own this recording/}).check()
    }
    await page.locator('.vm-modes [data-mode="edit"]').click()
    const lane=page.getByLabel('Caption track',{exact:true})
    assert.equal(await lane.getByRole('button').count(),4)
    await lane.getByRole('button').first().click()
    assert.equal(await lane.getByRole('button').first().getAttribute('aria-pressed'),'true')
    await shot('video')
    await btn('Edit caption track').click()
    const captions=page.getByRole('dialog',{name:'Timed captions'})
    await captions.locator('canvas[data-cue="1"]').waitFor()
    await btn('Caption style',captions).click()
    await shot('video-captions')
    await btn('Cancel',captions).click()
    await page.locator('.pe-preview-play').click()
    const scrub=page.getByRole('slider',{name:'Playback position'})
    await scrub.fill('2.5')
    await page.waitForFunction(()=>document.querySelector('.pm-screen canvas')?.width>0)
    await shot('video-preview')
    await btn('Back to editor').click()
    await btn('Mixer').click()
    const mixer=page.locator('.vm-mixer')
    await btn('Play mix',mixer).click()
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Level · Voiceover"]')?.value>0)
    await shot('video-mix')
    await btn('Close mixer',mixer).click()
    await saveLocal(page,false)
    // Export the actual populated film in addition to the existing small portrait
    // functional fixture. Half-resolution limits cloud CPU without inventing a result.
    await page.getByTitle('Export',{exact:true}).first().click()
    const output=page.locator('dialog.export-design')
    await output.getByLabel('Resolution',{exact:true}).selectOption('0.5')
    await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
    await output.getByLabel('File name',{exact:true}).fill('In Good Hands-'+theme)
    await output.getByText(/H.264 · 24 fps/).waitFor()
    await shot('video-export')
    const pending=page.waitForEvent('download',{timeout:180000})
    pending.catch(()=>{})
    await btn('Save MP4',output).click()
    await page.waitForFunction(()=>{
      const p=document.querySelector('.vm-render progress')
      return p&&p.value/p.max>=0.4 || !!document.querySelector('dialog[aria-label="Video exported"][open]')
    },null,{timeout:180000})
    if(await output.locator('.vm-render').isVisible())await shot('video-render')
    const file=await pending
    const path=out+'/'+file.suggestedFilename()
    await file.saveAs(path)
    const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,nb_frames','-of','json',path])).streams[0]
    assert.deepEqual([stream.width,stream.height,stream.codec_name,stream.nb_frames],[960,540,'h264','720'])
    const result=page.getByRole('dialog',{name:'Video exported'})
    await result.waitFor()
    await shot('video-ready')
    await btn('Done',result).click()
    // Review 10.12 at the exact approved phone viewport and DPR, with actual
    // caption, clip, music and voice data instead of placeholder lanes.
    await reviewPhone(page)
    const tracks=page.locator('.pm-scroll')
    await tracks.waitFor()
    assert.equal(await tracks.locator('.pm-sound').count(),2)
    await shot('timeline-mobile-populated')
    for(const width of [320,360,390]){
      await page.setViewportSize({width,height:740})
      assert.ok(await tracks.evaluate(el=>el.clientWidth<=innerWidth && el.scrollHeight>=el.clientHeight))
      for(const lane of await tracks.locator('.pm-sound').all()){
        await lane.scrollIntoViewIfNeeded()
        assert.ok(await lane.evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1))
      }
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {await browser.close()}
