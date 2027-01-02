// Real signed release check through the application host and browser.
// An ephemeral local TLS source and signing key are used exclusively for testing.
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {execFileSync,spawn} from 'node:child_process'
import {createServer} from 'node:https'
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {chromium} from 'playwright'
import {reviewDesktop} from '../helpers/review-viewport.mjs'

const root=await mkdtemp(join(tmpdir(),'verso-signed-release-'))
const output=resolve(process.env.STUDIO_RESULTS||'test-results/signed-release-review')
await mkdir(output,{recursive:true})
const certificate=join(root,'ca.pem'),tlsKey=join(root,'tls.key')
let source,app,browser
try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-sha256','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',tlsKey,'-out',certificate],{stdio:'ignore'})
  const {publicKey,privateKey}=generateKeyPairSync('ed25519')
  const key=publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('base64')
  const now=Date.now()
  const payload=Buffer.from(JSON.stringify({product:'Verso',channel:'stable',version:'999999.0.0',publishedAt:new Date(now-60000).toISOString(),expiresAt:new Date(now+3600000).toISOString()}))
  const signed={payload:payload.toString('base64'),signature:sign(null,payload,privateKey).toString('base64')}
  const previewKeys=generateKeyPairSync('ed25519')
  const previewKey=previewKeys.publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('base64')
  const previewPayload=Buffer.from(JSON.stringify({product:'Verso',channel:'preview',version:'999999.0.0-beta.2',publishedAt:new Date(now-60000).toISOString(),expiresAt:new Date(now+3600000).toISOString(),notes:'Signed preview notes: improved workspace controls.'}))
  const previewSigned={payload:previewPayload.toString('base64'),signature:sign(null,previewPayload,previewKeys.privateKey).toString('base64')}
  const requests=[]
  let tamper=false
  source=createServer({cert:await readFile(certificate),key:await readFile(tlsKey)},(req,res)=>{
    requests.push({method:req.method,url:req.url,headers:req.headers})
    res.setHeader('Content-Type','application/json')
    const isPreview=req.url==='/preview',body=isPreview?previewSigned:signed,raw=isPreview?previewPayload:payload
    res.end(JSON.stringify(tamper?{...body,payload:Buffer.from(raw.toString().replace('999999.0.0','999998.0.0')).toString('base64')}:body))
  })
  await new Promise((ok,fail)=>{source.once('error',fail);source.listen(0,'127.0.0.1',ok)})
  const port=Number(process.env.STUDIO_PORT||7891),base='http://127.0.0.1:'+port
  const binary=resolve(process.env.STUDIO_TEST_SERVER||'../bin/verso-server')
  app=spawn(binary,['-port',String(port),'-data',join(root,'data')],{env:{PATH:process.env.PATH,HOME:root,SSL_CERT_FILE:certificate,VERSO_UPDATE_MANIFEST_URL:'https://127.0.0.1:'+source.address().port+'/stable',VERSO_UPDATE_MANIFEST_PUBLIC_KEY:key,VERSO_UPDATE_PREVIEW_MANIFEST_URL:'https://127.0.0.1:'+source.address().port+'/preview',VERSO_UPDATE_PREVIEW_MANIFEST_PUBLIC_KEY:previewKey},stdio:['ignore','pipe','pipe']})
  let logs=''
  app.stdout.on('data',v=>logs+=v.toString());app.stderr.on('data',v=>logs+=v.toString())
  for(let i=0;i<100;i++){
    try{if((await fetch(base)).ok)break}catch{}
    if(app.exitCode!==null)throw Error(logs)
    if(i===99)throw Error('App did not start: '+logs)
    await new Promise(r=>setTimeout(r,100))
  }
  browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
  for(const theme of ['light','dark']){
    tamper=false
    const page=await browser.newPage({...reviewDesktop,colorScheme:theme,serviceWorkers:'block'})
    const failures=[],external=[]
    page.on('pageerror',e=>failures.push(e.message))
    await page.route('**/*',r=>{if(new URL(r.request().url()).origin!==base){external.push(r.request().url());return r.abort()}return r.continue()})
    await page.goto(base+'/#settings')
    await page.locator('.ws-sections').getByRole('button',{name:'Diagnostics and recovery',exact:true}).click()
    await page.locator('.ds-diagnostics').getByRole('button',{name:'Check updates',exact:true}).click()
    const dialog=page.getByRole('dialog',{name:'About Verso'})
    await dialog.getByText('Not checked',{exact:true}).waitFor()
    const count=requests.length
    await dialog.getByRole('button',{name:'Check for updates',exact:true}).click()
    await dialog.getByText('Signature verified',{exact:true}).waitFor()
    await dialog.getByText(/A newer version is available.*999999\.0\.0/).waitFor()
    assert.equal(requests.length,count+1)
    assert.equal(await dialog.getByRole('button',{name:/install|download/i}).count(),0)
    const successBackground=await dialog.getByRole('status').evaluate(el=>getComputedStyle(el).backgroundColor)
    await page.screenshot({path:join(output,'signed-'+theme+'.png'),animations:'disabled'})
    tamper=true
    await dialog.getByRole('button',{name:'Check for updates',exact:true}).click()
    await dialog.getByText('Verification failed',{exact:true}).waitFor()
    await dialog.getByText(/Could not verify the release source/).waitFor()
    assert.equal(await dialog.getByText(/99999[89]\.0\.0/).count(),0)
    assert.equal(requests.length,count+2)
    const failureBackground=await dialog.getByRole('status').evaluate(el=>getComputedStyle(el).backgroundColor)
    assert.notEqual(failureBackground,successBackground,'A verification failure must not use the success background')
    await page.screenshot({path:join(output,'tampered-'+theme+'.png'),animations:'disabled'})
    tamper=false
    await dialog.getByLabel('Release channel',{exact:true}).selectOption('preview')
    await dialog.getByText('Not checked',{exact:true}).waitFor()
    assert.equal(requests.length,count+2,'Changing channels never performs a check')
    await dialog.getByRole('button',{name:'Check for updates',exact:true}).click()
    await dialog.getByText(/A newer version is available.*999999\.0\.0-beta\.2/).waitFor()
    assert.equal(requests.at(-1).url,'/preview')
    await page.screenshot({path:join(output,'preview-'+theme+'.png'),animations:'disabled'})
    await dialog.getByRole('button',{name:'Release notes',exact:true}).click()
    await page.getByRole('dialog',{name:'Verified release notes'}).getByText('Signed preview notes: improved workspace controls.',{exact:true}).waitFor()
    await page.screenshot({path:join(output,'release-notes-'+theme+'.png'),animations:'disabled'})
    await page.getByRole('button',{name:'Back',exact:true}).click()
    tamper=true
    await dialog.getByRole('button',{name:'Check for updates',exact:true}).click()
    await dialog.getByText('Verification failed',{exact:true}).waitFor()
    assert.equal(await dialog.getByRole('button',{name:'Release notes',exact:true}).count(),0,'Tampered notes cannot be viewed')
    assert.equal(requests.length,count+4)

    await page.setViewportSize({width:390,height:844})
    assert.equal(await dialog.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1),true)
    assert.deepEqual(failures,[]);assert.deepEqual(external,[])
    await page.close()
  }
  assert.equal(requests.length,8)
  for(const {method,url,headers} of requests){
    assert.equal(method,'GET');assert.ok(['/stable','/preview'].includes(url))
    for(const header of ['cookie','authorization','referer','x-studio-workspace','x-studio-owner'])assert.equal(headers[header],undefined)
  }
  console.log('Both themes: actual pinned-signature release and app-version comparison; tampered response rejected, no private headers, no installer.')
}finally{
  await browser?.close()
  if(app&&app.exitCode===null){app.kill();await new Promise(r=>app.once('exit',r))}
  if(source)await new Promise(r=>source.close(r))
  await rm(root,{recursive:true,force:true})
}
