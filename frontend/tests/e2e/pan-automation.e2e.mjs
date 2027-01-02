// Original isolated diagnostic tone; real moving stereo balance in preview and AAC.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const file=out+'/Automation diagnostic.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=.2*sin(2*PI*440*t):s=48000:d=3',file])
const bytes=await readFile(file),hash=createHash('sha256').update(bytes).digest('hex')
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},serviceWorkers:'block'})
 page.setDefaultTimeout(20000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 await page.addInitScript(()=>{
  window.gainProbe=[]
  const create=AudioContext.prototype.createGain
  AudioContext.prototype.createGain=function(){
   const node=create.call(this),analyser=this.createAnalyser();analyser.fftSize=2048;node.connect(analyser)
   const events=[]
   for(const method of ['setValueAtTime','linearRampToValueAtTime']){
    const original=node.gain[method].bind(node.gain)
    node.gain[method]=(value,time)=>{events.push({value,time,method});return original(value,time)}
   }
   window.gainProbe.push({node,analyser,events})
   return node
  }
 })
 const btn=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
 await page.goto(base+'/#videos');await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click();await btn('Write a title').click();await page.getByLabel('Scene text',{exact:true}).fill('Stereo balance automation proof');await btn('Audio settings').click();await addAudio(page,'Voiceover')
 await page.getByLabel('Import audio file',{exact:true}).setInputFiles(file)
 await page.getByRole('checkbox',{name:/I own this recording/}).check()
 const track=page.locator('.pm-sound[aria-label$=" · Automation diagnostic.wav"]');await track.click()
 await openVideoGroups(page,'Balance curve')
 const curve=page.locator('.pm-pan-curve'),playhead=page.getByRole('slider',{name:'Timeline playhead'})
 await playhead.press('Home')
 for(const [time,gain] of [[0,-100],[1,-100],[2,100],[3,100]]){
  if(time)await playhead.press('PageUp')
  await btn('Add at playhead',curve).click()
  const field=curve.getByRole('spinbutton',{name:'Point balance value',exact:true})
  await field.fill(String(gain));await field.press('Enter')
  assert.equal(Number(await field.inputValue()),gain)
 }
 await curve.getByLabel('Source point',{exact:true}).selectOption('1')
 const sourceTime=curve.getByRole('spinbutton',{name:'Balance point time',exact:true});await sourceTime.fill('1.05');await sourceTime.press('Enter')
 assert.equal(Number(await sourceTime.inputValue()),1.05)
 await sourceTime.fill('1');await sourceTime.press('Enter')
 const entries=await curve.getByLabel('Source point',{exact:true}).locator('option').allTextContents()
 assert.equal(entries.length,4);assert.match(entries[0],/0\.000 s · -100%/);assert.match(entries[1],/1\.000 s · -100%/);assert.match(entries[2],/2\.000 s · 100%/)
 await btn('Apply',curve).click();await curve.getByText('4 points',{exact:true}).waitFor()
 await btn('Undo').click();await curve.getByText('Off',{exact:true}).waitFor()
 await btn('Redo').click();await curve.getByText('4 points',{exact:true}).waitFor()
 await saveLocal(page,false);await page.reload();await track.waitFor();await track.click()
 await openVideoGroups(page,'Balance curve','Audio source')
 assert.deepEqual(await curve.getByLabel('Source point',{exact:true}).locator('option').allTextContents(),entries)
 const original=await page.locator('.pm-audio-source audio').evaluate(async el=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await(await fetch(el.src)).arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join(''))
 assert.equal(original,hash)
 await curve.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/balance-curve-'+theme+'.png',animations:'disabled'})
 await page.setViewportSize({width:390,height:844})
 if(!await curve.isVisible())await btn('Edit · Voiceover').click()
 await openVideoGroups(page,'Balance curve')
 await curve.scrollIntoViewIfNeeded()
 assert.ok(await curve.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 const context=page.locator('.pm-context-line>small');assert.ok(await context.evaluate(el=>getComputedStyle(el).whiteSpace==='nowrap'&&el.scrollWidth<=el.clientWidth+1))
 await page.screenshot({path:out+'/balance-curve-phone-'+theme+'.png',animations:'disabled'})
 await btn('Apply',curve).scrollIntoViewIfNeeded();assert.ok(await btn('Apply',curve).isVisible())
 await page.screenshot({path:out+'/balance-curve-phone-controls-'+theme+'.png',animations:'disabled'})
 const done=page.locator('.pm-options').getByRole('button',{name:'Done',exact:true});if(await done.isVisible())await done.click()
 await page.setViewportSize({width:1480,height:960})
 await btn('Mixer').click();const mixer=page.locator('.vm-mixer');assert.equal(await mixer.getByRole('slider',{name:'Pan · Voiceover',exact:true}).isEnabled(),false)
 await playhead.press('Home');await btn('Play mix',mixer).click()
 await page.waitForFunction(()=>window.gainProbe.some(p=>p.events.length>=5&&p.events[0].value===1&&p.events.at(-1).value===0)&&window.gainProbe.some(p=>p.events.length>=5&&p.events[0].value===0&&p.events.at(-1).value===1))
 const rms=()=>page.evaluate(()=>{
   const pair=[1,0].map(first=>window.gainProbe.findLast(p=>p.events.length>=5&&p.events[0].value===first&&p.events.at(-1).value===1-first))
   return pair.map(p=>{const data=new Float32Array(p.analyser.fftSize);p.analyser.getFloatTimeDomainData(data)
     return Math.sqrt(data.reduce((sum,v)=>sum+v*v,0)/data.length)})
 })
 await page.waitForTimeout(450);const early=await rms()
 await page.waitForTimeout(1790);const late=await rms()
 assert.ok(early[0]>.05&&early[1]<early[0]/20&&late[1]>.05&&late[0]<late[1]/20,JSON.stringify({early,late}))
 if(await btn('Pause',mixer).isVisible())await btn('Pause',mixer).click()
 await btn('Close mixer',mixer).click()
 await page.getByTitle('Export',{exact:true}).first().click()
 const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
 await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
 await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
 const pending=page.waitForEvent('download',{timeout:90000});pending.catch(()=>{})
 await btn('Save MP4',output).click();const dl=await pending,path=out+'/pan-automation-'+theme+'.mp4';await dl.saveAs(path)
 const decoded=(at)=>{const pcm=execFileSync('ffmpeg',['-v','error','-ss',String(at),'-i',path,'-t','0.4','-vn','-ac','2','-ar','48000','-f','f32le','-']);const sum=[0,0]
  for(let n=0;n<pcm.length;n+=8){for(let ch=0;ch<2;ch++){const v=pcm.readFloatLE(n+4*ch);sum[ch]+=v*v}}
  return sum.map(v=>Math.sqrt(v/(pcm.length/8)))}
 const pcmEarly=decoded(.3),pcmLate=decoded(2.25)
 assert.ok(pcmEarly[0]>.025&&pcmEarly[1]<pcmEarly[0]/10&&pcmLate[1]>.025&&pcmLate[0]<pcmLate[1]/10,JSON.stringify({pcmEarly,pcmLate}))
 await page.getByRole('dialog',{name:'Video exported'}).getByRole('button',{name:'Done',exact:true}).click()
 await page.getByTitle('Export',{exact:true}).first().click()
 const format=page.getByRole('button',{name:'MP4 motion · Format',exact:true}),backup=page.getByRole('button',{name:/^Portable backup/})
 await format.or(backup).first().waitFor();if(await format.isVisible())await format.click();await backup.click()
 const event=page.waitForEvent('download');await btn('Save backup').click()
 const archive=out+'/automation-'+theme+'.verso';await(await event).saveAs(archive)
 const zip=unzipSync(new Uint8Array(await readFile(archive)))
 assert.deepEqual(Buffer.from(zip['media/voice']),bytes)
 const inventory=JSON.parse(Buffer.from(zip['manifest.json']))
 assert.deepEqual(inventory.voice.panCurve,[{at:0,pan:-1},{at:1,pan:-1},{at:2,pan:1},{at:3,pan:1}])
 assert.deepEqual(errors,[])
 console.log(theme,JSON.stringify({hash,early,late,pcmEarly,pcmLate,curve:inventory.voice.panCurve}))
 await page.close()
}}finally{await browser.close()}
