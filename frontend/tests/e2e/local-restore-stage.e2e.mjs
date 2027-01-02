// Actual local host authority, not whole-workspace UI restore. Only declared
// typed resources can be staged; directory publication happens atomically.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {randomBytes} from 'node:crypto'
import {mkdir} from 'node:fs/promises'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const id=()=>randomBytes(16).toString('hex')
const original=id(),target=id(),article=id()
const makeProject=(id,name)=>({id,revision:0,schema:2,name,locale:'en',format:'portrait',pages:[{id:'page',duration:5,zoom:100,size:82,align:'left',logo:'none',accent:'silver',en:{title:name},fr:{title:name}}]})
let generation=''
async function call(method,path,body,want=200,token=''){
 const r=await fetch(base+path,{method,headers:{...(generation?{'X-Studio-Workspace':generation}:{}),...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Studio-Restore':token}:{})},body:body?JSON.stringify(body):undefined})
 const text=await r.text()
 assert.equal(r.status,want,method+' '+path+' '+text.slice(0,200))
 if(r.status===200){generation=r.headers.get('x-studio-workspace');assert.ok(generation)}
 return {json:JSON.parse(text),headers:r.headers}
}
const local='/api/account/local-spaces',stage=local+'/restore/'
const billing=await call('GET','/api/billing')
assert.equal(billing.headers.get('x-studio-local-restore'),'available')
await call('PUT','/api/projects/'+original,makeProject(original,'Original workspace'))
const manifest='a'.repeat(64)
const begin=(await call('POST',stage+'begin',{name:'Independent recovered copy',locale:'en',zone:'UTC',manifest,
 projects:[{id:target,kind:'visual'},{id:article,kind:'article'}],brand:true})).json
const prior=generation
assert.ok(begin.id&&begin.token)
assert.ok(!(await call('GET',local)).json.organisations.some(o=>o.id===begin.id))
await call('POST',local+'/switch',{id:begin.id},403)
await call('GET','/api/projects/'+target,undefined,404)
await call('PUT',stage+'project/'+target,makeProject(target,'Recovered design'),403,'wrong')
await call('PUT',stage+'project/'+id(),makeProject(target,'Undeclared'),403,begin.token)
await call('PUT',stage+'project/'+target,makeProject(target,'Recovered design'),200,begin.token)
await call('PUT',stage+'project/'+target,makeProject(target,'Recovered design'),200,begin.token)
await call('PUT',stage+'project/'+target,makeProject(target,'Changed'),409,begin.token)
await call('POST',stage+'commit',{manifest,confirm:true},409,begin.token)
await call('PUT',stage+'article/'+article,{id:article,revision:0,kind:'article',title:'Recovered article',site:'',cms:'manual',scheduledAt:'',zone:'UTC',status:'draft',blocks:[]},200,begin.token)
await call('PUT',stage+'brand',{brand:{name:'Recovered brand',logo:'',accent:'#126747',ink:'#222222',paper:'#FAF9F6',font:'Inter'},packs:[]},200,begin.token)
await call('POST',stage+'commit',{manifest,confirm:true},200,begin.token)
assert.equal(generation,prior)
assert.deepEqual((await call('GET','/api/projects')).json.map(p=>p.id),[original])
assert.ok((await call('GET',local)).json.organisations.some(o=>o.id===begin.id))
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const page=await browser.newPage({viewport:{width:1480,height:960},serviceWorkers:'block'})
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000)
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 await page.goto(base+'/#home')
 const current=page.locator('.ws-current-client')
 await current.click()
 await page.locator('.org-panel .org-select').filter({hasText:'Independent recovered copy'}).click()
 await current.getByText('Independent recovered copy',{exact:true}).waitFor()
 generation=''
 await call('GET','/api/billing')
 assert.deepEqual((await call('GET','/api/projects')).json.map(p=>p.id),[target])
 assert.equal((await call('GET','/api/articles/'+article)).json.title,'Recovered article')
 assert.equal((await call('GET','/api/kits')).json.brand.name,'Recovered brand')
 await page.goto(base+'/#projects')
 await page.getByText('Recovered design',{exact:true}).first().waitFor()
 assert.equal(await page.getByText('Original workspace',{exact:true}).count(),0)
 await page.screenshot({path:out+'/local-stage-committed.png',animations:'disabled'})
 assert.deepEqual(errors,[])
 console.log('Real isolated local host: pending hidden, token and resource restrictions, idempotent exact writes, commit only when complete, explicit switch, original unchanged.')
}finally{await browser.close()}
