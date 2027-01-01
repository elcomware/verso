import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const out=process.env.STUDIO_RESULTS,base='http://127.0.0.1:'+process.env.STUDIO_PORT
await mkdir(out,{recursive:true})
const files=['red','blue'].map(color=>{
  const file=out+'/'+color+'.webm'
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=${color}:s=320x240:r=30:d=4`,'-c:v','libvpx','-threads','2','-deadline','realtime',file])
  return file
})
const identities=await Promise.all(files.map(async f=>createHash('sha256').update(await readFile(f)).digest('hex')))
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},deviceScaleFactor:2,serviceWorkers:'block'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(18000)
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
 const inspector=page.locator('.pm-options'),clips=page.locator('.pm-clip'),ruler=page.getByRole('slider',{name:'Timeline playhead'})
 await page.goto(base+'/#videos');await button('Blank video',page.locator('.new-title')).click();await page.locator('.sv-modes [data-stage="video"]').click()
 await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(files)
 await clips.nth(1).waitFor()
 const trim=async(which,from,to)=>{
   await clips.nth(which).click();await openVideoGroups(page,'Clip timing');await button('Open clip trimmer',inspector).click()
   const pop=page.getByRole('dialog',{name:'Trim clip',exact:true});await pop.locator('canvas[data-ready=true]').waitFor()
   await pop.getByLabel('In point',{exact:true}).fill(String(from));await pop.getByLabel('Out point',{exact:true}).fill(String(to));await button('Apply trim',pop).click()
 }
 await clips.first().click();await openVideoGroups(page,'Clip timing');assert.equal(await button('Roll cut with next clip',inspector).count(),0,'Full adjacent sources have no spare cut interval')
 await trim(0,0,3);await trim(1,1,4)
 await clips.first().click();await openVideoGroups(page,'Clip timing');await ruler.press('Home');await ruler.press('PageUp')
 const max=await ruler.getAttribute('aria-valuemax'),frame=await ruler.getAttribute('aria-valuenow')
 await saveLocal(page,false)
 const summaries=await (await page.request.get(base+'/api/projects')).json(),id=summaries[0].id
 const get=async()=>await(await page.request.get(base+'/api/projects/'+id)).json()
 const before=await get();assert.deepEqual(before.pages.map(g=>[g.duration,g.timing.start,g.timing.source.sha256]),[[3,0,identities[0]],[3,1,identities[1]]])
 const open=button('Roll cut with next clip',inspector);await open.click()
 const pop=page.getByRole('dialog',{name:'Roll cut',exact:true}),delta=pop.getByLabel('Move cut (seconds)',{exact:true}),apply=button('Apply roll',pop)
 await pop.getByText(/Both original videos verified/).waitFor();assert.equal(await apply.isDisabled(),true)
 assert.equal(await pop.locator('video').count(),2)
 await delta.fill('1.1');assert.equal(await apply.isDisabled(),true,'No cut outside source')
 await button('Reset',pop).click();await delta.fill('.5');await pop.getByText(/Both original videos verified/).waitFor()
 assert.match(await pop.locator('output').innerText(),/00:03.00 → 00:03.50.*6.0 s/)
 await page.screenshot({path:out+'/video-roll-'+theme+'.png',animations:'disabled'})
 for(const viewport of [{width:390,height:844},{width:320,height:640}]){
   await page.setViewportSize(viewport);await apply.scrollIntoViewIfNeeded()
   assert.ok(await pop.evaluate(d=>d.scrollWidth<=d.clientWidth+1));assert.ok(await apply.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'Apply roll reachable on phone')
 }
 await page.setViewportSize({width:1480,height:960});await button('Cancel',pop).click();await open.click();await delta.fill('.5');await pop.getByText(/Both original videos verified/).waitFor();await apply.click()
 assert.equal(await ruler.getAttribute('aria-valuemax'),max);assert.equal(await ruler.getAttribute('aria-valuenow'),frame)
 await saveLocal(page,false)
 const expected=[{...before.pages[0],duration:3.5},{...before.pages[1],duration:2.5,timing:{...before.pages[1].timing,start:1.5}}]
 assert.deepEqual((await get()).pages,expected)
 await button('Undo').click();await saveLocal(page,false);assert.deepEqual((await get()).pages,before.pages)
 await button('Redo').click();await saveLocal(page,false);assert.deepEqual((await get()).pages,expected)
 await page.getByTitle('Export',{exact:true}).first().click();const output=page.locator('dialog.export-design')
 await output.getByLabel('Resolution',{exact:true}).selectOption('0.25');await output.getByLabel('Frame rate',{exact:true}).selectOption('24');await output.getByLabel('File name',{exact:true}).fill('roll-'+theme)
 const pending=page.waitForEvent('download',{timeout:90000});pending.catch(()=>{});await button('Save MP4',output).click();const download=await pending,path=out+'/'+download.suggestedFilename();await download.saveAs(path)
 const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,nb_frames','-of','json',path])).streams[0]
 assert.deepEqual([stream.width,stream.height,stream.codec_name,stream.nb_frames],[270,480,'h264','144'])
 function sample(at,channel){const pix=execFileSync('ffmpeg',['-v','error','-ss',String(at),'-i',path,'-frames:v','1','-vf','format=rgb24,crop=8:8:131:236','-f','rawvideo','pipe:1']);let count=0;for(let i=0;i<pix.length;i+=3){if(pix[i+channel]>pix[i+(channel===0?2:0)]+70&&pix[i+channel]>pix[i+1]+70)count++}assert.ok(count>=60,`Actual output at ${at}, expected color channel ${channel}, got ${count}`)}
 sample(3.25,0);sample(3.75,2);assert.deepEqual(errors,[]);await page.close()
}}finally{await browser.close()}
