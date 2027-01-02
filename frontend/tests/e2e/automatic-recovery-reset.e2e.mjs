// Run the real automatic timer, then discard the disposable source profile.
// The only input to a fresh, isolated application is the downloaded .verso.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createServer} from 'node:net'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {saveLocal} from '../helpers/save-local.mjs'
import {openProjectFileAction} from '../helpers/project-file-menu.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const file=join(out,'Reset-proof.wav')
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','flite=text=This is my saved recovery recording.:voice=slt','-ar','48000',file])
const wav=await readFile(file),digest=createHash('sha256').update(wav).digest('hex')
const bin=process.env.STUDIO_WORKSPACE_BINS?join(process.env.STUDIO_WORKSPACE_BINS,'verso-server'):resolve('../bin/verso-server')
const root=await mkdtemp(join(tmpdir(),'verso-backup-reset-')),children=[]
async function launch(name){
 const dir=join(root,name);await mkdir(dir,{recursive:true})
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening')
 const port=socket.address().port;await new Promise(done=>socket.close(done))
 const child=spawn(bin,['-port',String(port),'-data',join(dir,'data')],{env:{HOME:dir,PATH:process.env.PATH},stdio:'inherit'})
 children.push(child)
 const base='http://127.0.0.1:'+port
 for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error('Host exited');if(await fetch(base+'/').catch(()=>null))return {base,dir,child};await pause(100)}
 throw Error('Host unavailable')
}
async function stop(child){if(child.exitCode===null&&child.signalCode===null){const stopped=once(child,'exit');child.kill('SIGINT');await stopped}}
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const btn=(p,name,scope=p)=>scope.getByRole('button',{name,exact:true}).first()
async function fresh(base,theme){
 const c=await browser.newContext({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 await c.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 return c
}
try{for(const theme of ['light','dark']){
 const source=await launch('source-'+theme),context=await fresh(source.base,theme)
 const p=await context.newPage();p.setDefaultTimeout(15000)
 await p.clock.install({time:new Date('2027-03-27T00:00:00Z')})
 await p.goto(source.base+'/#settings');await p.locator('.ws-sections').getByRole('button',{name:'Backups',exact:true}).click()
 await p.getByLabel('Schedule',{exact:true}).selectOption('1');await p.locator('.bh-settings').getByRole('switch').click()
 const readSchedule=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('.backupSchedule')))))
 const due=(await readSchedule()).next
 await p.goto(source.base+'/#videos');await btn(p,'Blank video',p.locator('.new-title')).click()
 await btn(p,'Project options').click();await p.getByLabel('Project name',{exact:true}).fill('Reset proof '+theme);await btn(p,'Rename').click()
 await p.locator('.sv-modes [data-stage="video"]').click();await btn(p,'Write a title').click()
 await p.getByLabel('Scene text',{exact:true}).fill('Saved narration')
 await btn(p,'Voiceover').click();await p.getByLabel('Import audio file',{exact:true}).setInputFiles(file);await p.getByLabel(/I own this recording/).check()
 await saveLocal(p,false)
 const row=(await(await p.request.get(source.base+'/api/projects')).json()).find(r=>r.name==='Reset proof '+theme)
 assert.ok(row)
 const api=source.base+'/api/projects/'+row.id,saved=await(await p.request.get(api)).json()
 assert.equal(saved.pages[0].en.title,'Saved narration')
 // The edited but rejected local write is not a saved revision. Actual timer
 // must capture the last successful revision without requesting an editor save.
 let rejected=0
 await p.route(api,route=>{
  if(route.request().method()==='PUT'&&route.request().postData()?.includes('Uncommitted wording')){
    rejected++;return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Test save interruption"}'})
  }
  return route.continue()
 })
 await btn(p,'Text settings').click();await openVideoGroups(p,'Text content')
 const deniedSave=p.waitForResponse(r=>r.url()===api&&r.status()===503)
 await p.getByLabel('Scene text',{exact:true}).fill('Uncommitted wording')
 await deniedSave
 assert.ok(rejected>0);assert.deepEqual(await(await p.request.get(api)).json(),saved)
 await p.clock.setSystemTime(new Date(due+1000))
 await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await p.waitForFunction(old=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('.backupSchedule')))).next>old,due)
 assert.deepEqual(await(await p.request.get(api)).json(),saved)
 const library=await context.newPage();library.setDefaultTimeout(15000)
 await library.clock.install({time:new Date(due+2000)});await library.goto(source.base+'/#settings')
 await library.locator('.ws-sections').getByRole('button',{name:'Backups',exact:true}).click()
 await library.locator('.bh-history .ds-row').filter({hasText:'Reset proof '+theme}).getByText(/Automatic/).waitFor()
 await btn(library,'Open folder').click()
 const pending=library.waitForEvent('download')
 await btn(library,'Download',library.getByRole('dialog').locator('.ds-row').filter({hasText:'Reset proof '+theme+'.verso'})).click()
 const download=await pending,archive=join(out,'reset-'+theme+'.verso');await download.saveAs(archive)
 const contents=unzipSync(new Uint8Array(await readFile(archive)))
 assert.equal(JSON.parse(Buffer.from(contents['project.json'])).pages[0].en.title,'Saved narration')
 assert.deepEqual(Buffer.from(contents['media/voice']),wav)
 await context.close();await stop(source.child);await rm(source.dir,{recursive:true,force:true})
 const target=await launch('fresh-'+theme),clean=await fresh(target.base,theme)
 const q=await clean.newPage();q.setDefaultTimeout(20000);await q.goto(target.base+'/#projects')
 assert.deepEqual(await(await q.request.get(target.base+'/api/projects')).json(),[])
 const choose=q.waitForEvent('filechooser');await openProjectFileAction(q,'Import project');await(await choose).setFiles(archive)
 await q.locator('.pm-screen canvas,.pe-board canvas').first().waitFor()
 const list=await(await q.request.get(target.base+'/api/projects')).json()
 assert.equal(list.length,1);assert.notEqual(list[0].id,row.id)
 const restored=await(await q.request.get(target.base+'/api/projects/'+list[0].id)).json()
 assert.equal(restored.pages[0].en.title,'Saved narration')
 assert.ok(!JSON.stringify(restored).includes('Uncommitted wording'))
 await q.getByTitle('Export',{exact:true}).first().click()
 const format=q.getByRole('button',{name:'MP4 motion · Format',exact:true}),backup=q.getByRole('button',{name:/^Portable backup/})
 await format.or(backup).first().waitFor();if(await format.isVisible())await format.click();await backup.click()
 const event=q.waitForEvent('download');await btn(q,'Save backup').click()
 const reexport=await event,path=join(out,'reset-restored-'+theme+'.verso');await reexport.saveAs(path)
 const reopened=unzipSync(new Uint8Array(await readFile(path)))
 assert.equal(createHash('sha256').update(reopened['media/voice']).digest('hex'),digest)
 await q.screenshot({path:join(out,'reset-reopened-'+theme+'.png'),animations:'disabled'})
 console.log(theme,'Automatic saved revision restored after source profile and data deletion; exact original',digest)
 await clean.close();await stop(target.child)
}}finally{await browser.close();for(const c of children)await stop(c);await rm(root,{recursive:true,force:true})}
