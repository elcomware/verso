// Use only original diagnostic video/speech fixtures. Recover the complete
// portable project with its actual media into a separate clean local host and browser profile.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,readFile,mkdtemp,rm} from 'node:fs/promises'
import {execFileSync,spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as pause} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from 'fflate'
import {saveLocal} from '../helpers/save-local.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const audio=out+'/Review narration.wav',clip=out+'/Diagnostic clip.webm'
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','flite=text=Independent video archive test.:voice=slt','-ar','48000',audio])
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=s=320x240:r=24:d=4','-c:v','libvpx','-threads','2','-deadline','realtime',clip])
const speech=await readFile(audio),video=await readFile(clip)
const hash=b=>createHash('sha256').update(b).digest('hex')
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const btn=(p,name,root=p)=>root.getByRole('button',{name,exact:true}).first()
const bin=process.env.STUDIO_WORKSPACE_BINS?join(process.env.STUDIO_WORKSPACE_BINS,'verso-server'):resolve('../bin/verso-server')
const root=await mkdtemp(join(tmpdir(),'verso-workspace-transfer-')),children=[]
async function launch(theme){
 const dir=join(root,theme);await mkdir(dir,{recursive:true})
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening')
 const port=socket.address().port;await new Promise(done=>socket.close(done))
 const child=spawn(bin,['-port',String(port),'-data',join(dir,'data')],{env:{HOME:dir,PATH:process.env.PATH},stdio:'inherit'})
 children.push(child);const host='http://127.0.0.1:'+port
 for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error('Fresh host exited');if(await fetch(host+'/').catch(()=>null))return {host,child};await pause(100)}
 throw Error('Fresh host unavailable')
}
async function stop(child){if(child.exitCode===null&&child.signalCode===null){const stopped=once(child,'exit');child.kill('SIGINT');await stopped}}

