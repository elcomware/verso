// Real local manual queue only. Never send a post or mutate connected accounts.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({ executablePath:process.env.STUDIO_BROWSER||undefined })
try {
  const page=await browser.newPage({
    viewport:{width:1480,height:960},deviceScaleFactor:2,timezoneId:'Africa/Lome',serviceWorkers:'block'
  })
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const projects=[]
  for(const id of ['field','clay','sound','coast'])projects.push(await seedDesign(page,root,id))
  const project=projects[0]
  const load=async()=> (await page.request.get(root+'/api/deliveries')).json()
  const original=await (await page.request.get(root+'/api/projects/'+project.id)).json()
  const accounts=async()=> (await page.request.get(root+'/api/channels')).json()
  const before=await accounts()
  assert.ok(before.every(c=>!c.connected))
  assert.deepEqual(await load(),[])
  const home=page.locator('.folio-home')
  const modal=page.getByRole('dialog')
  const btn=(name,scope=home)=>scope.getByRole('button',{name,exact:true})
  const click=(name,scope)=>btn(name,scope).click()
  const shot=async id=>{
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme})
      await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.querySelectorAll('.home-record img[data-rendered],.ag-preview img,dialog img')].map(i=>i.decode()))
        await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
      })
      if(id==='post'){
        await modal.getByText('Single-image delivery',{exact:true}).waitFor()
        const media=await modal.locator('.ag-large .ag-picture img').evaluate(img=>{
          const picture=img.closest('.ag-picture'),box=picture.getBoundingClientRect(),actual=img.getBoundingClientRect()
          return {fit:getComputedStyle(img).objectFit,native:img.naturalWidth>0&&img.naturalHeight>0,
            contained:actual.left>=box.left-1&&actual.right<=box.right+1&&actual.top>=box.top-1&&actual.bottom<=box.bottom+1,
            height:actual.height,viewport:innerHeight}
        })
        assert.ok(media.native&&media.contained&&media.fit==='contain'&&media.height<=media.viewport*.48+1,JSON.stringify(media))
      }
      if(id==='filters'){
        const filterSurface=await modal.locator('.ag-filter-form').evaluate(form=>{
          const dialog=form.closest('dialog')
          const submit=form.querySelector('button[type=submit]')
          // Resolve the shared semantic accent in the form's actual theme,
          // independently of the button styling. CSSOM returns both as RGB.
          const probe=document.createElement('span')
          probe.style.cssText='display:none;color:var(--sv-accent)'
          form.append(probe)
          const accent=getComputedStyle(probe).color
          probe.remove()
          return {backdrop:getComputedStyle(dialog,'::backdrop').backgroundColor,
            action:getComputedStyle(submit).backgroundColor,accent,enabled:!submit.disabled}
        })
        assert.equal(filterSurface.backdrop,'rgba(0, 0, 0, 0)','Anchored filters should not obscure the calendar')
        assert.ok(filterSurface.enabled,'Valid filters enable the Apply action')
        assert.equal(filterSurface.action,filterSurface.accent,
          'Valid Apply filters should use the current shared primary action color')
      }
      await page.screenshot({path:out+'/'+id+'-'+colorScheme+'.png',animations:'disabled'})
      console.log(colorScheme,id)
    }
  }
  await page.goto(root+'/#home')
  await home.getByText('No releases scheduled').waitFor()
  await page.waitForFunction(count =>
    document.querySelectorAll('.home-record img[data-rendered]').length === count, projects.length)
  await shot('nothing')
  const day=new Date()
  day.setUTCDate(day.getUTCDate()+2)
  const date=day.toISOString().slice(0,10)
  const year=day.getUTCFullYear()+2
  for(const [i,asset] of ['arch','veil','audio','hero'].entries()){
    const image=await readFile('../assets/builtin/images/studio/'+asset+'.jpg')
    const response=await page.request.post(root+'/api/deliveries',{data:{
      id:'schedule-'+i,project:projects[i].name,channel:i%2?'instagram':'linkedin',auto:false,
      scheduledAt:i===3?'':date+'T'+['10:30','11:00','14:00'][i]+':00Z',
      timeZone:'Africa/Lome',caption:'What makes a space feel right for learning? Start with light, shade and room to move.',
      alt:projects[i].name,image:'data:image/jpeg;base64,'+image.toString('base64')
    }})
    assert.ok(response.ok(),await response.text())
  }
  await page.reload()
  const jobs=home.locator('.ag-job')
  await jobs.nth(3).waitFor()
  const queue=await load()
  await click('Filters')
  await shot('filters')
  await modal.getByLabel('Channel',{exact:true}).selectOption('linkedin')
  await modal.getByLabel('From').fill(date)
  await modal.getByLabel('Through').fill('2001-01-01')
  assert.ok(await btn('Apply filters',modal).isDisabled())
  await click('Cancel',modal)
  assert.equal(await jobs.count(),4)
  await click('Filters')
  await modal.getByLabel('Channel',{exact:true}).selectOption('linkedin')
  await modal.getByLabel('Delivery status').selectOption('scheduled')
  await modal.getByLabel('From').fill(date)
  await modal.getByLabel('Through').fill(date)
  await click('Apply filters',modal)
  assert.equal(await jobs.count(),2)
  await click('Filters (4)')
  await click('Reset',modal)
  await click('Apply filters',modal)
  assert.equal(await jobs.count(),4)
  await click('Calendar')
  const grid=home.locator('.ag-week.monthly')
  const dates=grid.locator('button.ag-day')
  const datePicker=home.getByLabel('Go to date',{exact:true})
  for(const [target,count,first,last] of [
    ['2027-02-15',28,'2027-02-01','2027-02-28'],
    ['2027-01-15',35,'2026-12-28','2027-01-31'],
    ['2027-05-15',42,'2027-04-26','2027-06-06'],
  ]){
    await datePicker.fill(target)
    await grid.locator('[data-date="'+target+'"][aria-pressed=true]').waitFor()
    assert.equal(await dates.count(),count,'Actual complete weeks for '+target)
    assert.equal(await dates.first().getAttribute('data-date'),first)
    assert.equal(await dates.last().getAttribute('data-date'),last)
    assert.equal(await grid.locator('button[aria-pressed=true]').count(),1)
    assert.match(await dates.first().getAttribute('aria-label'),/Monday/i)
    assert.match(await dates.last().getAttribute('aria-label'),/Sunday/i)
  }
  // Adjacent dates remain genuine navigable days, not filler cells.
  await dates.first().click()
  await grid.locator('[data-date="2027-04-26"][aria-pressed=true]').waitFor()
  if(await modal.isVisible())await click('Close',modal)
  await datePicker.fill(date)
  const selected=home.locator('.ag-day[aria-pressed=true]')
  await selected.getByText('3 posts').waitFor({state:'attached'})
  await page.evaluate(()=>document.querySelector('.ss-body').scrollTo(0,0))
  await shot('calendar')
  await selected.click()
  await modal.locator('.ag-post img').waitFor()
  await shot('post')
  await click('Manage post',modal)
  await modal.getByText(project.name,{exact:true}).waitFor()
  await modal.locator('.ag-thumb img').waitFor()
  await shot('actions')
  await click('Done',modal)
  await btn('Open project',modal).waitFor()
  await click('Manage post',modal)
  await click('Reschedule',modal)
  const dateInput=modal.getByLabel('Date',{exact:true}),timeInput=modal.getByLabel('Time',{exact:true})
  assert.equal(await dateInput.count(),1);assert.equal(await timeInput.count(),1)
  const dateTime={fill:async value=>{const [date,time]=value.split('T');await dateInput.fill(date);await timeInput.fill(time)}}
  await dateTime.fill('2001-01-01T09:30')
  assert.ok(await btn('Save time',modal).isDisabled())
  await modal.getByLabel('Time zone',{exact:true}).selectOption('America/New_York')
  // A gap cannot be scheduled. A repeated hour needs an explicit occurrence.
  await dateTime.fill('2040-03-11T02:30')
  assert.ok(await btn('Save time',modal).isDisabled())
  await dateTime.fill('2040-11-04T01:30')
  assert.ok(await btn('Save time',modal).isDisabled())
  await modal.getByLabel(/Clock change/).selectOption('later')
  assert.ok(await btn('Save time',modal).isEnabled())
  await modal.getByLabel('Time zone',{exact:true}).selectOption('Asia/Tokyo')
  await dateTime.fill(year+'-04-27T11:15')
  await shot('reschedule')
  await click('Cancel',modal)
  await click('Cancel delivery',modal)
  await shot('cancelpost')
  await click('Keep scheduled',modal)
  await click('Close',modal)
  assert.deepEqual(await load(),queue)
  await click('All dates')
  await click('Actions for '+projects[3].name)
  await click('Mark as posted',modal)
  await shot('manual')
  await click('Cancel',modal)
  await click('Close',modal)
  assert.deepEqual(await load(),queue)
  await click('Actions for '+projects[3].name)
  await click('Mark as posted',modal)
  await click('I posted this',modal)
  await home.getByText('Manual publication recorded.').waitFor()
  const manual=(await load()).find(r=>r.id==='schedule-3')
  assert.equal(manual.status,'confirmed')
  assert.ok(manual.confirmedAt && !manual.verifiedAt && !manual.receipt)
  await click('Actions for '+project.name)
  await click('Reschedule',modal)
  await modal.getByLabel('Time zone',{exact:true}).selectOption('Asia/Tokyo')
  await dateTime.fill(year+'-04-27T11:15')
  await click('Save time',modal)
  await home.getByText('New delivery time saved.').waitFor()
  const moved=await load()
  const newId=moved.find(r=>r.id==='schedule-0').replacedBy
  const newJob=moved.find(r=>r.id===newId)
  assert.equal(newJob.timeZone,'Asia/Tokyo')
  assert.equal(newJob.scheduledAt,year+'-04-27T02:15:00Z')
  await click('Filters')
  await modal.getByLabel('Delivery status').selectOption('scheduled')
  await click('Apply filters',modal)
  await click('Actions for '+project.name)
  await click('Cancel delivery',modal)
  await click('Confirm cancellation',modal)
  await home.getByText('Delivery cancelled.').waitFor()
  assert.equal((await load()).find(r=>r.id===newId).status,'cancelled')
  await click('Actions for '+projects[1].name)
  await click('Preview',modal)
  await click('Open project',modal)
  await page.locator('.pe-board canvas').first().waitFor()
  assert.deepEqual(await (await page.request.get(root+'/api/projects/'+project.id)).json(),original)
  assert.deepEqual(await accounts(),before)
  assert.deepEqual(errors,[])
  // Local labels remain translated without changing the real Monday grid.
  const french=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Africa/Lome',serviceWorkers:'block'})
  await french.addInitScript(()=>localStorage.setItem('social-studio.account-language','fr'))
  await french.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  await french.goto(root+'/#home')
  const frHome=french.locator('.folio-home .agenda')
  await frHome.getByRole('button',{name:'Calendrier',exact:true}).click()
  await frHome.getByLabel('Aller à la date',{exact:true}).fill('2027-02-15')
  const frGrid=frHome.locator('.ag-week.monthly')
  await frGrid.locator('[data-date="2027-02-15"][aria-pressed=true]').waitFor()
  assert.equal(await frGrid.locator('button.ag-day').count(),28)
  assert.match(await frGrid.locator('button.ag-day').first().getAttribute('aria-label'),/lundi.*février/i)
  assert.match(await frGrid.locator('button.ag-day').last().getAttribute('aria-label'),/dimanche.*février/i)
  await french.close()
} finally {
  await browser.close()
}
