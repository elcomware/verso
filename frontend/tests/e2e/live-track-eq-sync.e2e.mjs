// Actual opt-in sync of a non-destructive EQ and approved original recording.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {build,children,home,launch,stopServers} from '../fixtures/account-lab.mjs'
import {button,plan,signIn,snapshot,route} from '../fixtures/account-client.mjs'
import {addAudio} from '../helpers/audio-tracks.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
const out=process.env.STUDIO_RESULTS||'test-results/live-track-eq-sync'
await mkdir(out,{recursive:true})
const file=join(out,'Diagnostic.wav')
execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','aevalsrc=.08*sin(2*PI*1400*t):s=48000:d=3',file])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[],external=[]
try{
 const accounts=build('accounts','./internal/adapters/accounthost'),studio=build('studio','-tags','server','.')
 const service=await launch(accounts,'central'),one=await launch(studio,'first',service),two=await launch(studio,'second',service)
 async function open(origin){
  const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:'light',locale:'en-GB',serviceWorkers:'block'})
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():(external.push(new URL(r.request().url()).hostname),r.abort()))
  await p.goto(origin+'/#settings');await plan(p)
  const who=await signIn(p,'eq-owner@example.test')
  await p.getByTitle('Close plan').click();await route(p,'home');await p.locator('.sh-home').waitFor()
  return {p,who}
 }
 const a=await open(one),b=await open(two)
 assert.equal(a.who,b.who)
 const p=a.p,q=b.p
 await route(p,'videos');await button(p,'Blank video').click()
 await button(p,'Project options').click()
 const title='Track EQ sync proof'
 await p.getByLabel('Project name',{exact:true}).fill(title);await button(p,'Rename').click()
 await p.locator('.sv-modes [data-stage="video"]').click()
 await button(p,'Audio settings').click();await addAudio(p,'Voiceover')
 await p.getByLabel('Import audio file',{exact:true}).setInputFiles(file)
 await openVideoGroups(p,'Audio source','Custom equalizer')
 await p.getByRole('checkbox',{name:/I own this recording/}).check()
 const eq=p.locator('.pm-custom-eq')
 await eq.getByLabel('Equalizer application',{exact:true}).selectOption('track')
 await button(eq,'Mid').click()
 for(const [name,val] of [['Frequency value',1400],['Gain value',5],['Width (Q) value',3]]){
  const field=eq.getByRole('spinbutton',{name,exact:true});await field.fill(String(val));await field.press('Enter')
 }
 await button(eq,'Apply track EQ').click();await eq.getByText('Track EQ active',{exact:true}).waitFor()
 const hash=page=>page.locator('.pm-audio-source audio').evaluate(async el=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await(await fetch(el.src)).arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''))
 const originalHash=await hash(p)
 const original=(await snapshot(p,'projects')).find(r=>r.name===title);assert.ok(original)
 assert.ok(!(await snapshot(q,'projects')).some(r=>r.id===original.id))
 const consent=async()=>{await button(p,'Project options').click();await button(p,'Sync project').click();return p.getByRole('region',{name:'Project storage'})}
 let panel=await consent();await button(panel,'Enable sync').click();await p.getByText('Saved and synced',{exact:true}).waitFor()
 panel=await consent()
 if(!await panel.locator('.source-tools').evaluate(e=>e.open))await panel.locator('.source-tools summary').click()
 await button(panel,'Upload all audio').click();await button(panel,'Confirm upload').click()
 await panel.getByText(/Upload complete/).waitFor();await button(panel,'Close sync settings').click()
 await q.goto(two+'/#settings');await plan(q)
 await Promise.all([q.waitForEvent('load'),button(q,'Sync now').click()])
 await q.getByText(title,{exact:true}).first().click()
 await q.locator('.pm-sound[aria-label$=" · Diagnostic.wav"]').waitFor()
 await button(q,'Audio settings').click();await q.locator('.pm-sound[aria-label$=" · Diagnostic.wav"]').click()
 await openVideoGroups(q,'Audio source','Custom equalizer')
 const restored=q.locator('.pm-custom-eq')
 await restored.getByText('Track EQ active',{exact:true}).waitFor();await button(restored,'Mid').click()
 for(const [name,val] of [['Frequency value',1400],['Gain value',5],['Width (Q) value',3]])
  assert.equal(Number(await restored.getByRole('spinbutton',{name,exact:true}).inputValue()),val)
 assert.equal(await hash(q),originalHash)
 await q.screenshot({path:join(out,'restored-eq.png'),animations:'disabled'})
 assert.deepEqual(external,[]);assert.deepEqual(errors,[])
 await writeFile(join(out,'receipt.json'),JSON.stringify({project:original.id,source:originalHash,mid:[1400,5,3],restored:true},null,2))
 console.log('Actual opt-in two-installation sync restored active track EQ and exact original recording.')
}finally{await browser.close();await stopServers(children);await rm(home,{recursive:true,force:true})}
