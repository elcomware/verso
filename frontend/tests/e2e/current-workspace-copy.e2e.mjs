// Actual local settings, approved imported original, saved projects/writing,
// brand profile and folders. The result is a portable checked snapshot, not
// a claim that whole-workspace restore is already implemented.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {createHash,randomBytes} from 'node:crypto'
import {unzipSync} from 'fflate'
import {seedDesign} from '../helpers/bundled-design.mjs'
import {writingDraft} from '../../src/features/articles/writingStarters.ts'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const hash=b=>createHash('sha256').update(b).digest('hex')
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
 page.setDefaultTimeout(18000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const btn=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
 const dialog=page.getByRole('dialog'),doc=await seedDesign(page,base,theme==='light'?'field':'clay')
 const api=base+'/api/projects/'+doc.id,name='Saved workspace proof '+theme
 const source=await(await page.request.get(api)).json()
 // Create a separate local client through the real directory UI, seed its
 // independent test project under its own generation, then return to personal.
 const otherId=randomBytes(16).toString('hex'),otherName='Other workspace '+theme
 await page.goto(base+'/#home')
 const current=page.locator('.ws-current-client')
 const personal=await current.locator('strong').innerText()
 await current.click();await btn('Add a client').click()
 await page.getByLabel('Organisation name').fill(otherName)
 await btn('Create workspace').click();await current.getByText(otherName,{exact:true}).waitFor()
 const generation=(await page.request.get(base+'/api/billing')).headers()['x-studio-workspace']
 assert.ok(generation)
 assert.ok((await page.request.put(base+'/api/projects/'+otherId,{headers:{'X-Studio-Workspace':generation},
  data:{...doc,id:otherId,revision:0,name:'Not in this archive'}})).ok())
 await current.click();await page.locator('.org-panel .org-select').filter({hasText:'Personal workspace'}).click()
 await current.getByText(personal,{exact:true}).waitFor()
 assert.ok((await page.request.put(api,{data:{...source,name}})).ok())
 const saved=await(await page.request.get(api)).json()
 const article=writingDraft('article','UTC','en',1)
 article.title='Independent article '+theme;article.site='https://example.invalid';article.cms='wordpress'
 assert.ok((await page.request.put(base+'/api/articles/'+article.id,{data:article})).ok())
 const writing=await(await page.request.get(base+'/api/articles/'+article.id)).json()
 const brand={name:'Backup brand '+theme,logo:'',font:'Inter',accent:'#1B624F',ink:'#202A28',paper:'#FAF9F6'}
 assert.ok((await page.request.put(base+'/api/kits',{data:{brand,packs:[]}})).ok())
 await page.goto(base+'/#brand');await btn('New kit').click()
 await dialog.getByLabel('Kit name').fill('Independent kit '+theme)
 await btn('Create kit',dialog).click();await btn('Independent kit '+theme).waitFor()
 await page.goto(base+'/#projects')
 await btn('New folder').click();await dialog.getByLabel('Folder name').fill('Archive proof')
 await btn('Create folder',dialog).click()
 await btn('Options for '+name).click();await btn('Move to folder',dialog).click()
 await dialog.getByRole('radio',{name:'Archive proof',exact:true}).check()
 await btn('Move to Archive proof',dialog).click()
 await btn('Options for '+name).click();await btn('Add to favourites',dialog).click()
 await page.goto(base+'/#media');await btn('My uploads').click()
 const image=async(color,name)=>{
  const data=await page.evaluate(color=>{
   const c=document.createElement('canvas');c.width=128;c.height=90
   const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,128,90);ctx.fillStyle='#ffd477';ctx.fillRect(20,20,35,40)
   return c.toDataURL('image/png').split(',')[1]
  },color)
  return {name,mimeType:'image/png',buffer:Buffer.from(data,'base64')}
 }
 const owned=await image('#225746','Owned proof.png'),unverified=await image('#852444','Unverified proof.png')
 await page.getByLabel('Upload images',{exact:true}).setInputFiles([owned,unverified])
 await dialog.getByRole('checkbox').check()
 await btn('Import 2 files',dialog).click()
 await btn('Preview Owned proof').click()
 await btn('Bookmark Owned proof').click()
 await btn('New collection').click();await page.getByLabel('Collection name').fill('Captured originals')
 await btn('Create collection').click()
 await btn('Edit details').click()
 await page.getByLabel('Rights note').fill('Original diagnostic image; owned by test author')
 await btn('Save details').click();await page.getByText('Details saved.').waitFor()
 const state=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.endsWith('.folders')||k.endsWith('.stars')||k.endsWith('.studio-media-v1'))))
 const before=await state()
 await page.goto(base+'/#settings');await page.locator('.ws-sections').getByRole('button',{name:'Backups',exact:true}).click()
 await btn('Prepare workspace copy').click()
 await dialog.getByText('Current workspace copy',{exact:true}).waitFor()
 await dialog.getByText(/Import new workspace is not available yet/).waitFor()
 await page.screenshot({path:out+'/workspace-copy-review-'+theme+'.png',animations:'disabled'})
 await page.setViewportSize({width:390,height:844})
 await btn('Download workspace copy',dialog).scrollIntoViewIfNeeded()
 assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1))
 await page.screenshot({path:out+'/workspace-copy-phone-'+theme+'.png',animations:'disabled'})
 await page.setViewportSize({width:1480,height:960})
 const pending=page.waitForEvent('download',{timeout:30000})
 await btn('Download workspace copy',dialog).click()
 const file=await pending;assert.equal(file.suggestedFilename(),'Verso-current.verso-workspace.zip')
 const path=out+'/workspace-'+theme+'.zip';await file.saveAs(path)
 const zip=unzipSync(new Uint8Array(await readFile(path)))
 const manifest=JSON.parse(Buffer.from(zip['manifest.json'])),index=JSON.parse(Buffer.from(zip['workspace.json']))
 assert.equal(manifest.format,'verso.workspace');assert.equal(manifest.scope,'local-workspace-copy')
 for(const row of manifest.files){assert.equal(hash(zip[row.path]),row.sha256);assert.equal(zip[row.path].length,row.size)}
 assert.ok(index.projects.some(p=>p.id===doc.id&&p.name===name))
 assert.ok(!index.projects.some(p=>p.id===otherId)&&!Object.keys(zip).some(path=>path.includes(otherId)))
 assert.ok(index.projects.some(p=>p.id===article.id&&p.kind==='article'))
 const visual=unzipSync(zip['projects/'+doc.id+'.verso'])
 assert.deepEqual(JSON.parse(Buffer.from(visual['project.json'])).pages,saved.pages)
 const articleFile=JSON.parse(Buffer.from(unzipSync(zip['projects/'+article.id+'.verso'])['article.json']))
 assert.equal(articleFile.title,article.title);assert.equal(articleFile.site,'');assert.equal(articleFile.cms,'manual');assert.equal(articleFile.scheduledAt,'')
 assert.ok(index.brands.some(b=>b.kind==='profile'&&b.name==='Independent kit '+theme))
 assert.ok(index.brands.some(b=>b.kind==='default'&&b.name===brand.name))
 const imported=index.media.find(i=>i.name==='Owned proof')
 assert.ok(imported)
 assert.equal(imported.original.sha256,hash(owned.buffer))
 assert.deepEqual(Buffer.from(zip['media/'+imported.original.sha256]),owned.buffer)
 assert.ok(!index.media.some(i=>i.name==='Unverified proof'))
 assert.ok(index.omitted.unverifiedMedia>=1)
 assert.ok(index.folders.some(f=>f.name==='Archive proof'&&f.items.includes(doc.id)))
 assert.ok(index.pins.includes(doc.id))
 assert.ok(index.mediaPins.includes(imported.id))
 assert.ok(index.collections.some(c=>c.name==='Captured originals'&&c.items.includes(imported.id)))
 assert.deepEqual(await(await page.request.get(api)).json(),saved)
 assert.deepEqual(await(await page.request.get(base+'/api/articles/'+article.id)).json(),writing)
 assert.deepEqual(await state(),before)
 // A missing eligible original blocks the entire copy; no partial ZIP.
 let downloads=0;page.on('download',()=>downloads++)
 await page.evaluate(async(id)=>{
  const database=(await indexedDB.databases()).find(db=>db.name?.startsWith('studio-media-'))
  const db=await new Promise((resolve,reject)=>{const op=indexedDB.open(database.name);op.onsuccess=()=>resolve(op.result);op.onerror=()=>reject(op.error)})
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('media','readwrite'),store=tx.objectStore('media'),op=store.get(id)
   op.onsuccess=()=>store.put({...op.result,original:undefined})
   tx.oncomplete=resolve;tx.onabort=reject
  });db.close()
 },imported.id)
 await btn('Prepare workspace copy').click()
 await page.getByRole('alert').filter({hasText:'Could not prepare the complete eligible copy'}).waitFor()
 assert.equal(downloads,0)
 assert.deepEqual(await(await page.request.get(api)).json(),saved)
 await page.goto(base+'/#home');await current.click()
 await page.locator('.org-panel .org-select').filter({hasText:otherName}).click()
 await current.getByText(otherName,{exact:true}).waitFor()
 const otherGeneration=(await page.request.get(base+'/api/billing')).headers()['x-studio-workspace']
 const other=await(await page.request.get(base+'/api/projects/'+otherId,{headers:{'X-Studio-Workspace':otherGeneration}})).json()
 assert.equal(other.name,'Not in this archive')
 await current.click();await page.locator('.org-panel .org-select').filter({hasText:'Personal workspace'}).click()
 await current.getByText(personal,{exact:true}).waitFor()
 assert.deepEqual(errors,[])
 console.log(theme,JSON.stringify({projects:index.projects.length,brands:index.brands.length,media:index.media.length,omitted:index.omitted,original:imported.original.sha256}))
 await page.close()
}}finally{await browser.close()}
