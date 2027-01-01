import {blankPage,createProject} from '../../src/features/projects/model.ts'
import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {saveLocal} from '../helpers/save-local.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'

const out=process.env.STUDIO_RESULTS
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
await mkdir(out,{recursive:true})
const clip=out+'/workshop.webm'
// Use the source photograph, not a flattened portrait with a clipped title.
const starter=JSON.parse(await readFile('../assets/builtin/starters/posters/showcase-in-good-hands/project.json','utf8'))
const photo=starter.pages[0].layers.find(layer=>layer.name==='Woodworking').photo
const still=out+'/workshop.jpg'
await writeFile(still,Buffer.from(photo.split(',')[1],'base64'))
execFileSync('ffmpeg',['-v','error','-y','-loop','1','-framerate','15','-i',
  still,
  '-f','lavfi','-i','anoisesrc=duration=6:amplitude=0.01:seed=42:sample_rate=48000',
  '-t','6','-vf','scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720','-pix_fmt','yuv420p','-c:v','libvpx','-threads','2','-deadline','realtime','-c:a','libopus',clip])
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
      // Match the approved desktop composition without changing the blank-video default.
      const project={...createProject(),pages:[{...blankPage(),light:false}],name:'In Good Hands',format:'landscape',videoProject:true,contentType:'video'}
      const saved=await page.request.put(base+'/api/projects/'+project.id,{data:project})
      assert.ok(saved.ok(),await saved.text())
      await page.goto(base+'/#motion')
      await page.locator('.pm-monitor').waitFor()
      await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
      await openVideoGroups(page,'Clip timing')
      await field('Trim start').waitFor()
      await clips.first().dblclick()
      await field('Scene text').fill('In Good\nHands')
      await page.locator('.pm-options .pm-tabs').getByText('Video',{exact:true}).click()
      await btn('Duplicate clip').click()
      assert.equal(await clips.count(),2)
      await clips.first().click()
      await openVideoGroups(page,'Clip timing')
      for(const clip of await clips.all()){
        const strip=clip.locator('.vm-filmstrip[data-ready]')
        await strip.waitFor()
        assert.ok(Number(await strip.getAttribute('data-frame-count'))>=1,'Only real decoded frame cells')
        assert.ok(await strip.evaluate(canvas=>{
          const count=Number(canvas.dataset.frameCount)
          if(count===1)return true
          const ctx=canvas.getContext('2d'), x=canvas.width/count
          const px=n=>ctx.getImageData(n,canvas.height/2,1,1).data
          const sum=p=>p[0]+p[1]+p[2]
          return sum(px(x))<sum(px(x+3)) || sum(px(x-1))<sum(px(x-4))
        }),'An actual sampled-frame seam separates neighbouring footage cells')
        const durationLabel=clip.locator('.pm-scene-info small')
        assert.equal(await durationLabel.evaluate(el=>getComputedStyle(el).color),'rgb(245, 247, 246)',
          'Duration remains legible on the dark filmstrip label in both themes')
        assert.ok((await strip.boundingBox()).width>=(await clip.boundingBox()).width-6)
        assert.ok(await strip.evaluate(c=>{
          const ctx=c.getContext('2d')
          return [0.05,0.5,0.95].every(x=>ctx.getImageData(x*c.width,c.height/2,1,1).data[3]===255)
        }),'Decoded frames cover the whole cut')
      }
      await shot('video')
      assert.equal((await page.locator('.pe-head').boundingBox()).height,62)
      // Owner-approved full left workspace rail occupies its own column.
      const rail=await page.locator('.pm-root > .sv-stage[data-dock=left]').boundingBox()
      const workspace=await page.locator('.pe-work').boundingBox()
      assert.ok(rail.height>rail.width&&Math.abs(workspace.x-(rail.x+rail.width))<=2,'Docked rail must not overlap the editing workspace')
      assert.ok((await page.locator('.pm-timeline').boundingBox()).height<=180,'A timeline without audio tracks stays compact')
      const monitor=await page.locator('.pm-screen canvas').boundingBox()
      const modes=await page.locator('.vm-band').boundingBox()
      const tools=await page.locator('.pm-monitor .pe-tools').boundingBox()
      assert.ok(monitor.height>=458,'Landscape preview should use the space above the monitor controls')
      assert.ok(modes.x>=rail.x && modes.x+modes.width<=rail.x+rail.width+1,'Video modes belong in the dedicated left rail')
      assert.ok(modes.y>=rail.y && tools.y>=monitor.y+monitor.height)
      assert.ok(await page.locator('.sv-stage .vm-modes button:visible').count()===4)
      assert.equal(await page.locator('.pm-bin .pm-audio').count(),0,'Duplicate audio card removed on wide screens')
      assert.ok(await page.locator('.sv-stage button[title=Mixer]').isVisible())
      assert.ok(await page.locator('.sv-stage button[title="Edit captions"]').isVisible())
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
