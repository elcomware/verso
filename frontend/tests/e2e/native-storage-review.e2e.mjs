// Visual review through the shared desktop bridge contract. Backend volume
// values come from the actual Linux native Go workspace test; the Wails
// transport is emulated in Chromium because physical GUI tests are separate.
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'

const proof=process.env.STUDIO_NATIVE_STORAGE_PROOF
assert.ok(proof,'Supply actual disposable Linux TestWorkspaceVolume response')
const measurement=JSON.parse(await readFile(proof,'utf8'))
const locationProof=process.env.STUDIO_NATIVE_LOCATION_PROOF
const destination=locationProof?JSON.parse(await readFile(locationProof,'utf8')):undefined
assert.ok(measurement.files?.complete&&measurement.files.database>0&&measurement.files.cache>=4096&&measurement.free>0&&measurement.capacity>=measurement.free)
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const runtime=`
const measured=${JSON.stringify(measurement)}
const destination=${JSON.stringify(destination)}
export const Window={IsMaximised:async()=>false,Minimise:async()=>{},ToggleMaximise:async()=>{},Close:async()=>{}}
export const Events={On:()=>()=>{}}
export const Call={ByName:async(name,method,path,body,headers)=>{
 if(!name.endsWith('.Request'))return undefined
 if(path==='/api/device-library'){
   if(method==='PUT'){const op=JSON.parse(body).op;if(op==='choose'&&destination)return {status:200,headers:{},body:JSON.stringify(destination)};throw Error('No native-folder write allowed in this visual fixture')}
   const value=JSON.parse(JSON.stringify(measured))
   if(sessionStorage.getItem('storageFixturePartial')==='1')value.files.complete=false
   return {status:200,headers:{},body:JSON.stringify(value)}
 }
 const res=await fetch(path,{method,headers,body:method==='GET'||method==='HEAD'?undefined:body})
 return {status:res.status,headers:Object.fromEntries(res.headers.entries()),body:await res.text()}
}}
`
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const size=n=>{const units=['B','KiB','MiB','GiB','TiB'];let i=0;while(n>=1024&&i<units.length-1){n/=1024;i++}return n.toLocaleString('en',{maximumFractionDigits:1})+' '+units[i]}
try{
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,serviceWorkers:'block'})
  const failures=[];page.on('pageerror',e=>failures.push(e.message))
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url())
   if(u.hostname!=='wails.localhost')return r.abort()
   if(/^\/assets\/dist-[\w-]+\.js$/.test(u.pathname))return r.fulfill({contentType:'text/javascript',body:runtime})
   const req=r.request()
   const headers={...req.headers()};delete headers.host;delete headers.origin;delete headers.referer
   const response=await page.request.fetch(base+u.pathname+u.search,{method:req.method(),headers,data:req.postDataBuffer()??undefined})
   return r.fulfill({response})
  })
  const visit=async()=>{
   await page.goto('https://wails.localhost/?host=desktop#settings')
   await page.locator('.ws-sections').getByRole('button',{name:'Storage',exact:true}).click()
   await page.getByRole('heading',{name:'Workspace files on disk',exact:true}).waitFor()
  }
  await visit()
  const pane=page.locator('.ds-settings'),disk=pane.locator('.ds-disk-measurement')
  await disk.getByText('Database and journal · '+size(measurement.files.database),{exact:true}).waitFor()
  await disk.getByText('Preview and derived files · '+size(measurement.files.cache),{exact:true}).waitFor()
  assert.equal(await disk.locator('.ds-overview strong').innerText(),size(measurement.files.total))
  await pane.getByRole('heading',{name:'Workspace volume',exact:true}).waitFor()
  await pane.getByText(size(measurement.capacity)+' capacity',{exact:true}).waitFor()
  await pane.getByText(size(measurement.free)+' available to you',{exact:true}).waitFor()
  await pane.getByRole('img',{name:'Volume capacity and currently available bytes',exact:true}).waitFor()
  await pane.getByRole('heading',{name:'Local content bytes',exact:true}).waitFor()
  await pane.getByText('Not added to disk file lengths',{exact:true}).waitFor()
  await disk.getByText(/Other workspaces, linked folders and browser storage are excluded/).waitFor()
  await page.screenshot({path:out+'/native-storage-'+theme+'.png',animations:'disabled'})
  if(destination){
   await pane.getByRole('button',{name:'Move folder',exact:true}).click()
   const dialog=page.getByRole('dialog')
   await dialog.getByRole('button',{name:'Choose folder',exact:true}).click()
   await dialog.getByText(destination.name,{exact:true}).waitFor()
   assert.ok((await dialog.innerText()).includes(size(destination.free)+' free'))
   assert.ok((await dialog.innerText()).includes(size(destination.capacity)))
   await page.screenshot({path:out+'/native-location-'+theme+'.png',animations:'disabled'})
   await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
  }

  await page.setViewportSize({width:390,height:844})
  await disk.scrollIntoViewIfNeeded()
  assert.equal(await disk.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1),true)
  await page.screenshot({path:out+'/native-storage-phone-'+theme+'.png',animations:'disabled'})
  await page.evaluate(()=>sessionStorage.setItem('storageFixturePartial','1'))
  await page.setViewportSize({width:1480,height:960})
  await visit()
  await disk.getByText('Partial measurement',{exact:true}).waitFor()
  await disk.getByText(/This is a partial total/).waitFor()
  assert.deepEqual(failures,[])
  await page.close()
 }
 console.log('Measured native Linux fixture displayed in both themes; no duplicate logical count, 390px bounds, explicit partial measurement.')
}finally{await browser.close()}