async function context(theme,host=base){
 const c=await browser.newContext({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 await c.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():r.abort())
 const p=await c.newPage();p.setDefaultTimeout(20000)
 return {c,p}
}
async function settings(p,host=base){
 await p.goto(host+'/#settings');await p.locator('.ws-sections').getByRole('button',{name:'Backups',exact:true}).click()
}
async function copy(p,path,host=base){
 await settings(p,host);await btn(p,'Prepare workspace copy').click()
 const dialog=p.getByRole('dialog');await dialog.getByText('Current workspace copy',{exact:true}).waitFor()
 const event=p.waitForEvent('download');await btn(p,'Download workspace copy',dialog).click()
 await(await event).saveAs(path)
 return unzipSync(new Uint8Array(await readFile(path)))
}
function project(archive,name){
 const index=JSON.parse(Buffer.from(archive['workspace.json']))
 const row=index.projects.find(p=>p.name===name);assert.ok(row)
 return {row,files:unzipSync(archive[row.path])}
}
function verifyMedia(files){
 assert.deepEqual(Buffer.from(files['media/voice']),speech)
 const key=Object.keys(files).find(p=>p.startsWith('media/video-'));assert.ok(key)
 assert.deepEqual(Buffer.from(files[key]),video)
 return JSON.parse(Buffer.from(files['manifest.json'])).voice
}
try{for(const theme of ['light','dark']){
 const {c,p}=await context(theme),name='Original film '+theme,client='Media source '+theme
 await p.goto(base+'/#home');const current=p.locator('.ws-current-client'),personal=await current.locator('strong').innerText()
 await current.click();await btn(p,'Add a client').click();await p.getByLabel('Organisation name').fill(client)
 await btn(p,'Create workspace').click();await current.getByText(client,{exact:true}).waitFor()
 await p.goto(base+'/#videos');await btn(p,'Blank video',p.locator('.new-title')).click()
 await btn(p,'Project options').click();await p.getByLabel('Project name',{exact:true}).fill(name);await btn(p,'Rename').click()
 await p.locator('.sv-modes [data-stage="video"]').click()
 await p.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
 await openVideoGroups(p,'Clip timing');await p.getByLabel('Trim start',{exact:true}).waitFor()
 await btn(p,'Voiceover').click();await p.getByLabel('Import audio file',{exact:true}).setInputFiles(audio)
 await p.getByLabel(/I own this recording/).check()
 await openVideoGroups(p,'Volume curve')
 const curve=p.locator('.pm-volume-curve'),clock=p.getByRole('slider',{name:'Timeline playhead'})
 await clock.press('Home');await btn(p,'Add at playhead',curve).click()
 const field=curve.getByRole('spinbutton',{name:'Point level value',exact:true});await field.fill('40');await field.press('Enter')
 await clock.press('PageUp');await btn(p,'Add at playhead',curve).click()
 await field.fill('80');await field.press('Enter');await btn(p,'Apply',curve).click()
 await curve.getByText('2 points',{exact:true}).waitFor()
 await saveLocal(p,false)
 const file=out+'/media-source-'+theme+'.zip',original=project(await copy(p,file),name),mix=verifyMedia(original.files)
 assert.deepEqual(mix.gainCurve,[{at:0,gain:.4},{at:1,gain:.8}])
 await p.goto(base+'/#home');await current.click();await p.locator('.org-panel .org-select').filter({hasText:'Personal workspace'}).click()
 await current.getByText(personal,{exact:true}).waitFor()
 await c.close() // The next context has none of the source's browser originals.
 const fresh=await launch(theme),host=fresh.host
 const {c:clean,p:q}=await context(theme,host)
 await q.goto(host+'/#home');const blankPersonal=await q.locator('.ws-current-client strong').innerText()
 assert.deepEqual(await(await q.request.get(host+'/api/projects')).json(),[])
 await settings(q,host);await btn(q,'Restore workspace copy').click();const dialog=q.getByRole('dialog')
 await dialog.getByLabel('Workspace archive').setInputFiles(file);await btn(q,'Review archive',dialog).click()
 await dialog.getByText('Review the independent copy').waitFor()
 const recovered='Media recovered '+theme
 await dialog.getByLabel('New workspace name').fill(recovered)
 if(theme==='light'){
   let allocation=''
   const begin=async r=>{const response=await r.fetch();allocation=(await response.json()).id;await r.fulfill({response})}
   const refuse=async r=>r.fulfill({status:409,contentType:'application/json',body:'{}'})
   await q.route('**/api/account/local-spaces/restore/begin',begin)
   await q.route('**/api/account/local-spaces/restore/commit',refuse)
   await btn(q,'Restore as new workspace',dialog).click()
   await dialog.getByRole('alert').filter({hasText:'Recovery did not complete'}).waitFor()
   assert.match(allocation,/^[a-f0-9]{32}$/)
   const leaked=await q.evaluate(async(id)=>{
     const dbs=await indexedDB.databases(),keys=[]
     for(const [name,store] of [['social-studio-soundtracks','audio'],['social-studio-local-clips','clips']]){
       if(!dbs.some(db=>db.name===name))continue
       const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(name);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
       const values=await new Promise((resolve,reject)=>{const req=db.transaction(store).objectStore(store).getAllKeys();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
       db.close();keys.push(...values.filter(k=>typeof k==='string'&&k.includes(id)))
     }
     return [...keys,...Object.keys(localStorage).filter(k=>k.includes(id))]
   },allocation)
   assert.deepEqual(leaked,[])
   const generation=(await q.request.get(host+'/api/billing')).headers()['x-studio-workspace']
   const directory=await(await q.request.get(host+'/api/account/local-spaces',{headers:{'X-Studio-Workspace':generation}})).json()
   assert.ok(!directory.organisations.some(o=>o.id===allocation))
   await q.unroute('**/api/account/local-spaces/restore/begin',begin)
   await q.unroute('**/api/account/local-spaces/restore/commit',refuse)
 }
 await btn(q,'Restore as new workspace',dialog).click()
 await dialog.getByText('Independent workspace restored',{exact:true}).waitFor({timeout:45000})
 await btn(q,'Open recovered workspace',dialog).click();await q.locator('.ws-current-client').getByText(recovered,{exact:true}).waitFor()
 const reopened=project(await copy(q,out+'/media-recovered-'+theme+'.zip',host),name)
 assert.notEqual(reopened.row.id,original.row.id)
 assert.deepEqual(verifyMedia(reopened.files),mix)
 console.log(theme,'separate blank host and browser profile; original voice',hash(speech),'video',hash(video),'fresh editable project',reopened.row.id)
 await q.goto(host+'/#home');await q.locator('.ws-current-client').click();await q.locator('.org-panel .org-select').filter({hasText:'Personal workspace'}).click()
 await q.locator('.ws-current-client').getByText(blankPersonal,{exact:true}).waitFor()
 await clean.close();await stop(fresh.child)
}}finally{await browser.close();for(const child of children)await stop(child);await rm(root,{recursive:true,force:true})}
