// Real authored three-scene motion project, not a rendered reference picture.
// External/private model when explicitly supplied; default deterministic fixture.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {basename} from 'node:path'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
const modelFile=process.env.STUDIO_PRIVATE_MODEL||'tests/fixtures/growth.glb',original=await readFile(modelFile)
const hash=createHash('sha256').update(original).digest('hex'),name=basename(modelFile)
await mkdir(out,{recursive:true})
const lines=['A study of form and materials.','Look at the whole object.','Now examine the detail from another angle.']
for(let i=0;i<lines.length;i++){
 const duration=i===0?5:3
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','flite=text='+lines[i]+':voice=slt','-af','apad=whole_dur='+duration+',atrim=duration='+duration,'-ar','48000','-ac','1',out+'/voice-'+i+'.wav'])
}
await writeFile(out+'/concat.txt',lines.map((_,i)=>"file 'voice-"+i+".wav'").join('\n'))
const voice=out+'/Model-study.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',out+'/concat.txt','-c','copy',voice])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 page.setDefaultTimeout(25000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 const clips=page.locator('.pm-clip'),model=page.locator('.model-controls')
 const shot=async(name)=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(500);await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})}
 await page.goto(base+'/#videos');await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click()
 await page.locator('.pm-monitor .platform-trigger').click()
 await page.getByLabel('Design platform').selectOption('Other')
 await page.locator('.platform-settings [data-size="landscape"]').click()
 await page.locator('.platform-settings footer button').last().click()
 await btn('Write a title').click()
 await page.getByLabel('Scene text',{exact:true}).fill('Form and materials')
 const add=async(title)=>{
  await btn('Add scene').click()
  const dialog=page.getByRole('dialog',{name:'Add scene',exact:true})
  await btn('Edit',dialog).click()
  await dialog.getByLabel('Scene title').fill(title)
  await dialog.getByLabel('Duration (seconds)').fill('3')
  await btn('Add scene',dialog).click()
  await page.locator('.vm-modes [data-mode="3d"]').click()
  await page.locator('input[accept=".glb,.gltf"]').setInputFiles(modelFile)
  const review=page.getByRole('dialog',{name:'Import a 3D model'})
  await review.locator('img').waitFor()
  await btn('Add model',review).click()
  await model.locator('.vm-model-identity').getByText(name,{exact:true}).waitFor()
 }
 await add('Whole object')
 await model.getByLabel('View',{exact:true}).selectOption('0')
 await model.getByLabel('Turn (°/s)',{exact:true}).fill('16')
 await model.getByText(/^Placement/).first().click()
 await model.getByLabel('X (%)',{exact:true}).fill('68')
 await model.getByLabel('Size (%)',{exact:true}).fill('112')
 await shot('01-object')
 await add('Another angle')
 await model.getByLabel('View',{exact:true}).selectOption('45')
 await model.getByLabel('Camera distance',{exact:true}).fill('3.0')
 await model.getByLabel('Turn (°/s)',{exact:true}).fill('-15')
 await model.getByText(/^Placement/).first().click()
 await model.getByLabel('X (%)',{exact:true}).fill('68')
 await model.getByLabel('Size (%)',{exact:true}).fill('102')
 await shot('02-detail')
 await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
 await btn('Voiceover').click()
 await page.getByLabel('Import audio file',{exact:true}).setInputFiles(voice)
 await page.getByLabel(/I own this recording/).check()
 await saveLocal(page,false)
 const id=await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
 const read=async()=> (await(await page.request.get(base+'/api/projects/'+id)).json())
 const stored=await read()
 assert.equal(stored.pages.length,3)
 assert.equal(stored.pages[0].en.title,'Form and materials')
 assert.deepEqual(stored.pages.slice(1).map(p=>p.en.title),['Whole object','Another angle'])
 assert.deepEqual(stored.pages.slice(1).map(p=>p.timing.model.asset),[hash,hash])
 assert.deepEqual(stored.pages.slice(1).map(p=>p.timing.model.orbit),[16,-15])
 assert.deepEqual(stored.pages.slice(1).map(p=>p.timing.model.yaw),[0,45])
 assert.equal(stored.pages.reduce((sum,p)=>sum+p.duration,0),11)
 await page.reload();await clips.nth(2).waitFor();assert.deepEqual((await read()).pages,stored.pages)
 await clips.nth(2).click();await page.locator('.vm-modes [data-mode="3d"]').click()
 await model.locator('.vm-model-identity').getByText(name,{exact:true}).waitFor()
 await shot('03-reopened')
 await page.getByTitle('Export',{exact:true}).first().click()
 const format=page.getByRole('button',{name:'MP4 motion · Format',exact:true}),backup=page.getByRole('button',{name:/^Portable backup/})
 await format.or(backup).first().waitFor();if(await format.isVisible())await format.click();await backup.click()
 const archivePending=page.waitForEvent('download',{timeout:60000});await btn('Save backup').click()
 const archive=await archivePending;await archive.saveAs(out+'/study-'+theme+'.verso')
 const contents=unzipSync(new Uint8Array(await readFile(out+'/study-'+theme+'.verso')))
 assert.deepEqual(JSON.parse(Buffer.from(contents['project.json'])).pages,stored.pages)
 assert.deepEqual(Buffer.from(contents['media/model-'+hash]),original)
 assert.deepEqual(Buffer.from(contents['media/voice']),await readFile(voice))
 await page.getByTitle('Export',{exact:true}).first().click()
 const dialog=page.locator('dialog.export-design')
 await dialog.getByLabel('Resolution',{exact:true}).selectOption('0.25')
 await dialog.getByLabel('Frame rate',{exact:true}).selectOption('24')
 const pending=page.waitForEvent('download',{timeout:180000});pending.catch(()=>{})
 await btn('Save MP4',dialog).click();const download=await pending,path=out+'/study-'+theme+'.mp4';await download.saveAs(path)
 const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path])).streams
 const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio')
 assert.equal(v.codec_name,'h264');assert.equal(Number(v.nb_frames),264);assert.ok(a)
 const frames=[]
 for(const seconds of [2,5.5,7.5,8.5,10.5]){
  const png=out+'/model-frame-'+seconds+'-'+theme+'.png'
  execFileSync('ffmpeg',['-v','error','-y','-ss',String(seconds),'-i',path,'-frames:v','1',png])
  frames.push(createHash('sha256').update(await readFile(png)).digest('hex'))
 }
 assert.equal(new Set(frames).size,5,'Rendered appearance changes with the camera and scene')
 const rms=[]
 for(const seconds of [.3,5.3,8.3]){
  const pcm=execFileSync('ffmpeg',['-v','error','-ss',String(seconds),'-i',path,'-t','1.2','-vn','-ac','1','-ar','48000','-f','f32le','-'])
  let sum=0;for(let i=0;i<pcm.length;i+=4)sum+=pcm.readFloatLE(i)**2
  rms.push(Math.sqrt(sum/(pcm.length/4)))
 }
 assert.ok(rms.every(x=>x>.002),JSON.stringify(rms))
 assert.deepEqual(errors,[])
 console.log(theme,JSON.stringify({frames:v.nb_frames,distinctFrames:frames.length,rms,model:hash}))
 await page.close()
}}finally{await browser.close()}
