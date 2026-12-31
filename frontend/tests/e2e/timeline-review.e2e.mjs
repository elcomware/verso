import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {saveLocal} from '../helpers/save-local.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'

const out=process.env.STUDIO_RESULTS
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
await mkdir(out,{recursive:true})
const clip=out+'/workshop.webm'
execFileSync('ffmpeg',['-v','error','-y','-loop','1','-framerate','15','-i',
  'src/features/creative/posterProofs/showcase-in-good-hands-en.webp',
  '-f','lavfi','-i','anoisesrc=duration=6:amplitude=0.01:seed=42:sample_rate=48000',
  '-t','6','-pix_fmt','yuv420p','-c:v','libvpx','-threads','2','-deadline','realtime','-c:a','libopus',clip])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER??undefined})
const desktop={width:1480,height:960}
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({hasTouch:true,colorScheme:theme,deviceScaleFactor:2,viewport:desktop})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(10000)
    const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const field=name=>page.getByLabel(name,{exact:true})
    const clips=page.locator('.pm-clip')
    const bar=page.locator('.vm-clip-actions')
    const shot=async name=>{
      await page.evaluate(()=>document.fonts.ready)
      await reviewShot(page, {path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    try{
      await page.goto(base+'/#videos')
      await btn('Blank video',page.locator('.new-title')).click()
      await page.locator('.pm-monitor').waitFor()
      await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
      await openVideoGroups(page,'Clip timing')
      await field('Trim start').waitFor()
      await btn('Duplicate clip').click()
      assert.equal(await clips.count(),2)
      await clips.first().click()
      await openVideoGroups(page,'Clip timing')
      await shot('video')
      await reviewPhone(page)
      if(await btn('Done').isVisible())await btn('Done').tap()
      await bar.waitFor()
      const tap=async label=>btn(label,bar).tap()
      await tap('Crop')
      await field('Zoom').fill('120')
      await btn('Done').tap()
      await tap('Speed')
      await field('Speed').fill('1.25')
      await btn('Done').tap()
      await tap('Audio')
      await btn('Include clip sound').tap()
      await field('Clip volume').fill('60')
      await btn('Done').tap()
      await tap('Copy')
      assert.equal(await clips.count(),3)
      await tap('Delete')
      assert.equal(await clips.count(),2)
      await clips.first().tap()
      if(await btn('Done').isVisible())await btn('Done').tap()
      const ruler=page.getByRole('slider',{name:'Timeline playhead'})
      await ruler.press('Home')
      await ruler.press('PageUp')
      await ruler.press('PageUp')
      await shot('timeline-mobile')
      await tap('Split')
      assert.equal(await clips.count(),3)
      await btn('Timeline controls').tap()
      await field('Timeline zoom').fill('3')
      await btn('Timeline controls').tap()
      await page.waitForFunction(()=>{const el=document.querySelector('.pm-scroll');return el.scrollWidth>el.clientWidth})
      const scroll=page.locator('.pm-scroll')
      await scroll.evaluate(el=>{el.scrollLeft=130})
      assert.ok(await scroll.evaluate(el=>el.scrollLeft>0))
      for(const width of [320,360,390]){
        await page.setViewportSize({width,height:740})
        assert.ok(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().bottom<=innerHeight+1))
      }
      await page.setViewportSize(desktop)
      await saveLocal(page)
      await page.reload()
      await clips.nth(2).waitFor()
      const rows=await (await page.request.get(base+'/api/projects')).json()
      const doc=await (await page.request.get(base+'/api/projects/'+rows[0].id)).json()
      assert.equal(doc.pages.length,3)
      const timing=doc.pages[0].timing
      assert.ok(timing.source)
      assert.equal(timing.speed,1.25)
      assert.equal(timing.crop.zoom,1.2)
      assert.ok(doc.pages.some(p=>p.timing?.clipGain===.6))
      assert.deepEqual(errors,[])
    }catch(e){await shot('failure').catch(()=>{});console.log(errors);throw e}
    finally{await page.close()}
  }
}finally{await browser.close()}
