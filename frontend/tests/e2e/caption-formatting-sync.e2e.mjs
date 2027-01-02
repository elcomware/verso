// Opt-in editable project sync must retain manual caption emphasis without
// making a publishing connection or altering the plain caption.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {build,children,home,launch,stopServers} from '../fixtures/account-lab.mjs'
import {button,plan,signIn,snapshot,route} from '../fixtures/account-client.mjs'
import {createProject} from '../../src/features/projects/model.ts'
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const out=process.env.STUDIO_RESULTS||'test-results/caption-formatting-sync'
await mkdir(out,{recursive:true})
const errors=[],external=[]
try{
 const accounts=build('accounts','./internal/adapters/accounthost'),studio=build('studio','-tags','server','.')
 const service=await launch(accounts,'central'),one=await launch(studio,'first',service),two=await launch(studio,'second',service)
 async function open(origin){
  const p=await browser.newPage({viewport:{width:1366,height:768},colorScheme:'light',locale:'en-GB',serviceWorkers:'block'})
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(external.push(new URL(r.request().url()).hostname),r.abort()))
  await p.goto(origin+'/#settings');await plan(p)
  const who=await signIn(p,'caption-owner@example.test')
  await p.getByTitle('Close plan').click();await route(p,'home');await p.locator('.sh-home').waitFor()
  return {p,who}
 }
 const a=await open(one),b=await open(two)
 assert.equal(a.who,b.who)
 const original=createProject()
 original.name='Manual caption sync'
 const plain='Studio notes\nAïcha 🌿'
 const styles=[{mark:'bold',text:'Studio notes'},{mark:'text',text:'\nAïcha 🌿'}]
 original.pages[0].channelCaptions={en:{linkedin:plain}}
 original.pages[0].captionFormatting={en:{'channel:linkedin':styles}}
 const billing=await a.p.request.get(one+'/api/billing')
 const headers={'x-studio-workspace':billing.headers()['x-studio-workspace']}
 const response=await a.p.request.put(one+'/api/projects/'+original.id,{data:original,headers})
 assert.ok(response.ok(),await response.text())
 const meta=await response.json()
 assert.deepEqual(await snapshot(b.p,'projects'),[])
 const enable=await a.p.request.post(one+'/api/project-sync/'+original.id,{data:{enabled:true,revision:meta.revision},headers})
 assert.equal((await enable.json()).state,'synced')
 await b.p.goto(two+'/#settings');await plan(b.p)
 await Promise.all([b.p.waitForEvent('load'),button(b.p,'Sync now').click()])
 await b.p.locator('.ss-projects').waitFor()
 assert.ok((await snapshot(b.p,'projects')).some(r=>r.id===original.id))
 const restored=await snapshot(b.p,'projects/'+original.id)
 assert.deepEqual(restored.pages[0].captionFormatting,original.pages[0].captionFormatting)
 assert.equal(restored.pages[0].channelCaptions.en.linkedin,plain)
 await b.p.reload();await route(b.p,'home');await b.p.getByText(original.name,{exact:true}).first().click()
 await b.p.locator('.pe-board canvas').first().waitFor()
 await b.p.locator('.sv-modes [data-stage=publish]').click()
 await b.p.getByLabel('Preview network',{exact:true}).selectOption('linkedin')
 const fold=b.p.locator('.sv-inspector summary[aria-label="Caption"]')
 if(!await fold.evaluate(e=>e.parentElement.open))await fold.click()
 assert.equal(await b.p.getByRole('textbox',{name:'Post caption',exact:true}).inputValue(),plain)
 assert.equal(await b.p.locator('.post-copy .sp-rich strong').textContent(),'Studio notes')
 await b.p.screenshot({path:join(out,'restored-caption.png'),animations:'disabled'})
 assert.deepEqual(await snapshot(a.p,'deliveries'),[])
 assert.deepEqual(await snapshot(b.p,'deliveries'),[])
 assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 await writeFile(join(out,'receipt.json'),JSON.stringify({id:original.id,plain,styles,restored:true,noDeliveries:true},null,2))
 console.log('Actual opt-in two-installation sync preserved manual caption and plain copy, no sends.')
}finally{await browser.close();await stopServers(children);await rm(home,{recursive:true,force:true})}
