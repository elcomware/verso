// Two actual procedural rigs rendered in one physical depth-buffered stage.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {unzipSync} from 'fflate'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{for(const theme of ['light','dark']){
 const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 p.setDefaultTimeout(25000)
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first()
 await p.goto(base+'/#videos');await btn('Blank video',p.locator('.new-title')).click()
 await p.locator('.vm-modes [data-mode="3d"]').click()
 await p.locator('.pv-device:not([data-state="checking"])').waitFor()
 await btn('Two characters',p.locator('.pm-options')).click()
 const stage=p.locator('.stage3d-controls')
 await stage.getByLabel('Camera',{exact:true}).selectOption('wide')
 await stage.getByLabel('Character 1',{exact:true}).selectOption('maya')
 await stage.getByLabel('Character 2',{exact:true}).selectOption('leo')
 const canvas=p.locator('.pm-screen canvas[data-project]'),head=p.getByRole('slider',{name:'Timeline playhead'})
 await head.press('Home')
 const frame=()=>canvas.evaluate(c=>c.toDataURL())
 const before=await frame()
 const group=id=>stage.locator('details.stage3d-placement').nth(id-1)
 const open=async id=>{const g=group(id);await g.locator('summary').click({timeout:5000});return g}
 const actor1=await open(1)
 const placement=(id,axis)=>stage.getByLabel('Character '+id+' '+axis,{exact:true})
 await placement(1,'horizontal').fill('0.6')
 await p.waitForFunction(old=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==old,before)
 const shifted=await frame()
 await placement(1,'depth').fill('-0.7')
 await p.waitForFunction(old=>document.querySelector('.pm-screen canvas[data-project]')?.toDataURL()!==old,shifted)
 await open(2)
 await placement(2,'horizontal').fill('-0.3')
 await placement(2,'depth').fill('0.4')
 await btn('Undo').click();assert.equal(await placement(2,'depth').inputValue(),'0')
 await btn('Redo').click();assert.equal(await placement(2,'depth').inputValue(),'0.4')
 await stage.getByLabel('Camera',{exact:true}).selectOption('pip')
 await stage.getByLabel('Camera',{exact:true}).selectOption('wide')
 await saveLocal(p,false)
 const id=await canvas.getAttribute('data-project')
 const stored=()=>p.request.get(base+'/api/projects/'+id).then(r=>r.json())
 const pose=(await stored()).pages[0].timing.stage
 assert.equal(pose.pipX,.6);assert.equal(pose.pipZ,-.7);assert.equal(pose.noriX,-.3);assert.equal(pose.noriZ,.4)
 await placement(1,'depth').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/stage-placement-'+theme+'.png',animations:'disabled'})
 await p.setViewportSize({width:390,height:844})
 if(!await placement(1,'depth').isVisible())await p.locator('.vm-modes [data-mode="3d"]').click()
 if(!await group(1).evaluate(el=>el.open))await group(1).locator('summary').click()
 await placement(1,'depth').scrollIntoViewIfNeeded()
 const bounds=await placement(1,'depth').boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390)
 await p.screenshot({path:out+'/stage-placement-phone-'+theme+'.png',animations:'disabled'})
 await p.setViewportSize({width:1480,height:960});await p.reload();await p.locator('.pm-root').waitFor()
 const reopened=(await stored()).pages[0].timing.stage
 assert.deepEqual([reopened.pipX,reopened.pipZ,reopened.noriX,reopened.noriZ],[.6,-.7,-.3,.4])
 await p.getByTitle('Export',{exact:true}).first().click()
 const output=p.locator('dialog.export-design'),resolution=output.getByLabel('Resolution',{exact:true})
 await resolution.waitFor();await resolution.selectOption(await resolution.locator('option').last().getAttribute('value'))
 await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
 const pending=p.waitForEvent('download',{timeout:120000});pending.catch(()=>{})
 await btn('Save MP4',output).click();const dl=await pending,path=out+'/stage-placement-'+theme+'.mp4';await dl.saveAs(path)
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path]))
 assert.ok(info.streams.some(s=>s.codec_name==='h264'))
 const hashes=[]
 for(const t of ['0.5','2.5']){
  const png=out+'/stage-'+t+'-'+theme+'.png'
  execFileSync('ffmpeg',['-v','error','-y','-ss',t,'-i',path,'-frames:v','1',png])
  hashes.push(createHash('sha256').update(await readFile(png)).digest('hex'))
 }
 assert.equal(new Set(hashes).size,2,'Actual scene motion persists')
 await p.getByRole('dialog',{name:'Video exported'}).getByRole('button',{name:'Done',exact:true}).click()
 await p.getByTitle('Export',{exact:true}).first().click()
 const format=p.getByRole('button',{name:'MP4 motion · Format',exact:true}),backup=p.getByRole('button',{name:/^Portable backup/})
 await format.or(backup).first().waitFor();if(await format.isVisible())await format.click();await backup.click()
 const event=p.waitForEvent('download');await btn('Save backup').click();const archive=out+'/stage-placement-'+theme+'.verso';await(await event).saveAs(archive)
 const zip=unzipSync(new Uint8Array(await readFile(archive))),copy=JSON.parse(Buffer.from(zip['project.json'])).pages[0].timing.stage
 assert.deepEqual([copy.pipX,copy.pipZ,copy.noriX,copy.noriZ],[.6,-.7,-.3,.4])
 assert.deepEqual(errors,[])
 console.log(theme,JSON.stringify({positions:[.6,-.7,-.3,.4],hashes}))
 await p.close()
}}finally{await browser.close()}
