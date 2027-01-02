import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {randomUUID} from 'node:crypto'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const speech=out+'/speech.wav'
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','flite=text=Light travels in straight lines.:voice=slt','-ar','48000','-y',speech])
// Build a real test-only six-scene film from the editable bundled process
// starter. Reuse its approved vector elements, colours, typography and
// authored three-step copy. No reference bitmap, counterfeit thumbnail or
// copyrighted music enters the project.
const chapterDurations=[4,6,5,7,5,3]
const chapterTitles=['Opening','How we work','Discover','Develop','Deploy','Next steps']
const chapterFrench=['Introduction','Notre méthode','Découvrir','Développer','Déployer','Étapes suivantes']
const chapterSpeech=[
  'Better work begins with people.',
  'We discover then develop and deploy.',
  'Ask where people lose time.',
  'Build a small prototype and test it with the team.',
  'Train the team and check what got easier.',
  'Review and improve.'
]
const chapterSpeechFr=[
  'Le travail commence par les personnes.',
  'Nous découvrons puis développons et déployons.',
  'Demandez où les personnes perdent du temps.',
  'Créez un prototype et testez-le avec l’équipe.',
  'Formez l’équipe et vérifiez ce qui a changé.',
  'Évaluez et améliorez.'
]
function processFilm(source) {
  const original=source.pages[0]
  const folders=[...new Set(original.layers.map(l=>l.folderId).filter(Boolean))]
  assert.equal(folders.length,3)
  const pages=chapterDurations.map((duration,i)=>{
    const page=structuredClone(original)
    page.id=randomUUID();page.duration=duration
    page.en={...page.en,title:chapterTitles[i],body:chapterSpeech[i],caption:chapterSpeech[i],alt:chapterSpeech[i]}
    page.fr={...page.fr,title:chapterFrench[i],body:chapterSpeechFr[i],caption:chapterSpeechFr[i],alt:chapterSpeechFr[i]}
    const only=i>=2&&i<=4?folders[i-2]:undefined
    page.layers=page.layers.filter(l=>!only||!l.folderId||(l.folderId===only&&l.name!=='Arrow'))
    // The opening, overview and closing show the original whole process;
    // the three explanatory chapters centre only their actual step group.
    const step=only?original.layers.find(l=>l.folderId===only&&l.kind==='element'&&l.name==='Icon'):undefined
    const dx=step&&step.w!==undefined ? .5-(step.x+step.w/2) : 0
    for(const l of page.layers){
      delete l.window;delete l.motion
      if(only&&l.folderId===only)l.x+=dx
      if(l.field==='title'){l.en=page.en.title;l.fr=page.fr.title;l.name=page.en.title}
    }
    page.layers=page.layers.filter(l=>l.name!=='Focus ring')
    page.timing={...page.timing,effect:'Still',fps:24,keys:[]}
    return page
  })
  return {...source,name:'How we work · narrated process',creativeMode:'whiteboard',pages,
    narrationScript:{en:chapterSpeech,fr:chapterSpeechFr}}
}
const narrated=out+'/Process narration.wav'
const narrationPCM=chapterSpeech.map((line,i)=>{
  // Generate actual local test speech and retain genuine silence between
  // the authored cues. There is no provider request or manufactured waveform.
  const pcm=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','flite=text='+line+':voice=slt','-ar','48000','-ac','1','-f','s16le','-'])
  const interval=Buffer.alloc(chapterDurations[i]*48000*2)
  const pad=9600 // 100ms pause at start of every real scene
  assert.ok(pcm.length+pad<interval.length,'Narration must fit scene '+i)
  pcm.copy(interval,pad)
  return interval
})
execFileSync('ffmpeg',['-v','error','-f','s16le','-ar','48000','-ac','1','-i','-','-y',narrated],{input:Buffer.concat(narrationPCM)})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{
  for(const theme of ['light','dark']){
    const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,deviceScaleFactor:2,serviceWorkers:'block'})
    // Observe real WebAudio calls, never replace the actual audio graph.
    await p.addInitScript(()=>{
      const starts=[],stops=[]
      Object.defineProperty(window,'__speechProbe',{value:{starts,stops}})
      const nativeStart=AudioBufferSourceNode.prototype.start,nativeStop=AudioBufferSourceNode.prototype.stop
      AudioBufferSourceNode.prototype.start=function(...args){
        const [when=0,offset=0]=args
        starts.push({when,offset,bufferDuration:this.buffer?.duration,context:this.context})
        return nativeStart.apply(this,args)
      }
      AudioBufferSourceNode.prototype.stop=function(...args){
        stops.push({when:args[0]??0})
        return nativeStop.apply(this,args)
      }
    })
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(11000)
    const button=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
    const click=(name,root)=>button(name,root).click()
    const field=name=>p.getByLabel(name,{exact:true})
    const options=p.locator('.pm-options')
    const stage=p.locator('.stage3d-controls')
    const clips=p.locator('.pm-clip')
    const choose=async key=>{
      const tab=p.locator('.vm-modes [data-mode="'+key+'"]')
      await tab.click()
      assert.equal(await tab.getAttribute('aria-pressed'),'true')
      if(key!=='edit')await p.locator('.pv-device:not([data-state="checking"])').waitFor()
    }
    const shot=async name=>{
      await p.evaluate(()=>document.fonts.ready)
      if(name.startsWith('video-')){
        // The visual contract uses a populated landscape scene. Do not take
        // a passing control assertion as proof that the renderer has painted.
        await p.waitForFunction(kind=>{
          const canvas=document.querySelector('.pm-screen canvas')
          if(!canvas||canvas.width<2||canvas.height<2)return false
          const probe=document.createElement('canvas');probe.width=32;probe.height=18
          const ctx=probe.getContext('2d')
          if(!ctx)return false
          ctx.drawImage(canvas,0,0,32,18)
          const data=ctx.getImageData(0,0,32,18).data,palette=new Set()
          for(let i=0;i<data.length;i+=4)if(data[i+3]>200)palette.add([data[i]>>4,data[i+1]>>4,data[i+2]>>4].join(':'))
          if(kind.startsWith('video-doodle')){
            // A stylus at the edge can contribute dozens of colours while
            // the actual artwork is still blank. Prove the moon is painted.
            let gold=0
            for(let y=4;y<14;y++)for(let x=9;x<23;x++){
              const i=(y*32+x)*4
              if(data[i]>170&&data[i+1]>85&&data[i+1]<225&&data[i+2]<130)gold++
            }
            return gold>=4
          }
          return palette.size>8
        },name)
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      }
      if(name.startsWith('video-')){
        await p.locator('.pm-sound').waitFor()
        const geometry=await p.evaluate(()=>{
          const box=selector=>document.querySelector(selector).getBoundingClientRect()
          const timeline=box('.pm-timeline'),sound=box('.pm-sound'),view=box('.pm-scroll')
          const modeButtons=[...document.querySelectorAll('.vm-modes button')].map(el=>{
            const r=el.getBoundingClientRect()
            return r.width>=28&&r.height>=26&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
          })
          return {timeline:timeline.height,waveform:sound.height,laneVisible:sound.bottom<=view.bottom+1,modeButtons}
        })
        console.log(theme,name,'sparse timeline geometry',JSON.stringify(geometry))
        assert.ok(geometry.timeline>=170&&geometry.timeline<=180,'Automatic sparse timeline should not occupy the full mix height')
        assert.ok(geometry.waveform>=40&&geometry.waveform<=48.5&&geometry.laneVisible,'Real single waveform must remain fully visible')
        assert.deepEqual(geometry.modeButtons,[true,true,true,true])
      }
      await p.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    const add=async kind=>{
      await click('Add scene')
      const dialog=p.getByRole('dialog',{name:'Add scene',exact:true})
      await click(kind,dialog)
      await click('Add scene',dialog)
    }
    try{
      await p.goto(base+'/#videos')
      await click('Blank video',p.locator('.new-title'))
      // Keep the real blank creation path, then use the real format control
      // instead of presenting portrait test data as the landscape reference.
      await p.locator('.pm-monitor .platform-trigger').click()
      await p.getByLabel('Design platform').selectOption('Other')
      await p.locator('.platform-settings [data-size="landscape"]').click()
      await p.locator('.platform-settings footer button').last().click()
      await p.locator('.pm-monitor .platform-size').filter({hasText:/1920 × 1080/}).waitFor()
      await choose('animate')
      const scenePanel=p.getByRole('button',{name:'Scenes panel',exact:true})
      await scenePanel.waitFor()
      const sceneHeading=p.locator('.pm-bin .ss-pages .ss-outline-title')
      assert.ok(!/Scenes|Scènes/.test(await sceneHeading.innerText()),'The visible scene tab must not repeat its label in the command row')
      assert.match(await sceneHeading.getAttribute('aria-label'),/Scenes/)
      // Spatial monitor and scene timeline are independent units.
      await click('Ruler settings')
      const rulerDialog=p.getByRole('dialog',{name:'Ruler settings',exact:true})
      await rulerDialog.getByLabel('Show rulers').check()
      await rulerDialog.getByLabel('Ruler units').selectOption('percent')
      await rulerDialog.getByLabel('Major division').selectOption('10')
      await button('Close',rulerDialog).click()
      const monitorRuler=p.locator('.pm-monitor .sv-rulers')
      await monitorRuler.waitFor()
      const rulerEvidence=async()=>p.evaluate(async()=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        const b=document.querySelector('.pm-screen canvas').getBoundingClientRect()
        return ['x','y'].map((axis,i)=>{
          const el=document.querySelector('.pm-monitor .sv-measure-'+axis+' .sv-scale'),r=el.getBoundingClientRect()
          return {size:i?r.height:r.width,expect:i?b.height:b.width,origin:i?r.top-b.top:r.left-b.left,
            major:parseFloat(getComputedStyle(el).getPropertyValue('--ruler-major')),unit:el.dataset.unit}
        })
      })
      for(const data of await rulerEvidence()){
        assert.equal(data.unit,'percent')
        assert.ok(Math.abs(data.size-data.expect)<1.5&&Math.abs(data.origin)<1.5&&Math.abs(data.major-data.expect/10)<1,JSON.stringify(data))
      }
      await p.locator('.pm-monitor .pm-fit').selectOption('0.5')
      for(const data of await rulerEvidence())assert.ok(Math.abs(data.major-data.expect/10)<1,JSON.stringify(data))
      await p.locator('.pm-monitor .pm-fit').selectOption('1')
      await p.locator('.pm-monitor .sv-origin').click()
      await rulerDialog.getByLabel('Show rulers').uncheck()
      await button('Close',rulerDialog).click()
      await monitorRuler.waitFor({state:'hidden'})
      // With no audio or caption rows, preserve the scene strip rather
      // than reserving the height of several absent tracks.
      await p.waitForFunction(()=>{
        const t=document.querySelector('.pm-timeline')
        return t&&t.getBoundingClientRect().height>=150&&t.getBoundingClientRect().height<=170
      })
      assert.equal(await p.locator('.pm-sound').count(),0)
      await click('2D character',p.locator('.pm-start-scene'))
      await stage.waitFor()
      await stage.getByLabel(/Quick direction/).selectOption('greet')
      await field('Time of day').selectOption('sunset')
      await field('Camera').selectOption('pip')
      await field('Lip sync').selectOption('pip')
      await click('Voiceover')
      await field('Import audio file').setInputFiles(speech)
      await p.getByLabel(/I own this recording/).check()
      await choose('edit')
      await choose('animate')
      await click('2D character',p.locator('.lm-actions'))
      await click('Match Voiceover',stage)
      await stage.getByText(/Match again after editing/).waitFor()
      const ruler2D=p.getByRole('slider',{name:'Timeline playhead'})
      const beforeTime=await ruler2D.getAttribute('aria-valuenow')
      const startSpeech=Number(await stage.getByLabel('Speech in (s)',{exact:true}).inputValue())
      const endSpeech=Number(await stage.getByLabel('Speech out (s)',{exact:true}).inputValue())
      await p.evaluate(()=>{window.__speechProbe.starts.length=0;window.__speechProbe.stops.length=0})
      await stage.getByRole('button',{name:'Preview speech · Voiceover',exact:true}).click()
      const stopSpeech=stage.getByRole('button',{name:'Stop speech preview · Voiceover',exact:true})
      await stopSpeech.waitFor()
      await p.waitForFunction(()=>window.__speechProbe.starts[0]?.context.state==='running')
      const scheduled=await p.evaluate(()=>({
        starts:window.__speechProbe.starts.map(({when,offset,bufferDuration})=>({when,offset,bufferDuration})),stops:window.__speechProbe.stops
      }))
      assert.equal(scheduled.starts.length,1,'The selected real voice is the only scheduled audition source')
      assert.ok(Math.abs(scheduled.stops[0].when-scheduled.starts[0].when-(endSpeech-startSpeech))<.025,JSON.stringify(scheduled))
      assert.ok(Math.abs(scheduled.starts[0].offset-startSpeech)<.025,JSON.stringify(scheduled))
      assert.equal(await ruler2D.getAttribute('aria-valuenow'),beforeTime,'Audio audition does not jump or play the picture timeline')
      await stopSpeech.click()
      await stage.getByRole('button',{name:'Preview speech · Voiceover',exact:true}).waitFor()
      await p.waitForFunction(()=>window.__speechProbe.stops.length>=2)
      // Render the very same actual recorded-speech frame with two different
      // visual amplitude settings. Audio untouched; verify native saved state.
      await saveLocal(p,false)
      const speechProjectId=await p.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
      const initialSpeech=await(await p.request.get(base+'/api/projects/'+speechProjectId)).json()
      const first=initialSpeech.pages[0],speechStage=first.timing.stage
      const curve=Array.from(speechStage.speechCurve,s=>parseInt(s,16))
      const interior=curve.slice(1,-1)
      const index=1+interior.indexOf(Math.max(...interior))
      assert.ok(index>0&&index<curve.length-1)
      const local= startSpeech+(endSpeech-startSpeech)*index/(curve.length-1)
      const firstClip=clips.first(),rect=await firstClip.boundingBox()
      await firstClip.click({position:{x:Math.round(rect.width*local/first.duration),y:rect.height/2}})
      const intensity=stage.getByRole('slider',{name:'Speech intensity',exact:true})
      await intensity.fill('0')
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      const mouthCanvas=p.locator('.pm-screen canvas[data-project]')
      const lowFrame=await mouthCanvas.evaluate(c=>c.toDataURL())
      await intensity.fill('70')
      await p.waitForFunction(previous=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==previous,lowFrame)
      await saveLocal(p,false)
      const authoredSpeech=await(await p.request.get(base+'/api/projects/'+speechProjectId)).json()
      const authoredStage=authoredSpeech.pages[0].timing.stage
      assert.equal(authoredStage.speechIntensity,.7)
      for(const key of ['speechCurve','speechArticulation','speechShape','talkFrom','talkUntil'])assert.equal(authoredStage[key],speechStage[key])
      const colours=await stage.evaluate(el=>{
        const bg=q=>getComputedStyle(el.querySelector(q)).backgroundColor
        const choices=['character','action','voice','timing'].map(t=>bg('[data-control-tone='+t+'] :is(select,input[type=number])'))
        const ranges=[el.querySelector('.stage3d-action-speed input'),el.querySelector('[data-control-tone=voice].stage3d-speech-intensity input')].map(n=>({tone:getComputedStyle(n).getPropertyValue('--control-tone').trim(),progress:n.style.getPropertyValue('--control-progress')}))
        const buttons=['match','listen'].map(t=>bg('[data-voice-operation='+t+']'))
        const readable=['[data-control-tone=character] select','[data-control-tone=action] select','[data-voice-operation=match]','[data-voice-operation=listen]'].map(q=>{
          const n=el.querySelector(q),css=getComputedStyle(n),c=document.createElement('canvas');c.width=c.height=1
          const ctx=c.getContext('2d'),lum=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);const rgb=ctx.getImageData(0,0,1,1).data;return [0,1,2].reduce((n,i)=>{const v=rgb[i]/255;return n+(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)*[.2126,.7152,.0722][i]},0)}
          const a=lum(css.color),b=lum(css.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
        })
        return {choices,ranges,buttons,readable}
      })
      assert.equal(new Set(colours.choices).size,4,'Semantic colours distinguish the real character/action/voice/timing fields')
      assert.equal(new Set(colours.ranges.map(x=>x.tone)).size,2,'Action and speech controls have distinct semantic roles')
      assert.ok(colours.ranges[1].progress==='70%'&&parseFloat(colours.ranges[0].progress)>30,'Live progress comes from the actual control values')
      // Native Chromium pseudos do not expose the painted gradient via
      // getComputedStyle. Inspect the actual browser-painted range pixels.
      await p.locator('.toast').waitFor({state:'hidden',timeout:12000})
      const rangeImages=[]
      for(const q of ['.stage3d-action-speed input','[data-control-tone=voice].stage3d-speech-intensity input']){
        rangeImages.push((await stage.locator(q).screenshot()).toString('base64'))
      }
      const painted=await p.evaluate(async images=>Promise.all(images.map(async data=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),ch=>ch.charCodeAt(0))],{type:'image/png'}))
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0)
        const rgb=ctx.getImageData(0,0,canvas.width,canvas.height).data
        const peak=[0,0,0];let count=0
        for(let i=0;i<rgb.length;i+=4){
          const s=Math.max(rgb[i],rgb[i+1],rgb[i+2])-Math.min(rgb[i],rgb[i+1],rgb[i+2])
          if(s<35)continue;count++;for(let c=0;c<3;c++)peak[c]+=rgb[i+c]
        }
        image.close()
        return {count,mean:peak.map(n=>Math.round(n/Math.max(1,count)))}
      })),rangeImages)
      assert.ok(painted.every(x=>x.count>20)&&Math.hypot(...painted[0].mean.map((n,i)=>n-painted[1].mean[i]))>25,'Painted slider colours differ: '+JSON.stringify(painted))
      assert.equal(new Set(colours.buttons).size,2,'Match and Listen use separate purposeful action accents')
      assert.ok(colours.readable.every(r=>r>=4.5),'Readable control text against its actual tinted surface: '+JSON.stringify(colours))
      await options.evaluate(el=>{el.scrollTop=0})
      await p.screenshot({path:out+'/video-2d-speech-'+theme+'.png',animations:'disabled'})
      // The same actual wave pose must visibly change with one actor's
      // action speed; speech curve, scene duration and timeline stay exact.
      const actionFrame=await mouthCanvas.evaluate(c=>c.toDataURL())
      const actionBox=await firstClip.boundingBox()
      await firstClip.click({position:{x:Math.round(actionBox.width*.36/first.duration),y:actionBox.height/2}})
      await p.waitForFunction(previous=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==previous,actionFrame)
      const actionSpeed=stage.getByRole('slider',{name:'Action speed · Maya',exact:true})
      assert.equal(await actionSpeed.inputValue(),'1')
      const frameIndex=await ruler2D.getAttribute('aria-valuenow')
      const baseAction=await mouthCanvas.evaluate(c=>c.toDataURL())
      await actionSpeed.fill('0.75')
      await p.waitForFunction(previous=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==previous,baseAction)
      const slowerAction=await mouthCanvas.evaluate(c=>c.toDataURL())
      await actionSpeed.fill('1.5')
      await p.waitForFunction(previous=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==previous,slowerAction)
      assert.equal(await ruler2D.getAttribute('aria-valuenow'),frameIndex)
      await saveLocal(p,false)
      const savedAction=await(await p.request.get(base+'/api/projects/'+speechProjectId)).json()
      const savedStage=savedAction.pages[0].timing.stage
      assert.equal(savedStage.pipActionSpeed,1.5)
      assert.equal(savedStage.noriActionSpeed,undefined)
      assert.equal(savedAction.pages[0].duration,first.duration)
      for(const key of ['speechCurve','speechArticulation','speechShape','talkFrom','talkUntil','speechIntensity','camera','move'])assert.equal(savedStage[key],authoredStage[key])
      await p.screenshot({path:out+'/video-2d-action-speed-'+theme+'.png',animations:'disabled'})
      await ruler2D.press('Home')
      await click('Play')
      await p.waitForFunction(()=>Number(document.querySelector('.pm-ruler').getAttribute('aria-valuenow'))>=8)
      await click('Pause')
      await shot('video-2d-creation')
      await click('Keyframes')
      await click('Add keyframe')
      await button('Remove keyframe').waitFor()
      await add('Doodle')
      await choose('doodle')
      await click('Draw an illustration',options)
      const gallery=p.locator('.pm-draw-gallery')
      await gallery.getByRole('searchbox').fill('moon')
      await gallery.getByRole('button',{name:/Crater moon/i}).first().click()
      await openVideoGroups(p,'Timing')
      await field('Animation duration').fill('1.4')
      await openVideoGroups(p,'Drawing hand')
      await click('Choose hand')
      await click('Stylus')
      await click('Choose hand')
      const playhead=p.getByRole('slider',{name:'Timeline playhead'})
      await playhead.press('Home')
      // Seek through the real timeline beyond the 1.4s drawing duration.
      // Capture a completed drawing, not a transient start/hand-only frame.
      for(let n=0;n<8;n++)await playhead.press('PageUp')
      await shot('video-doodle-creation')
      await choose('edit')
      await click('New scene')
      await choose('3d')
      await click('Two characters',options)
      await stage.getByLabel(/Quick direction/).selectOption('present')
      await field('Camera').selectOption('pair')
      await field('Time of day').selectOption('sunset')
      const duoSpeeds=stage.getByRole('slider',{name:/Action speed · /})
      assert.equal(await duoSpeeds.count(),2)
      assert.equal(await duoSpeeds.first().inputValue(),'1')
      await duoSpeeds.nth(1).fill('0.75')
      assert.equal(await duoSpeeds.first().inputValue(),'1')
      assert.equal(await duoSpeeds.nth(1).inputValue(),'0.75')
      await p.locator('.pv-device').click()
      await p.getByText('Minimum',{exact:true}).waitFor()
      await click('Continue',p.locator('.pv-device-body'))
      await p.getByRole('slider',{name:'Timeline playhead'}).press('PageUp')
      await shot('video-3d')
      assert.equal(await clips.count(),3)
      await saveLocal(p,false)
      const [row]=await (await p.request.get(base+'/api/projects')).json()
      const doc=await (await p.request.get(base+'/api/projects/'+row.id)).json()
      const [cast,doodle,duo]=doc.pages
      assert.ok(cast.timing.stage.speechCurve)
      assert.equal(cast.timing.stage.speechIntensity,.7)
      assert.equal(cast.timing.stage.pipActionSpeed,1.5)
      assert.ok(cast.timing.keys.length)
      assert.equal(cast.timing.stage.setting,'illustrated')
      assert.ok(doodle.layers.some(l=>l.motion?.handAssetId==='stylus'&&l.motion.drawDuration===1400))
      assert.equal(duo.timing.stage.camera,'pair')
      assert.equal(duo.timing.stage.pipActionSpeed,undefined)
      assert.equal(duo.timing.stage.noriActionSpeed,.75)
      await p.reload()
      await clips.nth(2).waitFor()
      await choose('edit')
      await clips.first().click()
      await choose('animate')
      assert.equal(await clips.count(),3)
      // The selected saved illustrated character enters its actual inspector,
      // rather than an empty generic Layers pane. Both tools remain reachable.
      await stage.waitFor()
      const character=options.getByRole('button',{name:'Character settings',exact:true})
      assert.equal(await character.getAttribute('aria-pressed'),'true')
      await stage.getByLabel(/Quick direction/).waitFor()
      await options.getByRole('button',{name:'Layer animation',exact:true}).click()
      assert.equal(await stage.isVisible(),false)
      await character.click()
      await stage.getByLabel(/Quick direction/).waitFor()
      // Selecting a primary mode must retain its identity and speech controls
      // in the same desktop view, rather than scrolling a tall fold under
      // sticky tabs. The original match operation remains accessible.
      assert.equal(await stage.getByRole('slider',{name:'Speech intensity',exact:true}).inputValue(),'70')
      assert.equal(await stage.getByRole('slider',{name:'Action speed · Maya',exact:true}).inputValue(),'1.5')
      const primary=[stage.getByLabel('Character 1',{exact:true}),stage.getByLabel('Action · Maya',{exact:true}),stage.getByLabel('Lip sync',{exact:true}),stage.getByLabel('Speech in (s)',{exact:true}),button('Match Voiceover',stage)]
      for(const field of primary){
        await field.waitFor()
        assert.ok(await field.evaluate(el=>{const panel=el.closest('.pm-options'),tabs=panel.querySelector('.pm-tabs'),r=el.getBoundingClientRect(),p=panel.getBoundingClientRect(),t=tabs.getBoundingClientRect();return r.top>=Math.max(p.top,t.bottom)-1&&r.bottom<=p.bottom+1}),'Primary character/speech control visible without scrolling')
      }
      await stage.getByLabel(/Quick direction/).scrollIntoViewIfNeeded()
      await stage.getByLabel('Camera',{exact:true}).waitFor()
      await options.evaluate(el=>{el.scrollTop=0})
      // Capture the same persisted three real scenes in each authored mode,
      // not three unrelated blank projects or counterfeit timeline strips.
      await shot('video-2d')
      await choose('edit')
      await clips.nth(1).click()
      await choose('doodle')
      assert.equal(await clips.nth(1).getAttribute('aria-pressed'),'true')
      await shot('video-doodle')
      // Open the actual authored draw settings; the approved reference shows
      // these controls rather than the collapsed overview. Do not invent
      // titles, artwork or extra tracks to fill out a reference raster.
      await openVideoGroups(p,'Timing','Stroke & fill')
      assert.equal(await field('Animation duration').inputValue(),'1.4')
      await field('Weight').selectOption('custom')
      await field('Stroke width').fill('4')
      await field('Stroke width').press('Enter')
      await field('Stroke width').waitFor({state:'visible'})
      await shot('video-doodle-settings')
      await saveLocal(p,false)
      const id=await p.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
      const source=await (await p.request.get(base+'/api/projects/'+id)).json()
      const drawing=source.pages[1].layers.find(l=>l.motion?.handAssetId==='stylus')
      assert.equal(drawing.motion.drawDuration,1400)
      assert.equal(drawing.motion.strokeWidth,4)
      // A second genuine project proves a complete educational process, not a
      // one-icon fixture. The published local creative starter has three
      // editable illustrated steps and authored timing, not screenshot art.
      await p.goto(base+'/#create')
      await p.locator('.cg-card').filter({hasText:'Draw a process'}).click()
      const [created]=await Promise.all([
        p.waitForResponse(res=>res.request().method()==='PUT'&&res.url().startsWith(base+'/api/projects/')),
        click('Open a copy')
      ])
      assert.ok(created.ok())
      const {id:processId}=await created.json()
      const processProject=await(await p.request.get(base+'/api/projects/'+processId)).json()
      assert.equal(processProject.format,'landscape')
      const processPage=processProject.pages[0]
      assert.equal(processPage.timing.effect,'Line reveal')
      assert.ok(processPage.layers.filter(l=>l.kind==='element'&&l.name==='Icon').length===3)
      assert.ok(processPage.layers.some(l=>l.window?.start>0))
      await p.locator('.sv-modes [data-stage="video"]').click()
      await choose('doodle')
      const vector=processPage.layers.find(l=>l.kind==='element'&&l.elementId===110)
      assert.ok(vector)
      // The implicit label contains the actual option names for getByLabel;
      // the native combobox accessible name is the stable control label.
      const target=options.getByRole('combobox',{name:'Animation target',exact:true})
      await target.selectOption(vector.id)
      assert.equal(await target.inputValue(),vector.id)
      await openVideoGroups(p,'Drawing hand')
      await click('Draw by hand')
      await openVideoGroups(p,'Timing')
      const start=Number((vector.window.start*processPage.duration).toFixed(3))
      await field('Start time').fill(String(start));await field('Start time').press('Enter')
      await field('Animation duration').fill('1.4');await field('Animation duration').press('Enter')
      await saveLocal(p,false)
      const updated=await(await p.request.get(base+'/api/projects/'+processId)).json()
      const authored=updated.pages[0].layers.find(l=>l.id===vector.id)
      assert.equal(authored.motion.presenterEnabled,true)
      assert.equal(authored.motion.interactionType,'draw_trace')
      assert.equal(authored.motion.drawDuration,1400)
      assert.equal(authored.motion.startTime,Math.round(start*1000))
      // Observe native rendered process, preserve the actual vector layers
      // and original timing of the other steps. This is a browser proof,
      // not a claim that any reference music or native GPU output exists.
      const processRuler=p.getByRole('slider',{name:'Timeline playhead'})
      const art=p.locator('.pm-screen canvas[data-project]')
      const snapshot=()=>art.evaluate(canvas=>canvas.toDataURL())
      await processRuler.press('Home');await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      const initial=await snapshot()
      for(let n=0;n<9;n++)await processRuler.press('PageUp')
      await p.waitForFunction(previous=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==previous,initial)
      await openVideoGroups(p,'Timing','Stroke & fill')
      await p.evaluate(()=>document.fonts.ready)
      await p.screenshot({path:out+'/video-doodle-process-'+theme+'.png',animations:'disabled'})
      // Retain the old single-page proof, then reopen a distinct six-scene
      // 30-second educational film through the real local API and editor.
      const narratedProject=processFilm(updated)
      const write=await p.request.put(base+'/api/projects/'+processId,{data:narratedProject})
      assert.ok(write.ok(),await write.text())
      await p.reload()
      await clips.nth(5).waitFor()
      assert.deepEqual(await clips.locator('.pm-scene-title').allTextContents(),chapterTitles)
      await processRuler.press('Home')
      await click('Audio settings')
      await addAudio(p,'Voiceover')
      await field('Import audio file').setInputFiles(narrated)
      await p.getByLabel(/I own this recording/).check()
      const voice=p.locator('.pm-sound[data-slot="voice"]')
      await voice.locator('svg path').waitFor()
      assert.ok(await voice.locator('svg').evaluate(el=>parseFloat(el.style.width)>=99.9),'Actual 30s scene-aligned speech source')
      const interval=await voice.locator('.pm-audio-clip').evaluate(el=>[Number(el.dataset.start),Number(el.dataset.end)])
      assert.deepEqual(interval,[0,30])
      // Reuse the user's bundled local instrumental through the actual
      // library command; no new recording/provider fetch. The bed stays
      // subordinate to the real scene-aligned speech.
      await addAudio(p,'Music')
      await click('Use music')
      const bed=p.locator('.pm-sound[data-slot="soundtrack"]')
      await bed.locator('svg path').waitFor()
      assert.deepEqual(await bed.locator('.pm-audio-clip').evaluate(el=>[Number(el.dataset.start),Number(el.dataset.end)]),[0,30])
      await openVideoGroups(p,'Volume & playback')
      const bedGain=p.getByRole('slider',{name:'Volume',exact:true})
      await bedGain.fill('18')
      assert.equal(await bedGain.inputValue(),'18')
      const overview=clips.nth(1)
      const at=async seconds=>{
        const r=await overview.boundingBox()
        await overview.click({position:{x:Math.round(r.width*seconds/6),y:r.height/2}})
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      }
      await at(2.12)
      await choose('doodle')
      assert.equal(await overview.getAttribute('aria-pressed'),'true')
      const overviewPage=narratedProject.pages[1]
      const selectedVector=overviewPage.layers.find(l=>l.kind==='element'&&l.elementId===110)
      assert.ok(selectedVector)
      const drawingTarget=options.getByRole('combobox',{name:'Animation target',exact:true})
      await drawingTarget.selectOption(selectedVector.id)
      await openVideoGroups(p,'Drawing hand')
      await click('Draw by hand')
      await openVideoGroups(p,'Timing','Stroke & fill')
      await field('Start time').fill('1.5');await field('Start time').press('Enter')
      await field('Animation duration').fill('1.5');await field('Animation duration').press('Enter')
      await saveLocal(p,false)
      const finalFilm=await(await p.request.get(base+'/api/projects/'+processId)).json()
      assert.deepEqual(finalFilm.pages.map(page=>page.duration),chapterDurations)
      const finalVector=finalFilm.pages[1].layers.find(l=>l.id===selectedVector.id)
      assert.equal(finalVector.motion.interactionType,'draw_trace')
      assert.equal(finalVector.motion.startTime,1500)
      assert.equal(finalVector.motion.drawDuration,1500)
      assert.deepEqual(finalFilm.narrationScript.en,chapterSpeech)
      // Compare before, active trace and settled frames from the exact same
      // scene. Do not confuse a rendered waveform or hand alone with artwork.
      await at(.7);const beforeDraw=await snapshot()
      await at(2.12);await p.waitForFunction(before=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==before,beforeDraw)
      const midDraw=await snapshot()
      assert.equal(await overview.getAttribute('aria-pressed'),'true')
      await openVideoGroups(p,'Timing','Stroke & fill')
      const drawingFold=options.locator('details[open]>summary[aria-label="Drawing hand"]')
      if(await drawingFold.count())await drawingFold.click()
      await p.locator('.toast').waitFor({state:'hidden'})
      await p.evaluate(()=>document.fonts.ready)
      await p.screenshot({path:out+'/video-doodle-narrated-process-'+theme+'.png',animations:'disabled'})
      await at(4.3);await p.waitForFunction(before=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==before,midDraw)
      assert.notEqual(await snapshot(),beforeDraw,'Actual completed trace changes the scene pixels')
      // All six real thumbnail-bearing cuts, and source waveform, exist
      // alongside the mid-frame capture, not an overlaid reference raster.
      assert.equal(await clips.count(),6)
      assert.equal(await p.locator('.pm-sound').count(),2)
      assert.deepEqual(errors,[])
    }catch(err){
      await shot('failed').catch(()=>{})
      console.log(errors,(await options.innerText({timeout:1000}).catch(()=>'' )).slice(0,420))
      throw err
    }finally{await p.close()}
  }
}finally{await browser.close()}
