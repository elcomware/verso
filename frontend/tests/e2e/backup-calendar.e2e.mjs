// Real settings controls and local backup timer, deterministic clock across
// DST. No native/background or external storage claim.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {unzipSync} from 'fflate'
import {createHash} from 'node:crypto'
import {seedDesign} from '../helpers/bundled-design.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{for(const theme of ['light','dark']){
 const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block',timezoneId:'UTC'})
 page.setDefaultTimeout(10000)
 await page.clock.install({time:new Date('2027-03-27T00:00:00Z')})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 const seeded=await seedDesign(page,base,theme==='light'?'field':'clay')
 const title='Scheduled local proof '+theme
 const api=base+'/api/projects/'+seeded.id
 const initial=await (await page.request.get(api)).json()
 assert.ok((await page.request.put(api,{data:{...initial,name:title}})).ok())
 const exact=await(await page.request.get(api)).json()
 await page.goto(base+'/#settings')
 const open=()=>page.locator('.ws-sections').getByRole('button',{name:'Backups',exact:true}).click()
 await open();const pane=page.locator('.bh-settings')
 const field=name=>pane.getByLabel(name,{exact:true})
 const toggle=pane.getByRole('switch')
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('.backupSchedule')))))
 const date=iso=>Date.parse(iso)
 await field('Backup time zone').selectOption('Europe/Paris')
 await field('Backup time').fill('02:30')
 await toggle.click()
 assert.equal((await state()).next,date('2027-03-27T01:30:00Z'))
 await field('Retention').selectOption('7')
 assert.equal((await state()).next,date('2027-03-27T01:30:00Z'),'retention must not postpone a scheduled backup')
 await page.screenshot({path:out+'/backup-clock-'+theme+'.png',animations:'disabled'})
 const advance=async(time,next)=>{
   await page.clock.setSystemTime(new Date(time))
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
   await page.waitForFunction(next=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('.backupSchedule')))).next===next,date(next))
 }
 // First actual scheduled save; Paris 02:30 is missing on March 28.
 await advance('2027-03-27T01:31:00Z','2027-03-29T00:30:00Z')
 const rows=pane.locator('.bh-history .ds-row').filter({hasText:title})
 await rows.first().waitFor();assert.equal(await rows.count(),1);assert.match(await rows.first().innerText(),/Automatic/)
 // Missed dates while closed are one catch-up, not multiple historical jobs.
 await advance('2027-03-30T02:00:00Z','2027-03-31T00:30:00Z')
 await rows.nth(1).waitFor();assert.equal(await rows.count(),2)
 assert.deepEqual(await(await page.request.get(api)).json(),exact)
 await field('Schedule').selectOption('168')
 await field('Backup weekday').selectOption('1')
 await field('Backup time zone').selectOption('America/New_York')
 await field('Backup time').fill('17:45')
 assert.equal((await state()).next,date('2027-04-05T21:45:00Z'))
 await page.reload();await open()
 assert.equal(await field('Backup time').inputValue(),'17:45')
 assert.equal(await field('Backup time zone').inputValue(),'America/New_York')
 assert.equal(await field('Backup weekday').inputValue(),'1')
 await page.setViewportSize({width:390,height:844});await field('Backup time zone').scrollIntoViewIfNeeded()
 assert.ok(await pane.locator('.bh-calendar').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1))
 const safety=await pane.locator('.ds-box').first().locator('.ds-row > span > small').evaluateAll(notes=>notes.map(n=>({
   wrap:getComputedStyle(n).whiteSpace,fit:n.scrollWidth<=n.clientWidth+1,content:n.textContent
 })))
 assert.ok(safety.length>=5&&safety.every(n=>n.wrap!=='nowrap'&&n.fit),JSON.stringify(safety))

 await page.screenshot({path:out+'/backup-clock-phone-'+theme+'.png',animations:'disabled'})
 await toggle.click();assert.equal((await state()).next,0)
 await page.setViewportSize({width:1480,height:960})
 await field('Backup content').selectOption('workspace')
 await field('Schedule').selectOption('1')
 await toggle.click()
 assert.equal((await state()).content,'workspace')
 const due=(await state()).next
 await page.clock.setSystemTime(new Date(due+1000))
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 try{
   await page.waitForFunction(d=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('.backupSchedule')))).next>d,due,{timeout:30000})
 }catch(e){console.log('Scheduled workspace state',await state());throw e}
 const settled=await state()
 assert.equal(settled.missed,0)
 assert.ok(settled.next>=due+3600000&&settled.next<due+3635000,'next hourly clock must be based on actual completion')
 const archive=pane.locator('.bh-workspace-history .ds-row')
 await archive.first().waitFor()
 assert.equal(await archive.count(),1)
 const pending=page.waitForEvent('download',{timeout:30000})
 await archive.first().getByRole('button',{name:'Download workspace archive',exact:true}).click()
 const download=await pending
 const path=out+'/scheduled-workspace-'+theme+'.zip'
 await download.saveAs(path)
 const zip=unzipSync(new Uint8Array(await readFile(path)))
 const manifest=JSON.parse(Buffer.from(zip['manifest.json'])),index=JSON.parse(Buffer.from(zip['workspace.json']))
 assert.equal(manifest.format,'verso.workspace')
 assert.ok(index.projects.some(p=>p.id===seeded.id&&p.name===title))
 for(const row of manifest.files)assert.equal(createHash('sha256').update(zip[row.path]).digest('hex'),row.sha256)
 assert.equal(await rows.count(),2,'workspace schedule must not duplicate project version backups')
 await page.screenshot({path:out+'/workspace-scheduled-'+theme+'.png',animations:'disabled'})
 await page.reload();await open()
 await archive.first().waitFor()
 assert.equal(await field('Backup content').inputValue(),'workspace')
 // A successful catch-up prunes the expired automatic archive, once.
 const oldArchive=await archive.first().locator('b,strong').first().textContent()
 const finalDue=(await state()).next
 await page.clock.setSystemTime(new Date(finalDue+8*86400000))
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await page.waitForFunction(d=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith('.backupSchedule')))).next>d,finalDue,{timeout:30000})
 assert.equal((await state()).missed,0)
 await page.waitForFunction(old=>!document.querySelector('.bh-workspace-history .ds-row')?.textContent?.includes(old),oldArchive)
 assert.equal(await archive.count(),1)
 await toggle.click();assert.equal((await state()).next,0)
 assert.deepEqual(await(await page.request.get(api)).json(),exact)
 assert.deepEqual(errors,[])
 console.log(theme,'Exact zoned clock, DST gap, two actual saved versions, unchanged source, weekly persistence, phone and disable')
 await page.close()
}}finally{await browser.close()}
