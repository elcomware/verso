// Author a complete four-scene teaching film from an empty project. Use
// original local synthetic speech solely to test timing, not voice quality.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const lines=['Today we will learn about one half.','Count the eight equal pieces.','Four of the eight pieces are marked.','Four eighths equals one half.']
for(let i=0;i<lines.length;i++){
 const duration=i===0?5:6
 execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','flite=text='+lines[i]+':voice=slt','-af','apad=whole_dur='+duration+',atrim=duration='+duration,'-ar','48000','-ac','1',out+'/voice-'+i+'.wav'])
}
await writeFile(out+'/concat.txt',lines.map((_,i)=>"file 'voice-"+i+".wav'").join('\n'))
const voice=out+'/Lesson-narration.wav'
execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',out+'/concat.txt','-c','copy',voice])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
let lightFrames
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 page.setDefaultTimeout(20000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
 const mode=()=>page.locator('.vm-modes [data-mode="animate"]').click()
 const clips=page.locator('.pm-clip'),stage=page.locator('.stage3d-controls'),maker=page.locator('.lm-maker')
 const shot=async(name)=>{await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(350);await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})}
 await page.goto(base+'/#videos')
 await btn('Blank video',page.locator('.new-title')).click()
 await page.locator('.sv-modes [data-stage="video"]').click();await mode()
 await btn('2D character',page.locator('.pm-start-scene')).click();await stage.waitFor()
 await stage.getByLabel('Lip sync',{exact:true}).selectOption('pip')
 await btn('Voiceover').click()
 await page.getByLabel('Import audio file',{exact:true}).setInputFiles(voice)
 await page.getByLabel(/I own this recording/).check()
 await page.locator('.vm-modes [data-mode="edit"]').click();await mode();await stage.waitFor()
 await btn('Match Voiceover',stage).click()
 await stage.getByText(/Match again after editing/).waitFor()
 await shot('01-presenter')
 await btn('Animated lesson',page.locator('.lm-actions:visible')).click()
 await btn('Fractions',maker).click()
 await maker.getByRole('slider',{name:'Equal slices',exact:true}).fill('8')
 await maker.getByRole('slider',{name:'Marked slices',exact:true}).fill('4')
 await btn('Explain',maker).click()
 await maker.getByRole('textbox',{name:'Heading',exact:true}).fill('One half')
 await maker.getByRole('textbox',{name:'Lesson text',exact:true}).fill('Four of the eight equal pieces are marked.')
 await shot('02-lesson-maker')
 await btn('Add lesson',maker).click();await maker.waitFor({state:'hidden'});await clips.nth(3).waitFor()
 assert.equal(await clips.count(),4)
 await saveLocal(page,false)
 const id=await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
 const read=async()=> (await(await page.request.get(base+'/api/projects/'+id)).json())
 const stored=await read()
 assert.equal(stored.pages[0].timing.stage.setting,'illustrated')
 assert.equal(stored.pages[0].timing.stage.speaker,'pip')
 assert.ok(new Set(stored.pages[0].timing.stage.speechArticulation).size>=3)
 assert.deepEqual(stored.pages.slice(1).map(p=>p.timing.lesson),['ask','show','check'].map(step=>({topic:'fractions',step,value:4,total:8})))
 assert.equal(stored.pages[2].en.title,'One half')
 assert.equal(stored.pages.reduce((sum,p)=>sum+p.duration,0),23)
 await page.reload();await clips.nth(3).waitFor()
 const reopened=await read();assert.deepEqual(reopened.pages,stored.pages)
 await clips.nth(2).click()
 await page.getByRole('slider',{name:'Timeline playhead'}).press('PageUp')
 await shot('03-editable-timeline')
 await page.getByTitle('Export',{exact:true}).first().click()
 const format=page.getByRole('button',{name:'MP4 motion · Format',exact:true})
 const backup=page.getByRole('button',{name:/^Portable backup/})
 await format.or(backup).first().waitFor();if(await format.isVisible())await format.click();await backup.click()
 const archivePending=page.waitForEvent('download');await btn('Save backup').click()
 const archive=await archivePending;await archive.saveAs(out+'/lesson-'+theme+'.verso')
 const contents=unzipSync(new Uint8Array(await readFile(out+'/lesson-'+theme+'.verso')))
 assert.deepEqual(JSON.parse(Buffer.from(contents['project.json'])).pages,stored.pages)
 assert.deepEqual(Buffer.from(contents['media/voice']),await readFile(voice))
 await page.getByTitle('Export',{exact:true}).first().click()
 const dialog=page.locator('dialog.export-design')
 await dialog.getByLabel('Resolution',{exact:true}).selectOption('0.25')
 await dialog.getByLabel('Frame rate',{exact:true}).selectOption('24')
 const pending=page.waitForEvent('download',{timeout:180000});pending.catch(()=>{})
 await btn('Save MP4',dialog).click()
 const download=await pending,path=out+'/lesson-'+theme+'.mp4';await download.saveAs(path)
 const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path])).streams
 const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio')
 assert.equal(v.codec_name,'h264');assert.equal(Number(v.nb_frames),23*24);assert.ok(a)
 const frames=[]
 for(const seconds of [2,8,14,16.5,20]){
  const png=out+'/lesson-frame-'+seconds+'-'+theme+'.png'
  execFileSync('ffmpeg',['-v','error','-y','-ss',String(seconds),'-i',path,'-frames:v','1',png])
  frames.push(createHash('sha256').update(await readFile(png)).digest('hex'))
 }
 assert.equal(new Set(frames).size,5)
 if(theme==='light')lightFrames=frames;else assert.deepEqual(frames,lightFrames)
 const rms=[]
 for(const seconds of [.3,5.3,11.3,17.3]){
  const pcm=execFileSync('ffmpeg',['-v','error','-ss',String(seconds),'-i',path,'-t','1.2','-vn','-ac','1','-ar','48000','-f','f32le','-'])
  let sum=0;for(let i=0;i<pcm.length;i+=4)sum+=pcm.readFloatLE(i)**2
  rms.push(Math.sqrt(sum/(pcm.length/4)))
 }
 assert.ok(rms.every(x=>x>.002),JSON.stringify(rms))
 assert.deepEqual(errors,[])
 console.log(theme,JSON.stringify({frames:v.nb_frames,distinctScenes:4,rms,articulation:new Set(stored.pages[0].timing.stage.speechArticulation).size}))
 await page.close()
}}finally{await browser.close()}
