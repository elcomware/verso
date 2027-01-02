// Real mixer bus: distinct original diagnostic recordings, true WebAudio
// graph and decoded H.264 output, saved project control and undo/redo.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {unzipSync} from 'fflate'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const files=[['Voiceover','Diagnostic-A.wav',160],['Music','Diagnostic-B.wav',6500]]
for(const [,name,hz] of files)execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=.08*(sin(2*PI*'+hz+'*t)+sin(2*PI*1400*t)):s=48000:d=3',out+'/'+name])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const settings=[['Low',160,-9,2],['Mid',1400,5,3],['High',6500,-6,2]]
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},serviceWorkers:'block'})
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000)
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
  await page.addInitScript(()=>{
   window.eqProbe=[]
   const create=AudioContext.prototype.createBiquadFilter
   AudioContext.prototype.createBiquadFilter=function(){
    const n=create.call(this),a=this.createAnalyser();a.fftSize=32768;n.connect(a);window.eqProbe.push({n,a,rate:this.sampleRate});return n
   }
  })
  const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
  await page.goto(base+'/#videos');await btn('Blank video',page.locator('.new-title')).click()
  await page.locator('.sv-modes [data-stage="video"]').click()
  await btn('Audio settings').click()
  for(const [label,name] of files){
   await addAudio(page,label);await page.getByLabel('Import audio file',{exact:true}).setInputFiles(out+'/'+name)
   await page.getByRole('checkbox',{name:/I own this recording/}).check()
  }
  await btn('Mixer').click()
  const mixer=page.locator('.vm-mixer'),eq=mixer.locator('.pm-master-eq')
  await btn('Master equalizer',mixer).click()
  for(const [label] of files)await mixer.getByLabel('Gain · '+label,{exact:true}).fill('50')
  const apply=btn('Apply master EQ',eq);assert.ok(await apply.isDisabled())
  for(const [band,hz,db,q] of settings){
   await btn(band,eq).click()
   for(const [label,value] of [['Frequency value',hz],['Gain value',db],['Width (Q) value',q]]){
    const field=eq.getByRole('spinbutton',{name:label,exact:true});await field.fill(String(value));await field.press('Enter')
   }
  }
  await apply.click();await eq.getByLabel('Master EQ active',{exact:true}).waitFor()
  await btn('Undo').click();await eq.getByLabel('Master EQ active',{exact:true}).waitFor({state:'hidden'})
  await btn('Redo').click();await eq.getByLabel('Master EQ active',{exact:true}).waitFor()
  await saveLocal(page,false);await page.reload()
  for(const [,name] of files)await page.locator('.pm-sound[aria-label$=" · '+name+'"]').waitFor()
  await btn('Mixer').click()
  await btn('Master equalizer',mixer).click()
  await eq.getByLabel('Master EQ active',{exact:true}).waitFor()
  for(const [band,hz,db,q] of settings){
   await btn(band,eq).click()
   for(const [label,value] of [['Frequency value',hz],['Gain value',db],['Width (Q) value',q]])
    assert.equal(Number(await eq.getByRole('spinbutton',{name:label,exact:true}).inputValue()),value)
  }
  await eq.scrollIntoViewIfNeeded()
  const geometry=await eq.locator('.pm-slider[data-numeric]').evaluateAll(rows=>rows.map(row=>{
   const label=row.querySelector(':scope > span').getBoundingClientRect(),range=row.querySelector(':scope > input').getBoundingClientRect(),number=row.querySelector(':scope > .pe-num').getBoundingClientRect()
   return {label:label.right,number:number.left,rangeTop:range.top,numberBottom:number.bottom,inputWidth:row.querySelector('input[type=number]').getBoundingClientRect().width,within:row.scrollWidth<=row.clientWidth+1}
  }))
  assert.ok(geometry.every(g=>g.rangeTop>=g.numberBottom-1&&g.label<=g.number+1&&g.inputWidth>=30&&g.within),JSON.stringify(geometry))
  await page.screenshot({path:out+'/master-eq-'+theme+'.png',animations:'disabled'})
  // Resizing the real workspace must preserve the open mixer and its
  // controls rather than clipping them behind the timeline or side rail.
  await page.setViewportSize({width:390,height:844})
  await eq.scrollIntoViewIfNeeded()
  await btn('Mid',eq).click()
  const phone=await eq.evaluate(e=>{
   const box=e.getBoundingClientRect()
   return {left:box.left,right:box.right,viewport:innerWidth,overflow:e.scrollWidth>e.clientWidth+1,numeric:[...e.querySelectorAll('input[type=number]')].map(n=>({value:n.value,width:n.getBoundingClientRect().width,flex:getComputedStyle(n).flex,color:getComputedStyle(n).color,ancestor:n.parentElement.getBoundingClientRect().width}))}
  })
  assert.ok(phone.left>=0&&phone.right<=phone.viewport+1&&!phone.overflow&&phone.numeric.every(n=>n.width>=30),JSON.stringify(phone))
  assert.equal(await eq.getByRole('spinbutton',{name:'Frequency value',exact:true}).inputValue(),'1400')
  await apply.scrollIntoViewIfNeeded()
  await page.screenshot({path:out+'/master-eq-phone-'+theme+'.png',animations:'disabled'})
  await page.setViewportSize({width:1480,height:960})
  await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
  await btn('Play mix',mixer).click()
  await page.waitForFunction(()=>window.eqProbe?.some(x=>x.n.frequency.value===6500&&x.n.gain.value===-6))
  await page.waitForTimeout(1000)
  const probe=await page.evaluate(()=>{
   const item=window.eqProbe.findLast(x=>x.n.frequency.value===6500&&x.n.gain.value===-6)
   const samples=new Float32Array(item.a.fftSize);item.a.getFloatTimeDomainData(samples)
   const amplitude=f=>{let r=0,i=0;for(let n=0;n<samples.length;n++){r+=samples[n]*Math.cos(2*Math.PI*f*n/item.rate);i+=samples[n]*Math.sin(2*Math.PI*f*n/item.rate)}return Math.hypot(r,i)*2/samples.length}
   return [160,1400,6500].map(amplitude)
  })
  const expected=[.0142,.1405,.0201]
  for(let i=0;i<3;i++)assert.ok(Math.abs(probe[i]/expected[i]-1)<.2,JSON.stringify({probe,expected}))
  if(await btn('Pause',mixer).isVisible())await btn('Pause',mixer).click()
  await btn('Close mixer',mixer).click();await page.getByTitle('Export',{exact:true}).first().click()
  const format=page.getByRole('button',{name:'MP4 motion · Format',exact:true})
  const backup=page.getByRole('button',{name:/^Portable backup/})
  await format.or(backup).first().waitFor()
  if(await format.isVisible())await format.click()
  await backup.click()
  const archivePending=page.waitForEvent('download',{timeout:15000})
  await btn('Save backup').click()
  const archive=await archivePending
  await archive.saveAs(out+'/master-eq-'+theme+'.verso')
  const contents=unzipSync(new Uint8Array(await readFile(out+'/master-eq-'+theme+'.verso')))
  const project=JSON.parse(Buffer.from(contents['project.json']))
  assert.deepEqual(project.masterEq,settings.map(([,hz,db,q])=>({hz,db,q})))
  assert.deepEqual(Buffer.from(contents['media/voice']),await readFile(out+'/Diagnostic-A.wav'))
  assert.deepEqual(Buffer.from(contents['media/audio']),await readFile(out+'/Diagnostic-B.wav'))
  await page.getByTitle('Export',{exact:true}).first().click()
  const output=page.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
  await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
  await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
  const pending=page.waitForEvent('download',{timeout:90000});pending.catch(()=>{})
  await btn('Save MP4',output).click();const dl=await pending,path=out+'/master-eq-'+theme+'.mp4';await dl.saveAs(path)
  const pcm=execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-t','1','-vn','-ac','1','-ar','48000','-f','f32le','-'])
  const amplitude=f=>{let r=0,i=0;for(let n=0;n<pcm.length/4;n++){const v=pcm.readFloatLE(n*4);r+=v*Math.cos(2*Math.PI*f*n/48000);i+=v*Math.sin(2*Math.PI*f*n/48000)}return Math.hypot(r,i)*2/(pcm.length/4)}
  const encoded=[160,1400,6500].map(amplitude)
  for(let i=0;i<3;i++)assert.ok(Math.abs(encoded[i]/expected[i]-1)<.15,JSON.stringify({encoded,expected}))
  assert.deepEqual(errors,[]);console.log(theme,JSON.stringify({probe,encoded}));await page.close()
 }
}finally{await browser.close()}
