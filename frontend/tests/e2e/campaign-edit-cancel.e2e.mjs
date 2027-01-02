// REV-001 real cross-format campaign edit/reopen and queued render cancellation.
// The only test intervention is delaying the genuine encoder's output.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:'light',serviceWorkers:'block'})
 page.setDefaultTimeout(18000)
 const errors=[],writes=[],external=[]
 let request
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url())
  if(url.origin!==base){external.push(url.hostname);return route.abort()}
  if(r.method()==='POST'&&url.pathname.startsWith('/api/draft-sets'))request=JSON.parse(r.postData())
  if(['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push({method:r.method(),path:url.pathname})
  await route.continue()
 })
 await page.addInitScript(()=>{
  if(!window.VideoEncoder)return
  const Actual=window.VideoEncoder
  window.VideoEncoder=class extends Actual{
   constructor(init){super({...init,output(chunk,meta){const hold=window.renderBarrier;if(hold&&chunk.timestamp>0)hold.then(()=>init.output(chunk,meta));else init.output(chunk,meta)}})}
   encode(frame,options){if(frame.timestamp>0)this.barrier=window.renderBarrier;super.encode(frame,options)}
   async flush(){await super.flush();await this.barrier}
  }
 })
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
 await page.goto(base+'/#create')
 await btn('Content wizard').click()
 const modal=page.locator('.cw-shell'),field=name=>modal.locator('.cw-content').getByLabel(name,{exact:true})
 const section=modal.getByRole('region',{name:'Selected draft set'})
 await field('Topic or idea').fill('Kora School open day')
 await field('Key point 1').fill('Open day on 12 June at 15:00. Families meet at the library.')
 await btn('Choose formats',modal).click()
 await field('Post').waitFor();await shot('format-options')
 for(const name of ['Post','Carousel','Infographic','Diagram','Video','Article','Book'])await field(name).setChecked(['Post','Video'].includes(name))
 await btn('Find a headline',modal).click()
 const old='Kora School open day · 12 June',revised='Kora School family day · 12 Jun'
 await field('Headline').fill(old)
 await btn('Create drafts',modal).click()
 await btn('Review',modal.locator('.cw-bottom')).click()
 await btn('Prepare selected drafts',section).click()
 await section.getByText('Ready for review: 2 / 2',{exact:true}).waitFor()
 await btn('Save selected drafts',section).click()
 await section.getByText('Saved drafts: 2',{exact:true}).waitFor()
 assert.ok(request,JSON.stringify(writes));await shot('campaign-saved')
 const receipt=await(await page.request.get(base+'/api/draft-sets/'+request.id)).json()
 const poster=receipt.outputs.find(r=>r.kind==='post'),video=receipt.outputs.find(r=>r.kind==='video')
 assert.ok(poster&&video)
 const read=async id=>await(await page.request.get(base+'/api/projects/'+id)).json()
 const beforePoster=await read(poster.id)
 const layer=beforePoster.pages[0].layers.find(l=>l.field==='title')
 assert.equal(beforePoster.pages[0].en.title,old)
 assert.ok(layer,'Actual title layer: '+JSON.stringify(beforePoster.pages[0].layers.map(l=>({type:l.type,en:l.en}))))
 await btn('Open saved Post',section).click()
 await modal.waitFor({state:'hidden'})
 await page.locator('.pe-board .hit[data-layer="'+layer.id+'"]').click()
 const inspector=page.locator('.pe-inspect')
 await btn('Content',inspector.locator('.ss-tabs')).click()
 await inspector.getByLabel('Selected text',{exact:true}).fill(revised)
 await saveLocal(page)
 const savedPoster=await read(poster.id)
 assert.equal(savedPoster.pages[0].en.title,revised)
 const canonicalLayers=layers=>layers.map(l=>{if(l.id!==layer.id||!l.runs||Object.values(l.runs).some(r=>r.length))return l;const {runs,...rest}=l;return rest})
 assert.deepEqual(canonicalLayers(savedPoster.pages[0].layers),canonicalLayers(beforePoster.pages[0].layers))
 await shot('poster-title-saved')
 await page.reload()
 await page.locator('.pe-board .hit[data-layer="'+layer.id+'"]').click()
 await btn('Content',page.locator('.pe-inspect .ss-tabs')).click()
 assert.equal(await page.locator('.pe-inspect').getByLabel('Selected text',{exact:true}).inputValue(),revised)
 await shot('poster-reopened')
 await page.goto(base+'/#create');await btn('Content wizard').click()
 await section.getByText('Saved drafts: 2',{exact:true}).waitFor()
 await btn('Open saved Video',section).click()
 await modal.waitFor({state:'hidden'})
 await page.locator('.sv-modes [data-stage="video"]').click()
 await btn('Audio settings').click();await addAudio(page,'Voiceover')
 const buffer=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','flite=text=Welcome to Kora School. Our open day is on twelve June at three in the afternoon.:voice=slt','-ar','48000','-f','wav','-'])
 await page.getByLabel('Import audio file',{exact:true}).setInputFiles({name:'Diagnostic voice track.wav',mimeType:'audio/wav',buffer})
 await page.getByRole('checkbox',{name:/I own this recording/}).check()
 await saveLocal(page,false)
 assert.equal(await page.locator('.pm-sound[aria-label$=" · Diagnostic voice track.wav"]').count(),1)
 const beforeCancel=await read(video.id)
 await page.getByTitle('Export',{exact:true}).first().click()
 const dialog=page.locator('dialog.export-design')
 const resolution=dialog.getByLabel('Resolution',{exact:true})
 await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
 await dialog.getByLabel('Frame rate',{exact:true}).selectOption('24')
 await page.evaluate(()=>{window.renderBarrier=new Promise(resolve=>{window.releaseRender=resolve})})
 await btn('Save MP4',dialog).click()
 const rendering=dialog.locator('.vm-render')
 await rendering.waitFor()
 const job=await rendering.getAttribute('data-job');assert.ok(job)
 await btn('Run in background',dialog).click()
 const chip=page.locator('.vm-job-chip')
 assert.equal(await chip.getAttribute('data-job'),job)
 await shot('queued-render')
 await chip.click();await btn('Cancel video export',dialog).click()
 await dialog.getByRole('alert').filter({hasText:'Export cancelled'}).waitFor()
 await page.evaluate(()=>{window.releaseRender();window.renderBarrier=undefined})
 await shot('cancelled-render')
 const afterCancel=await read(video.id)
 assert.deepEqual(afterCancel,beforeCancel,'Cancel must not write project data')
 assert.deepEqual(await read(poster.id),savedPoster)
 await page.reload()
 await page.locator('.sv-modes [data-stage="video"]').click()
 // The opened video's ID, not the more recently edited poster, must resume.
 await page.waitForFunction(id=>document.querySelector('canvas[data-project]')?.dataset.project===id,video.id)
 await page.locator('.pm-sound[aria-label$=" · Diagnostic voice track.wav"]').waitFor()
 assert.deepEqual(await read(video.id),beforeCancel)
 assert.equal(await page.locator('canvas[data-project]').getAttribute('data-project'),video.id)
 await shot('video-reopened')
 assert.deepEqual(errors,[]);assert.deepEqual(external,[])
 await writeFile(out+'/receipt.json',JSON.stringify({campaign:request.id,poster:poster.id,video:video.id,job,titleBefore:old,titleAfter:revised,posterLayer:layer.id,posterRevision:savedPoster.revision,videoRevision:beforeCancel.revision,sourceRestored:true,unchangedAfterCancel:true,writes},null,2))
 console.log('Actual campaign poster title survived reopen; saved voice track and video project unchanged after cancelling queued export.')
}finally{await browser.close()}
