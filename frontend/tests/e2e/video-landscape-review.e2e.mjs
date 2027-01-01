import { openVideoGroups } from '../helpers/video-folds.mjs'
// A populated local review fixture, separate from the blank/trim/export functional tests.
import { blankPage, createProject, id } from '../../src/features/projects/model.ts'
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
const sourceLayer=starter.pages[0].layers.find(layer=>layer.name==='Woodworking')
const photo=sourceLayer.photo
// Use real editable, bundled source photographs for the remaining scenes.
// Different stills exercise the actual renderer/thumbnail pipeline, not a
// raster screenshot of the target application.
const localPhoto=async name=>'data:image/jpeg;base64,'+
  (await readFile('../assets/builtin/images/photographs/'+name+'.jpg')).toString('base64')
const scenePhotos=[await localPhoto('facade'),photo,await localPhoto('clay'),photo,await localPhoto('chair'),await localPhoto('haven')]
const durations=[4,6,5,7,5,3]
const still=out+'/workshop.jpg', clip=out+'/workshop.webm'
await writeFile(still,Buffer.from(scenePhotos[0].split(',')[1],'base64'))
// The clip contains a real deterministic non-musical noise signal, separate
// from the spoken and bed recordings. Never claim authentic workshop audio.
execFileSync('ffmpeg',['-v','error','-y','-loop','1','-framerate','15','-i',still,
  '-f','lavfi','-i','anoisesrc=amplitude=0.12:duration=4:seed=517:sample_rate=48000',
  '-t',String(durations[0]),'-vf','scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720',
  '-pix_fmt','yuv420p','-c:v','libvpx','-c:a','libopus','-threads','2','-deadline','realtime',clip])
