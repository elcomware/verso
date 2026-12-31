import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const speech=out+'/speech.wav'
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','flite=text=Light travels in straight lines.:voice=slt','-ar','48000','-y',speech])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{
  for(const theme of ['light','dark']){
    const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,deviceScaleFactor:2,serviceWorkers:'block'})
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
      await choose('animate')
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
      await click('Play')
      await p.waitForFunction(()=>Number(document.querySelector('.pm-ruler').getAttribute('aria-valuenow'))>=8)
      await click('Pause')
      await shot('video-2d')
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
      await shot('video-doodle')
await choose('edit')
      await click('New scene')
      await choose('3d')
      await click('Two characters',options)
      await stage.getByLabel(/Quick direction/).selectOption('present')
      await field('Camera').selectOption('pair')
      await field('Time of day').selectOption('sunset')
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
      assert.ok(cast.timing.keys.length)
      assert.equal(cast.timing.stage.setting,'illustrated')
      assert.ok(doodle.layers.some(l=>l.motion?.handAssetId==='stylus'&&l.motion.drawDuration===1400))
      assert.equal(duo.timing.stage.camera,'pair')
      await p.reload()
      await clips.nth(2).waitFor()
      await choose('edit')
      await clips.first().click()
      await choose('animate')
      assert.equal(await clips.count(),3)
      assert.deepEqual(errors,[])
    }catch(err){
      await shot('failed').catch(()=>{})
      console.log(errors,(await options.innerText({timeout:1000}).catch(()=>'' )).slice(0,420))
      throw err
    }finally{await p.close()}
  }
}finally{await browser.close()}