// Two locally generated and intentionally distinct test signals: real synthesized
// speech and non-musical amplitude-modulated noise. No commercial soundtrack.
const voice=out+'/Workshop voice.wav',bed=out+'/Test bed.wav'
const script=[
  [4000,'Every piece begins with a choice.'],
  [6300,'Where should the first cut fall?'],
  [10000,'A line on paper becomes a mark on wood.'],
  [15125,'Then the grain takes over.'],
  [19125,'Each turn of the blade leaves a trace.'],
  [24000,'That is how a piece finds its shape.'],
]
const takes=script.map(([start,text],i)=>{
  const file=out+'/cue-'+i+'.wav'
  execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','flite=text='+text+':voice=slt','-ar','48000',file])
  const seconds=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',file],{encoding:'utf8'}).trim())
  const end=start+Math.ceil(seconds*1000)
  assert.ok(end<=(script[i+1]?.[0]??30000),'Complete, nonoverlapping spoken cue: '+text)
  return {file,start,end,text}
})
// Delay the actual complete speech cues on a single portable voice recording.
// The gaps are genuine silence, not fabricated timeline blocks.
const mix=takes.map((take,i)=>'['+i+':a]adelay='+take.start+':all=1[a'+i+']').join(';')+';'+takes.map((_,i)=>'[a'+i+']').join('')+'amix=inputs='+takes.length+':normalize=0,apad'
execFileSync('ffmpeg',['-v','error','-y',...takes.flatMap(take=>['-i',take.file]),'-filter_complex',mix,'-t','30','-ar','48000',voice])
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','anoisesrc=amplitude=0.06:duration=30:seed=348:sample_rate=48000','-af','volume=0.25+0.75*abs(sin(2*PI*0.7*t)):eval=frame',bed])
const cues=takes.map(({start,end,text})=>({start,end,text}))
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
      p.light=false;p.duration=durations[i]
      if(i>0){p.en.title=title;p.fr.title=title}
      return p
    })
    const project={...createProject(),name:'In Good Hands',pages,format:'landscape',videoProject:true,contentType:'video',captions:{burn:true,style:defaultCaptionStyle,cues}}
    const saved=await page.request.put(base+'/api/projects/'+project.id,{data:project})
    assert.ok(saved.ok(),await saved.text())
    await page.goto(base+'/#motion')
    const clips=page.locator('.pm-clip')
    await clips.nth(5).waitFor()
    // The default desktop workflow rail belongs to the left, not above the canvas.
    const rail=page.locator('.pm-root > .sv-stage[data-dock=left]')
    const work=page.locator('.pm-root > .pe-work')
    const rb=await rail.boundingBox(), wb=await work.boundingBox()
    assert.ok(rb.height>rb.width&&wb.x>=rb.x+rb.width-2, 'Vertical stage rail owns its own space')
    const modes=await rail.locator('.sv-modes button[data-stage]').evaluateAll(buttons=>buttons.map(el=>({x:el.getBoundingClientRect().x,y:el.getBoundingClientRect().y})))
    assert.ok(modes.length>1&&modes.every((m,i)=>Math.abs(m.x-modes[0].x)<2&&(!i||m.y>modes[i-1].y)),JSON.stringify(modes))
    for(const selector of ['.pe-head .pe-preview-play','.pe-head .pe-btn.black']){
      const button=page.locator(selector).first()
      assert.ok(await button.isVisible()&&await button.locator('svg').first().isVisible())
      assert.ok(await button.getAttribute('title')||await button.getAttribute('aria-label'))
      assert.equal(await button.locator('b').isVisible(),false)
    }
    assert.equal(await clips.count(),6)
    const timelineControls=page.locator('.pm-controls')
    const ribbon=page.locator('.sv-ribbon')
    for(const name of ['Split clip','Select range','Duplicate clip','Delete clip','Add scene']) {
      assert.equal(await timelineControls.getByRole('button',{name,exact:true}).count(),1)
    }
    for(const name of ['Import clip','Upload audio','Project uploads','New scene','Trim clip','Undo track edit']) {
      assert.equal(await timelineControls.getByRole('button',{name,exact:true}).count(),0,name+' is not duplicated in the wide timeline')
    }
    assert.equal(await ribbon.getByRole('button',{name:'Split',exact:true}).count(),0)
    const importer=btn('Import media',ribbon)
    assert.equal(await importer.getAttribute('aria-haspopup'),'dialog')
    await importer.click()
    const importMenu=page.getByRole('dialog',{name:'Import media',exact:true})
    assert.deepEqual(await importMenu.locator('.pm-import-menu button').allInnerTexts(),['Import clip','Upload audio','Project uploads'])
    await page.keyboard.press('Escape')
    await importMenu.waitFor({state:'hidden'})
    await clips.first().click()
    await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
    await clips.first().locator('.vm-filmstrip[data-ready]').waitFor()
    await clips.first().dblclick()
    await page.getByLabel('Scene text',{exact:true}).fill('The workshop')
    await page.locator('.pm-options .pm-tabs').getByText('Video',{exact:true}).click()
    assert.equal(await clips.count(),6)
    await btn('Cut video').click()
    await openVideoGroups(page,'Clip audio')
    await btn('Include clip sound').click()
    await page.getByLabel('Clip volume',{exact:true}).fill('55')
    await btn('Mute clip sound').waitFor()
    await btn('Mixer').click()
    const sourceMixer=page.locator('.vm-mixer')
    const selectedClipGain=sourceMixer.getByLabel('Selected clip gain',{exact:true})
    assert.equal(await selectedClipGain.inputValue(),'55')
    await selectedClipGain.fill('25')
    await btn('Close mixer',sourceMixer).click()
    await page.locator('.pm-options .pm-tabs').getByText('Video',{exact:true}).click()
    await openVideoGroups(page,'Clip audio')
    assert.equal(await page.getByLabel('Clip volume',{exact:true}).inputValue(),'25','Mixer and Inspector edit the same real clip gain')
    await page.getByLabel('Clip volume',{exact:true}).fill('55')
    await btn('Mixer').click()
    assert.equal(await selectedClipGain.inputValue(),'55')
    await btn('Close mixer',sourceMixer).click()
    // Seed the actual editable approved title art after the genuine clip import.
    // The existing poster's independent text layers are adapted to a landscape
    // frame; no reference raster is set as a fake preview and clip media stays live.
    await saveLocal(page,false)
    const current=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    const textLayers=starter.pages[0].layers.filter(layer=>layer.kind==='text')
    assert.equal(textLayers.length,3)
    // Actual title composition belongs in the second (4–10s) scene.
    // Keep the editable source text/typography and the actual woodworking
    // image, not the reference screenshot. The first imported clip is real
    // video created from the bundled exterior still; no original film is claimed.
    current.pages[0].layers=[{...textLayers[0],id:id(),name:names[0],en:names[0],fr:names[0],
      x:.08,y:.72,w:.84,size:42,align:'left',ink:'#FFFFFF'}]
    for(let n=1;n<current.pages.length;n++){
      const picture={...sourceLayer,id:id(),photo:scenePhotos[n],name:names[n]+' photograph'}
      if(n===1){
        const adapted=textLayers.map((layer,index)=>({
          ...layer,x:.08,y:[.23,.34,.53][index],w:.8,align:'left',
          size:index===0?32:205,tracking:index===0?4:-7
        }))
        // Keep the actual headline first in the editable scene text stack.
        current.pages[n].layers=[picture,adapted[1],adapted[0],adapted[2]]
      }else current.pages[n].layers=[picture,
        {...textLayers[1],id:id(),name:names[n],en:names[n],fr:names[n],
          x:.08,y:.70,w:.84,size:112,align:'left',ink:'#FFFFFF'}
      ]
    }
    const seeded=await page.request.put(base+'/api/projects/'+project.id,{data:current})
    assert.ok(seeded.ok(),await seeded.text())
    await page.reload()
    await clips.first().locator('.vm-filmstrip[data-ready]').waitFor()
    assert.equal(await clips.count(),6)
    const authored=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.deepEqual(authored.pages.map(page=>page.duration),durations)
    assert.deepEqual(authored.pages[1].layers.filter(layer=>layer.kind==='text').map(layer=>layer.en),['In Good','A STUDIO FILM','Hands'])
    assert.ok(authored.pages[0].timing.source,'Original imported footage remains linked after the real title adaptation')
    assert.equal(authored.pages[0].timing.clipGain,.55,'Real original clip remains configured for the preview and export')
    assert.equal(authored.pages.slice(1).filter((item,n)=>item.layers.some(l=>l.kind==='image'&&l.photo===scenePhotos[n+1])).length,5)
    // Desktop Scenes-first navigation exposes every real scene while retaining
    // the ordinary layer tree and media source actions via its adjacent tabs.
    const bin=page.locator('.pm-bin')
    const sceneList=bin.locator('.ss-page-list.pm-assets')
    const flatPanel=async name=>{
      const panel=bin.getByRole('button',{name,exact:true})
      await page.mouse.move(1,1)
      await panel.evaluate(async el=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        await Promise.allSettled(el.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished))
      })
      assert.equal(await panel.getAttribute('aria-pressed'),'true')
      const style=await panel.evaluate(el=>{
        const s=getComputedStyle(el)
        return {left:s.borderBottomLeftRadius,right:s.borderBottomRightRadius,line:s.borderBottomWidth,
          fill:s.backgroundColor,indicator:s.borderBottomColor,colour:s.color}
      })
      assert.deepEqual(style,{left:'0px',right:'0px',line:'2px',fill:'rgba(0, 0, 0, 0)',indicator:style.colour,colour:style.colour})
    }
    await flatPanel('Scenes panel')
    const visibleScenes=await sceneList.evaluate(el=>{
      const view=el.getBoundingClientRect()
      return [...el.querySelectorAll('button[aria-pressed]')].map(row=>{
        const r=row.getBoundingClientRect()
        return r.top>=view.top-1&&r.bottom<=view.bottom+1
      })
    })
    assert.deepEqual(visibleScenes,Array(6).fill(true),'All six actual scenes fit in the default wide navigator')
    await bin.getByRole('button',{name:'Layers panel',exact:true}).click()
    await bin.locator('.ss-structure .pe-tree').waitFor()
    assert.equal(await bin.locator('.ss-structure').getAttribute('data-expanded'),'true')
    await flatPanel('Layers panel')
    await bin.getByRole('button',{name:'Media panel',exact:true}).click()
    await bin.getByRole('button',{name:'Samples',exact:true}).waitFor()
    await flatPanel('Media panel')
    await bin.getByRole('button',{name:'Scenes panel',exact:true}).click()
    assert.equal(await bin.getByRole('button',{name:'Scenes panel',exact:true}).getAttribute('aria-pressed'),'true')
    await flatPanel('Scenes panel')
    assert.equal(await sceneList.getByRole('button').count(),6)
    // Exercise an actual populated still-based scene before returning to the
    // imported video; these frames are rendered by the real editor.
    const previous=await page.locator('.pm-screen canvas').evaluate(canvas=>{
      const probe=document.createElement('canvas');probe.width=16;probe.height=9
      const ctx=probe.getContext('2d');ctx.drawImage(canvas,0,0,16,9)
      return Array.from(ctx.getImageData(0,0,16,9).data)
    })
    await clips.nth(4).click()
    assert.equal(await clips.nth(4).getAttribute('aria-pressed'),'true')
    await page.waitForFunction(previous=>{
      const canvas=document.querySelector('.pm-screen canvas')
      if(!canvas||!canvas.width)return false
      const probe=document.createElement('canvas');probe.width=16;probe.height=9
      const ctx=probe.getContext('2d');if(!ctx)return false
      ctx.drawImage(canvas,0,0,16,9)
      const data=ctx.getImageData(0,0,16,9).data,palette=new Set()
      let difference=0
      for(let i=0;i<data.length;i+=4){
        palette.add([data[i]>>4,data[i+1]>>4,data[i+2]>>4].join(':'))
        difference+=Math.abs(data[i]-previous[i])+Math.abs(data[i+1]-previous[i+1])+Math.abs(data[i+2]-previous[i+2])
      }
      return palette.size>16&&difference>data.length*5
    },previous)
    // The scene already identifies its authored title. No duplicate timeline lane.
    assert.equal(await page.getByLabel('Titles and text track',{exact:true}).count(),0)
    assert.equal(await page.locator('.pm-title-lane,.pm-title-name,[data-title-track]').count(),0)
    await clips.nth(1).click()
    await clips.nth(1).dblclick()
    assert.equal(await clips.nth(1).getAttribute('aria-pressed'),'true')
    const sceneText=page.getByRole('textbox',{name:'Scene text',exact:true})
    const textLayer=page.getByLabel('Text layer',{exact:true})
    await sceneText.waitFor()
    // Select the actual headline even if the inspector defaults to a different
    // authored text member. Each remains independently editable.
    await textLayer.selectOption(authored.pages[1].layers[1].id)
    assert.equal(await sceneText.inputValue(),'In Good')
    await textLayer.selectOption(authored.pages[1].layers[3].id)
    assert.equal(await sceneText.inputValue(),'Hands')
    await textLayer.selectOption(authored.pages[1].layers[1].id)
    assert.equal(await sceneText.inputValue(),'In Good')
    await clips.first().click()
    await btn('Audio settings').click()
    for(const label of ['Voiceover','Music']){
      await addAudio(page,label)
      await page.getByLabel('Import audio file',{exact:true}).setInputFiles(label==='Voiceover'?voice:bed)
      await page.getByRole('checkbox',{name:/I own this recording/}).check()
    }
    await page.locator('.vm-modes [data-mode="edit"]').click()
    const lane=page.getByLabel('Caption track',{exact:true})
    assert.equal(await lane.getByRole('button').count(),cues.length)
    for(const kind of ['voice','soundtrack']){
      const wave=page.locator('.pm-sound[data-kind='+kind+'] svg')
      await wave.waitFor()
      assert.ok(await wave.evaluate(el=>parseFloat(el.style.width)>=99.9),'Actual full-duration '+kind+' recording')
    }
    const checkTrackLabels=async max=>{
      const names=page.locator('.pm-names')
      const info=await names.evaluate(el=>{
        const bounds=el.getBoundingClientRect()
        return {width:bounds.width,controls:[...el.querySelectorAll('button')].map(button=>{
          const r=button.getBoundingClientRect(), span=button.querySelector('.pm-lane-identity'),name=span?.querySelector('b')
          return r.width>=23&&r.left>=bounds.left-1&&r.right<=bounds.right+1&&
            (!span||(name.scrollWidth<=name.clientWidth+1&&name.getBoundingClientRect().bottom<=r.bottom+.5))
        })}
      })
      assert.ok(info.width<=max&&info.controls.length>=6&&info.controls.every(Boolean),JSON.stringify(info))
      assert.equal(await page.locator('.pm-title-lane,.pm-title-name,[data-title-track]').count(),0)
    }
    await checkTrackLabels(132)
    const hues=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1
      const ctx=canvas.getContext('2d')
      const rgb=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)}
      const lum=c=>c.reduce((a,v,i)=>a+(v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0)
      const ratio=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
      const cue=document.querySelector('.pm-caption-lane button'),music=document.querySelector('.pm-sound[data-kind=soundtrack]'),voice=document.querySelector('.pm-sound[data-kind=voice]')
      const tracks=[cue,music,voice].map(el=>{const s=getComputedStyle(el),ink=rgb(s.color),clip=el.querySelector('.pm-audio-clip');return {ink,ratio:ratio(ink,rgb(clip?getComputedStyle(clip).backgroundColor:s.backgroundColor)),wave:el.classList.contains('pm-sound')?rgb(getComputedStyle(el.querySelector('svg')).color):null}})
      const unselected=[...document.querySelectorAll('.vm-modes button[aria-pressed=false]')].map(el=>rgb(getComputedStyle(el.querySelector('svg')).color))
      const root=getComputedStyle(document.documentElement)
      const roles=['article','carousel','post'].map(role=>{
        const base=root.getPropertyValue('--sv-category-'+role).trim()
        return rgb(document.documentElement.dataset.theme==='dark'?base:'color-mix(in srgb,'+base+' 70%,'+root.getPropertyValue('--sv-ink').trim()+')')
      })
      return {tracks,unselected,roles}
    })
    assert.equal(new Set(hues.tracks.map(c=>c.ink.join(','))).size,3,'Caption, music and voice use three distinct role colours')
    assert.ok(hues.tracks.every(c=>c.ratio>=4.5),'Actual cue/track contrast: '+JSON.stringify(hues.tracks))
    const sameRGB=(a,b)=>a.every((value,i)=>Math.abs(value-b[i])<=1)
    assert.ok(hues.tracks.every((c,i)=>sameRGB(c.ink,hues.roles[i])),'Role colours match the canonical palette within one channel rounding')
    assert.ok(hues.tracks.slice(1).every(c=>sameRGB(c.wave,c.ink)),'Real waveform inks match their actual track roles')
    assert.equal(new Set(hues.unselected.map(c=>c.join(','))).size,3,'Inactive video tools retain distinct role icons')

    const laneGeometry=()=>page.locator('.pm-scroll').evaluate(el=>{
      const bounds=el.getBoundingClientRect()
      const names=el.querySelectorAll('.pm-caption-name,.pm-lane-name')
      const lanes=[...el.querySelectorAll('.pm-caption-lane,.pm-sound')].map((node,i)=>{
        const r=node.getBoundingClientRect(),n=names[i].getBoundingClientRect()
        const target=node.matches('button')?node:node.querySelector('button')
        const hitRect=target.getBoundingClientRect()
        return {height:r.height,aligned:Math.abs(r.top-n.top)<1&&Math.abs(r.bottom-n.bottom)<1,
          visible:r.top>=bounds.top-1&&r.bottom<=bounds.bottom+1,
          hit:target.contains(document.elementFromPoint(hitRect.x+hitRect.width/2,hitRect.y+hitRect.height/2))}
      })
      return lanes
    })
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const compact=await laneGeometry()
    console.log('Compact caption and waveform lanes',compact)
    assert.equal(compact.length,3)
    assert.ok(compact.every(r=>r.aligned&&r.visible&&r.hit),JSON.stringify(compact))
    assert.ok(compact[0].height>=24&&compact[0].height<=26.5,'Caption track is one compact line')
    assert.ok(compact.slice(1).every(r=>r.height>=28&&r.height<=48.5),'Automatic audio lanes stay compact')
    const timelineGrip=page.getByRole('separator',{name:'Resize timeline'})
    await timelineGrip.press('End')
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const expanded=await laneGeometry()
    assert.equal(expanded[0].height,compact[0].height,'Caption row never grows with waveform')
    assert.ok(expanded.slice(1).every((r,i)=>r.height>compact[i+1].height&&r.height<=96.5&&r.aligned&&r.visible&&r.hit),JSON.stringify(expanded))
    await timelineGrip.dblclick()
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    assert.deepEqual(await laneGeometry(),compact)
    // Capture an actual imported source, not a selected still/caption inspector.
    await clips.first().click()
    const options=page.locator('.pm-options')
    await options.locator('.pm-tabs').getByText('Video',{exact:true}).click()
    await btn('Cut video',options).click()
    await openVideoGroups(page,'Clip timing','Clip audio')
    await btn('Open clip trimmer',options).waitFor()
    assert.equal(await clips.first().getAttribute('aria-pressed'),'true')
    await options.evaluate(el=>{el.scrollTop=0})
    assert.equal(await options.locator(':scope > .pe-row b').innerText(),'The workshop')
    await shot('video-imported-clip')
    await saveLocal(page,false)
    const initialClip=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    await btn('Crop video',options).click()
    const zoom=options.getByLabel('Zoom',{exact:true}).first()
    await zoom.fill('160')
    await saveLocal(page,false)
    const cropped=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.equal(cropped.pages[0].timing.crop.zoom,1.6)
    await shot('video-clip-crop')
    const sourceUndo=page.locator('.pe-head').getByRole('button',{name:'Undo',exact:true})
    await sourceUndo.click()
    await saveLocal(page,false)
    const uncropped=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.deepEqual(uncropped.pages[0].timing,initialClip.pages[0].timing)
    await btn('Cut video',options).click()
    await btn('Open clip trimmer',options).click()
    const trim=page.getByRole('dialog',{name:'Trim clip'})
    await trim.getByLabel('In point',{exact:true}).fill('0.5')
    await trim.getByLabel('Out point',{exact:true}).fill('3.5')
    await btn('Apply trim',trim).click()
    await saveLocal(page,false)
    const trimmed=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.equal(trimmed.pages[0].timing.start,.5)
    assert.equal(trimmed.pages[0].duration,3)
    await sourceUndo.click()
    await saveLocal(page,false)
    const untrimmed=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.deepEqual(untrimmed.pages,initialClip.pages)
    assert.deepEqual(untrimmed.captions,initialClip.captions)
    // Apply real non-destructive footage rotation + Fit. Verify the
    // actual canvas pixels and saved recipe, then keep that source framing
    // for the existing H264 export test (the other five scenes stay intact).
    await btn('Crop video',options).click()
    const rotation=options.getByLabel('Rotation',{exact:true}).first()
    const clipFit=options.getByLabel('Clip fit',{exact:true})
    await rotation.fill('90')
    await clipFit.selectOption('contain')
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('.pm-screen canvas')
      if(!canvas||!canvas.width)return false
      const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
      const edge=c.getImageData(Math.round(w*.1),Math.round(h*.15),1,1).data
      const center=c.getImageData(Math.round(w*.43),Math.round(h*.12),Math.max(1,Math.round(w*.14)),Math.max(1,Math.round(h*.27))).data
      return edge[0]<=24&&edge[1]<=24&&edge[2]<=24&&center.some((n,i)=>i%4!==3&&n>40)
    })
    await saveLocal(page,false)
    const transformed=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.equal(transformed.pages[0].timing.crop.rotation,90)
    assert.equal(transformed.pages[0].timing.crop.fit,'contain')
    assert.deepEqual(transformed.pages[0].timing.source,initialClip.pages[0].timing.source)
    assert.deepEqual(transformed.pages[0].layers,initialClip.pages[0].layers)
    assert.equal(transformed.pages[0].duration,4)
    await shot('video-clip-transform')
    await lane.getByRole('button').nth(1).click()
    assert.equal(await lane.getByRole('button').nth(1).getAttribute('aria-pressed'),'true')
    assert.match(await page.locator('.pm-ruler').getAttribute('aria-valuetext'),/^00:06\.30/)
    // The exact populated desktop editor uses a dense, readable inspector,
    // without removing available tools or reducing phone touch targets.
    const density=await page.locator('.pm-options').evaluate(el=>{
      const h=s=>el.querySelector(s)?.getBoundingClientRect().height
      const folds=[...el.querySelectorAll('.pm-folds>details>summary')].filter(node=>node.getBoundingClientRect().height)
      const handle=el.parentElement.querySelector('.sv-panel-handle[data-dock-role=inspector] svg')
      return {caption:h(':scope>.sv-property-caption'),scene:h(':scope>.pe-row'),
        actions:h(':scope>.lm-actions'),folds:folds.map(node=>node.getBoundingClientRect().height),
        glyph:handle?.classList.contains('lucide-move'),glyphWidth:handle?.getBoundingClientRect().width}
    })
    assert.ok(density.caption<=31&&density.scene<=44&&density.actions<=40,JSON.stringify(density))
    assert.ok(density.folds.length>=3&&density.folds.every(h=>h>=30&&h<=34),JSON.stringify(density))
    assert.ok(density.glyph&&density.glyphWidth===14,'The usable panel move handle uses a compact directional glyph')
    await shot('video')
    // Demonstrate the actual populated video dock: move it, turn it,
    // switch labels, and dock back without changing the film/playhead.
    const dock=page.locator('.pm-root > .sv-stage')
    const handle=dock.locator('.sv-grab')
    const dockMode=()=>dock.getAttribute('data-axis')
    const rulerBefore=await page.locator('.pm-ruler').getAttribute('aria-valuetext')
    const moveDock=async(x,y)=>{
      const h=await handle.boundingBox(),d=await dock.boundingBox()
      await page.mouse.move(h.x+h.width/2,h.y+h.height/2)
      await page.mouse.down()
      await page.mouse.move(x+h.x-d.x+h.width/2,y+h.y-d.y+h.height/2,{steps:10})
      await page.mouse.up()
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      const box=await dock.boundingBox()
      assert.ok(Math.abs(box.x-x)<8&&Math.abs(box.y-y)<8,JSON.stringify({box,x,y}))
      assert.ok(await dock.evaluate(el=>[...el.querySelectorAll('button')].filter(b=>b.offsetWidth&&b.offsetHeight).every(b=>{
        const r=b.getBoundingClientRect()
        return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&
          b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })),'All floating dock actions remain hittable')
      await page.mouse.move(1,1)
    }
    await moveDock(115,145)
    assert.equal(await dock.getAttribute('data-dock'),'float')
    assert.equal(await dockMode(),'column')
    await shot('video-dock-vertical-labels')
    await dock.locator('.sv-turn').click()
    assert.equal(await dockMode(),'row')
    await moveDock(350,125)
    await shot('video-dock-horizontal-labels')
    await dock.locator('.sv-labels').click()
    assert.equal(await dock.getAttribute('data-icons'),'true')
    await shot('video-dock-horizontal-icons')
    await dock.locator('.sv-turn').click()
    await moveDock(950,220)
    assert.equal(await dockMode(),'column')
    await shot('video-dock-vertical-icons')
    await handle.press('Home')
    await rail.waitFor()
    assert.equal(await dock.getAttribute('data-dock'),'left')
    assert.equal(await dock.getAttribute('data-icons'),'true')
    await shot('video-dock-left-icons')
    // Real left-docked icon-only rail and established hover tooltip.
    const produce=dock.locator('[data-stage=video]')
    await produce.hover()
    await page.getByRole('tooltip').filter({hasText:'Video & audio editor'}).waitFor()
    assert.equal(await produce.getAttribute('aria-label'),'Video & audio editor')
    await shot('video-dock-left-icons-tooltip')
    await page.mouse.move(1,1)
    await dock.locator('.sv-labels').click()
    assert.equal(await dock.getAttribute('data-icons'),'false')
    assert.equal(await page.locator('.pm-ruler').getAttribute('aria-valuetext'),rulerBefore)
    assert.equal(await lane.getByRole('button').nth(1).getAttribute('aria-pressed'),'true')
    // Populate the real scene-composer reference from the same editable film.
    // Keep scene-review's original first-run blank coverage unchanged.
    await saveLocal(page,false)
    const beforeInsert=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    const composer=page.getByRole('dialog',{name:'Add scene',exact:true})
    await btn('Add scene').click()
    const insertion=composer.getByLabel('Insert after',{exact:true})
    assert.equal(await insertion.inputValue(),'2')
    assert.equal(await insertion.locator('option:checked').textContent(),'2 · Opening title')
    const context=composer.locator('.vm-insertion')
    assert.equal(await context.getAttribute('data-scene'),beforeInsert.pages[1].id)
    assert.match(await context.locator('.vm-insertion-summary').innerText(),/Scene 2 of 6 · 6 s/)
    await context.locator('canvas[data-rendered="'+beforeInsert.pages[1].id+':en"]').waitFor()
    assert.ok(await context.locator('canvas[data-rendered]').evaluate(canvas=>{
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
      let warm=0
      for(let i=0;i<pixels.length;i+=4)if(pixels[i]>pixels[i+2]+20)warm++
      return warm>pixels.length/12
    }), 'Selected scene thumbnail is real warm woodworking artwork')
    assert.deepEqual(await composer.locator('.vm-choices button').evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label'))),['Edit','Doodle','2D animation','3D studio'])
    await insertion.selectOption('0')
    assert.equal(await context.locator('canvas').count(),0)
    assert.match(await context.innerText(),/New first scene/)
    await insertion.selectOption('2')
    await context.locator('canvas[data-rendered="'+beforeInsert.pages[1].id+':en"]').waitFor()
    await btn('Doodle',composer).click()
    assert.equal(await btn('Doodle',composer).getAttribute('aria-pressed'),'true')
    await composer.getByLabel('Scene title',{exact:true}).fill('The first sketch')
    await composer.getByLabel('Duration (seconds)',{exact:true}).fill('5')
    await btn('Add scene',composer).waitFor()
    await page.waitForFunction(()=>!document.querySelector('dialog .vm-compose button[type=submit]')?.disabled)
    await shot('video-scene')
    await btn('Add scene',composer).click()
    await composer.waitFor({state:'hidden'})
    await page.locator('.pm-root[data-video-mode="doodle"]').waitFor()
    assert.equal(await clips.count(),7)
    assert.equal(await clips.nth(2).getAttribute('aria-pressed'),'true')
    await saveLocal(page,false)
    const inserted=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.equal(inserted.pages[2].en.title,'The first sketch')
    assert.equal(inserted.pages[2].duration,5)
    assert.deepEqual(inserted.pages.filter((_,n)=>n!==2).map(p=>p.id),beforeInsert.pages.map(p=>p.id))
    await btn('Move active scene down').click()
    assert.equal(await clips.nth(3).getAttribute('aria-pressed'),'true')
    await saveLocal(page,false)
    const moved=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.equal(moved.pages[3].id,inserted.pages[2].id)
    // Undo reordering and insertion through real project history, then verify
    // the genuine six-scene output remains identical for the later export.
    const undo=page.locator('.pe-head').getByRole('button',{name:'Undo',exact:true})
    await undo.click()
    await undo.click()
    assert.equal(await clips.count(),6)
    await saveLocal(page,false)
    const restoredScenes=await (await page.request.get(base+'/api/projects/'+project.id)).json()
    assert.deepEqual(restoredScenes.pages,beforeInsert.pages)
    assert.deepEqual(restoredScenes.captions,beforeInsert.captions)
    await page.locator('.vm-modes [data-mode="edit"]').click()
    await lane.getByRole('button').nth(1).click()
    assert.match(await page.locator('.pm-ruler').getAttribute('aria-valuetext'),/^00:06\.30/)

    // Capture the actual recording setup against an editable, captioned film.
    // The separate blank-project recording test still covers permission,
    // countdown cancellation, active metering, insert and denied microphone.
    await btn('Voiceover').click()
    await btn('Voice studio').click()
    const recording=page.getByRole('dialog',{name:'Voice studio'})
    await btn('Record',recording).click()
    await recording.getByRole('heading',{name:'Script'}).waitFor()
    assert.equal(await recording.locator('.vm-record-script li').count(),project.captions.cues.length)
    assert.equal(await recording.locator('.vm-record-script li').first().locator('span').textContent(),project.captions.cues[0].text)
    const script=recording.getByLabel('Recording script',{exact:true})
    const second=script.getByRole('button').nth(1)
    await second.click()
    assert.equal(await second.getAttribute('aria-pressed'),'true')
    assert.match(await page.locator('.pm-ruler').getAttribute('aria-valuetext'),/^00:06\.30/)
    const [scriptBox,actionBox,dialogBox]=await Promise.all([script.boundingBox(),btn('Start recording',recording).boundingBox(),recording.boundingBox()])
    assert.ok(scriptBox.x<120&&actionBox.x>1000&&actionBox.y+actionBox.height<=dialogBox.y+dialogBox.height+1)
    await recording.getByText('Microphone off. Check the level before recording.',{exact:true}).waitFor()
    assert.equal(await recording.getByRole('meter',{name:'Input check level'}).count(),0,'Do not claim live input level before permission')
    await shot('video-record')
    await btn('Close',recording).click()
    await recording.waitFor({state:'hidden'})
    assert.equal(await page.locator('.vm-record-script').count(),0)
    await page.locator('.pm-bin .pm-source-heading').waitFor()
    await btn('Edit caption track').click()
    const captions=page.getByRole('dialog',{name:'Timed captions'})
    await captions.locator('canvas[data-cue="2"]').waitFor()
    assert.equal(await captions.locator('.cc-navigator button').nth(1).getAttribute('aria-pressed'),'true')
    assert.equal(await captions.getByRole('slider',{name:'Caption playhead'}).inputValue(),'6.3')
    await btn('Caption style',captions).click()
    const cueFit=await captions.locator('.cc-navigator').evaluate(el=>{
      const view=el.getBoundingClientRect()
      const rows=[...el.querySelectorAll('button')].map(button=>{
        const r=button.getBoundingClientRect()
        return {height:r.height,top:r.top-view.top,bottom:r.bottom-view.top,fit:r.height>=28&&r.top>=view.top-1&&r.bottom<=view.top+el.clientHeight+1}
      })
      return {height:el.clientHeight,scrollHeight:el.scrollHeight,rows}
    })
    await shot('video-captions')
    assert.deepEqual(cueFit.rows.map(row=>row.fit),Array(6).fill(true),'All six real caption rows fit above import/export controls: '+JSON.stringify(cueFit))
    const styleLayout=await captions.locator('.cc-style').evaluate(panel=>{
      const bounds=panel.getBoundingClientRect()
      const items=[...panel.querySelectorAll(':scope>strong,:scope>label,:scope>button')].map(element=>{
        const box=element.getBoundingClientRect(), style=getComputedStyle(element)
        return {name:element.textContent.trim().slice(0,30),h:box.height,y:box.y-bounds.y,bottom:box.bottom-bounds.y,line:parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.2}
      })
      return {height:panel.clientHeight,scrollHeight:panel.scrollHeight,items}
    })
    assert.ok(styleLayout.items.every(item=>item.h>=item.line-1&&item.y>=-1&&item.bottom<=styleLayout.height+1),'Style headings and controls must be readable: '+JSON.stringify(styleLayout))
    await btn('Cancel',captions).click()
    await page.locator('.pe-preview-play').click()
    const scrub=page.getByRole('slider',{name:'Playback position'})
    await scrub.fill('2.5')
    assert.equal(await scrub.inputValue(),'2.5')
    await scrub.fill('6.3')
    assert.equal(await scrub.inputValue(),'6.3')
    await page.waitForFunction(()=>document.querySelector('.pm-screen canvas')?.width>0)
    const previewCC=page.getByRole('button',{name:'Show captions in preview',exact:true})
    assert.equal(await previewCC.getAttribute('aria-pressed'),'true')
    await previewCC.click()
    assert.equal(await previewCC.getAttribute('aria-pressed'),'false')
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    // Ensure the real second authored scene, not the prior video decoder frame,
    // is painted for the comparable cinema evidence. Warm wood has very
    // different colour proportions than the first scene's bright blue sky.
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('.pm-screen canvas')
      if(!canvas||!canvas.width)return false
      const probe=document.createElement('canvas');probe.width=24;probe.height=14
      const context=probe.getContext('2d');context.drawImage(canvas,0,0,24,14)
      const data=context.getImageData(0,0,24,14).data
      let warm=0
      for(let i=0;i<data.length;i+=4)if(data[i]>data[i+2]+20)warm++
      return warm>144
    })
    await shot('video-preview')
    await previewCC.click()
    assert.equal(await previewCC.getAttribute('aria-pressed'),'true')
    await btn('Back to editor').click()
    await btn('Mixer').click()
    const mixer=page.locator('.vm-mixer')
    assert.equal(await btn('Inspect track · Voiceover',mixer).getAttribute('aria-pressed'),'true')
    assert.match(await page.locator('.pm-options .sv-property-caption').innerText(),/Voiceover/)
    assert.equal(await clips.count(),6,'Review the selected mixer on the populated real landscape film')
    await mixer.getByLabel('Music',{exact:true}).waitFor()
    const mixSettings=page.locator('.pm-options .pm-audio-level')
    for(const name of ['Gain','Pan','Fade in','Fade out']){
      const range=mixSettings.getByRole('slider',{name,exact:true})
      await range.waitFor({state:'visible'})
      const box=await range.boundingBox(), inspector=await page.locator('.pm-options').boundingBox()
      assert.ok(box&&inspector&&box.y>=inspector.y&&box.y+box.height<=inspector.y+inspector.height,'Selected mixer '+name+' visible without navigating source controls')
    }
    const mixerRail=await mixer.boundingBox()
    for(const label of ['Pan · Music','Pan · Voiceover','Mute · Music','Mute · Voiceover','Solo · Music','Solo · Voiceover']){
      const box=await mixer.getByLabel(label,{exact:true}).boundingBox()
      assert.ok(mixerRail&&box&&box.y>=mixerRail.y&&box.y+box.height<=mixerRail.y+mixerRail.height+1,'Populated mixer exposes '+label)
    }
    await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
    await btn('Play mix',mixer).click()
    await page.waitForFunction(()=>['Clip peak','Master peak'].every(name=>document.querySelector('.vm-mixer meter[aria-label="'+name+'"]')?.value>0))
    await shot('video-mix-clip')
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Level · Voiceover"]')?.value>0)
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Clip peak"]')?.value===0)
    assert.ok(await mixer.getByLabel('Master peak',{exact:true}).evaluate(el=>el.value)>0)
    const addTrack=page.locator('.pm-options .pm-audio-heading').getByRole('button',{name:'Add audio',exact:true})
    assert.equal(await addTrack.getAttribute('title'),'Add audio')
    assert.equal((await addTrack.innerText()).trim(),'')
    const addBox=await addTrack.boundingBox()
    assert.ok(addBox.width>=30&&addBox.width<=36&&addBox.height>=30&&addBox.height<=36)
    assert.ok(await addTrack.locator('svg').isVisible())
    await shot('video-mix')
    await btn('Close mixer',mixer).click()
    await saveLocal(page,false)
    // Export the actual populated film in addition to the existing small portrait
    // functional fixture. Half-resolution limits cloud CPU without inventing a result.
    await page.getByTitle('Export',{exact:true}).first().click()
    const output=page.locator('dialog.export-design')
    const resolution=output.getByLabel('Resolution',{exact:true})
    await resolution.selectOption('1')
    await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
    await output.getByLabel('File name',{exact:true}).fill('In Good Hands-'+theme)
    assert.equal(await resolution.locator('option:checked').textContent(),'1080p · Full HD')
    // The real capability check must settle at the selected exact output.
    // A one-frame encoder preflight isn't a claim that a six-scene Full HD
    // render has finished, and unsupported devices show the actual error.
    await page.waitForFunction(()=>document.querySelector('.video-check [data-output-resolution="1920x1080"]')||document.querySelector('.video-check [role=alert]'))
    if(await output.locator('[data-output-resolution="1920x1080"]').isVisible()){
      await output.getByText(/H.264 · 24 fps/).waitFor()
      assert.ok(await btn('Save MP4',output).isEnabled())
      await shot('video-export-fullhd')
    }else{
      const error=await output.locator('.video-check [role=alert]').innerText()
      assert.match(error,/H.264 unavailable|This device cannot encode this video/)
      assert.ok(await btn('Save MP4',output).isDisabled())
      console.log(theme,'Full HD preflight unavailable',error)
      await shot('video-export-fullhd-unavailable')
    }
    await resolution.selectOption('0.5')
    await output.locator('[data-output-resolution="960x540"]').waitFor()
    await output.getByText(/H.264 · 24 fps/).waitFor()
    assert.equal(await output.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(3px)','Export obscures unrelated editing controls with the approved neutral scrim')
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
    // Verify the real encoded first scene, not just the preview or receipt.
    // 90° Fit of a landscape source has wide, neutral pillarbox margins.
    const pixel=(x,y)=>execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-frames:v','1','-vf','format=rgb24,crop=2:2:'+x+':'+y,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
    const side=pixel(96,81), middle=execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-frames:v','1','-vf','format=rgb24,crop=128:128:416:64','-pix_fmt','rgb24','-f','rawvideo','pipe:1'])
    assert.ok(side.length===12&&Array.from(side).every(n=>n<28),'Actual H264 contains source-fit pillarbox: '+[...side])
    assert.ok(middle.length===128*128*3&&middle.some(n=>n>40),'Actual H264 contains rotated footage within the frame')

    const result=page.getByRole('dialog',{name:'Video exported'})
    await result.waitFor()
    assert.equal(await result.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(3px)','Result uses the same neutral scrim as export')
    await shot('video-ready')
    await btn('Done',result).click()
    // Review 10.12 at the exact approved phone viewport and DPR, with actual
    // caption, clip, music and voice data instead of placeholder lanes.
    await reviewPhone(page)
    const tracks=page.locator('.pm-scroll')
    await tracks.waitFor()
    assert.equal(await tracks.locator('.pm-sound').count(),2)
    await tracks.locator('.pm-sound[data-kind=voice] .pm-audio-clip').getByText('Workshop voice.wav',{exact:true}).waitFor()
    await tracks.locator('.pm-sound[data-kind=soundtrack] .pm-audio-clip').getByText('Test bed.wav',{exact:true}).waitFor()
    await tracks.evaluate(el=>{el.scrollTop=0})
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const fit=await tracks.evaluate(el=>{
      const viewport=el.getBoundingClientRect()
      return [...el.querySelectorAll('.pm-caption-lane,.pm-sound')].map(track=>{
        const box=track.getBoundingClientRect()
        return box.top>=viewport.top-1&&box.bottom<=viewport.top+el.clientHeight+1
      })
    })
    assert.deepEqual(fit,[true,true,true],'At the approved 390×844 review viewport real captions and two audio lanes must fit without scrolling')
    await checkTrackLabels(104)
    const monitor=await page.locator('.pm-screen canvas').first().boundingBox()
    assert.ok(monitor&&monitor.height>=180,'Keep a substantial landscape preview while exposing both audio lanes, even with the export receipt: '+JSON.stringify(monitor))
    const formatBar=await page.locator('.pm-monitor .pe-tools').boundingBox()
    assert.ok(monitor.y<220, 'Phone preview begins above 220px; actual '+monitor.y)
    assert.ok(formatBar.y>=monitor.y+monitor.height-1,'Format and import controls follow the preview on a tall phone')
    // The export receipt remains accessible after Done. Dismiss it through
    // the real receipt action before capturing the ordinary editing state.
    const chip=page.locator('.vm-job-chip')
    await chip.click()
    await btn('Dismiss',result).click()
    await chip.waitFor({state:'hidden'})
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const restored=await page.locator('.pm-screen canvas').first().boundingBox()
    assert.ok(restored.height>=180&&restored.y<220,'Dismissed receipt restores the tall-phone editing area')
    async function phoneDensity(width){
      const geometry=await page.locator('.pm-root').evaluate(root=>{
        const box=s=>root.querySelector(s).getBoundingClientRect()
        const art=box('.pm-screen canvas'),tools=box('.pm-monitor .pe-tools'),timeline=box('.pm-timeline')
        const modes=[...root.querySelectorAll('.vm-modes button')].map(el=>{
          const r=el.getBoundingClientRect()
          return r.height>=30&&r.width>=24&&r.left>=0&&r.right<=innerWidth+1&&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })
        return {art:[art.width,art.height,art.y],gap:tools.top-art.bottom,timeline:[timeline.top,timeline.height],modes}
      })
      console.log('Phone timeline geometry',width,geometry)
      assert.ok(geometry.art[0]>=width*.83&&geometry.art[1]>=width*.46,'Fit-sized landscape artwork is retained')
      assert.ok(geometry.gap>=-1&&geometry.gap<=40,'No unused vertical gulf between artwork and its actual tools: '+geometry.gap)
      assert.deepEqual(geometry.modes,[true,true,true,true],'All four real video modes remain usable')
    }
    await phoneDensity(390)
    const tightTimeline=await page.locator('.pm-timeline').boundingBox()
    const audioDock=page.getByRole('navigation',{name:'Edit audio track'})
    await audioDock.waitFor()
    const dockBounds=await audioDock.boundingBox()
    assert.ok(dockBounds&&dockBounds.height>=48&&dockBounds.y+dockBounds.height<=844+1,'Actual audio context dock fits')
    assert.ok(tightTimeline.height+dockBounds.height>=310,'Recovered room is used for the populated timeline and real audio commands')
    const hit=await audioDock.getByRole('button').evaluateAll(items=>items.map(el=>{
      const r=el.getBoundingClientRect()
      return r.width>=44&&r.height>=44&&r.bottom<=innerHeight+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }))
    assert.deepEqual(hit,[true,true,true,true,true,true])
    await audioDock.getByRole('button',{name:'Remove selected audio',exact:true}).click()
    const removeDialog=page.getByRole('dialog',{name:'Remove track?'})
    await removeDialog.getByText(/Workshop voice.wav/).waitFor()
    await removeDialog.getByRole('button',{name:'Cancel',exact:true}).click()
    assert.equal(await tracks.locator('.pm-sound').count(),2,'Cancelling the real remove command preserves both tracks')
    await shot('timeline-mobile-populated')
    await tracks.locator('.pm-caption-lane button').nth(1).click()
    await btn('Edit caption track').click()
    await captions.locator('canvas[data-cue="2"]').waitFor()
    assert.equal(await captions.locator('.cc-row[data-current=true] textarea').getAttribute('aria-label'),'Caption 2')
    assert.equal(await captions.getByRole('slider',{name:'Caption playhead'}).inputValue(),'6.3')
    await btn('Cancel',captions).click()
    await captions.waitFor({state:'hidden'})
    for(const width of [320,360,390]){
      await page.setViewportSize({width,height:740})
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      await phoneDensity(width)
      await checkTrackLabels(104)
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
