import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir,readFile } from 'node:fs/promises'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { plannerFilters } from '../helpers/planner-filters.mjs'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
async function session(mobile=false){
  const page=await browser.newPage({
    viewport:mobile?{width:390,height:844}:{width:1480,height:960},hasTouch:mobile,timezoneId:'Africa/Lome',
    deviceScaleFactor:mobile?3:2,serviceWorkers:'block',acceptDownloads:true
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  return page
}
const button=(where,label)=>where.getByRole('button',{name:label,exact:true})
const click=(where,label)=>button(where,label).click()
async function capture(page,id){
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('.agenda img')].map(i=>i.decode()))
      await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
    })
    assert.ok(await page.locator('.agenda').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Planner fits')
    if(id==='pubCalendar'){
      const reminders=page.locator('.ag-card[data-stage=reminder]')
      assert.equal(await reminders.count(),8,'All 8 actual manual reminders use the Reminder state in calendar')
      const colors=await page.locator('.ag-month').evaluate(el=>{
        const reminder=el.querySelector('.ag-card[data-stage=reminder]')
        const legend=el.nextElementSibling
        const marker=getComputedStyle(reminder.lastElementChild.firstElementChild,'::after').backgroundColor
        const r=getComputedStyle(legend.querySelector('[data-stage=reminder]'),'::before').backgroundColor
        const scheduled=getComputedStyle(legend.querySelector('[data-stage=scheduled]'),'::before').backgroundColor
        return {marker,r,scheduled}
      })
      assert.equal(colors.marker,colors.r,'The actual reminder status marker agrees with the legend')
      assert.notEqual(colors.marker,colors.scheduled,'A manual reminder must not visually claim automatic scheduling')
    }
    if(id==='pubInsights-local'){
      // Initial viewport, not a scrolled screenshot that hides real review
      // and filter controls. Both actual attention records must be fully
      // actionable within the same dashboard view.
      const layout=await page.locator('.agenda').evaluate(el=>{
        const scroll=el.closest('.ss-body')
        if(scroll)scroll.scrollTop=0
        const edge=Math.min(innerHeight,scroll?.getBoundingClientRect().bottom??innerHeight)
        const rows=[...el.querySelectorAll('.ag-insights .ag-attention')].map(row=>{
          const b=row.getBoundingClientRect()
          return {top:b.top,bottom:b.bottom,height:b.height,
            hit:row.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}
        })
        const graph=el.querySelector('.ag-bars').getBoundingClientRect()
        const controls=[...el.querySelectorAll(':scope>.ri-open,:scope>.ag-tools select,:scope>.ag-tools button,.ag-insights>header select,.ag-insights>header button')].filter(btn=>btn.getBoundingClientRect().height>0)
        return {edge,rows,chart:graph.height,controls:controls.map(btn=>{const b=btn.getBoundingClientRect();return {top:b.top,bottom:b.bottom}})}
      })
      console.log(colorScheme,'Insights initial viewport',layout)
      assert.ok(layout.rows.length>0&&layout.rows.every(row=>row.top>=0&&row.bottom<=layout.edge-12&&row.height>=40&&row.hit),'Every real attention row fits and is actionable')
      assert.ok(layout.chart>=140,'Do not collapse the actual computed plot')
      assert.ok(layout.controls.length>=4&&layout.controls.every(b=>b.top>=0&&b.bottom<=layout.edge),'Review inbox, real filters/month and CSV remain in view')
    }
    await page.screenshot({path:out+'/'+id+'-'+colorScheme+'.png',animations:'disabled'})
    console.log(colorScheme,id)
  }
}
try{
  const page=await session()
  const design=await seedDesign(page,root,'field')
  const queue=async()=> (await page.request.get(root+'/api/deliveries')).json()
  const months=new Date()
  const start=new Date(Date.UTC(months.getUTCFullYear()+1,4,10,10,30))
  const date=start.toISOString().slice(0,10)
  const titles=[design.name,'The Brand Book','Room to Work','In Good Hands','New arrivals','Coastal Forms','Fresh ideas','Autumn studio']
  for(const [i,name] of titles.entries()){
    const file=['arch','audio','petal','veil','hero','run','jazz','arch'][i]
    const image=await readFile('../assets/builtin/images/studio/'+file+'.jpg')
    const time=new Date(+start+[0,3,23,29,84,139,221,313][i]*3600000).toISOString()
    const result=await page.request.post(root+'/api/deliveries',{data:{
      id:'publication-'+i,project:name,auto:false,channel:i%2?'instagram':'linkedin',scheduledAt:time,
      timeZone:'Africa/Lome',alt:name,caption:'Make space for a new perspective.',image:'data:image/jpeg;base64,'+image.toString('base64')
    }})
    assert.ok(result.ok(),await result.text())
  }
  const ready=await page.request.post(root+'/api/deliveries',{data:{
    id:'manual-1',project:'Studio arrival',auto:false,channel:'linkedin',scheduledAt:'',timeZone:'Africa/Lome',
    alt:'At the studio',caption:'Visit our studio.',
    image:'data:image/jpeg;base64,'+(await readFile('../assets/builtin/images/studio/hero.jpg')).toString('base64')
  }})
  assert.ok(ready.ok(),await ready.text())
  assert.ok((await page.request.post(root+'/api/deliveries/manual-1/confirm',{data:{posted:true}})).ok())
  const original=await queue()
  await page.goto(root+'/#home')
  await page.locator('.home-open-planner').click()
  await page.waitForURL('**/#planner')
  const board=page.locator('.agenda')
  const modal=page.getByRole('dialog')
  await board.getByLabel('Go to date').fill(date)
  await board.locator('.ag-job').first().waitFor()
  await board.locator('.ag-card .ag-thumb img').nth(7).waitFor()
  const monthSize=iso=>{
    const first=new Date(iso.slice(0,7)+'-01T12:00:00Z')
    const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
    return Math.ceil((((first.getUTCDay()+6)%7)+days)/7)*7
  }
  assert.equal(await board.locator('.ag-cell').count(),monthSize(date),'Month contains only the needed complete calendar weeks')
  await capture(page,'pubCalendar')
  const scope=board.getByRole('group',{name:'Calendar scope'})
  assert.equal(await button(scope,'Month').getAttribute('aria-pressed'),'true')
  const shift=(iso,days)=>{
    const value=new Date(iso+'T12:00:00Z')
    value.setUTCDate(value.getUTCDate()+days)
    return value.toISOString().slice(0,10)
  }
  const weekStart=iso=>shift(iso,-((new Date(iso+'T12:00:00Z').getUTCDay()+6)%7))
  const expectedWeek=iso=>Array.from({length:7},(_,i)=>shift(weekStart(iso),i))
  const displayedDates=()=>board.locator('.ag-cell').evaluateAll(cells=>cells.map(cell=>cell.dataset.date))
  await click(scope,'Week')
  assert.equal(await button(scope,'Week').getAttribute('aria-pressed'),'true')
  assert.deepEqual(await displayedDates(),expectedWeek(date),'Monday through Sunday surrounding selected date')
  assert.equal(await board.getByLabel('Go to date').inputValue(),date)
  assert.equal(await board.locator('.ag-cell[data-date="'+date+'"] .ag-day').getAttribute('aria-pressed'),'true')
  assert.ok(await board.locator('.ag-card').count()>0)
  await capture(page,'pubCalendar-week')
  for(const width of [1024,768]){
    await page.setViewportSize({width,height:760})
    assert.equal(await board.locator('.ag-cell').count(),7)
    assert.ok(await board.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Weekly grid fits compact desktop')
    assert.ok(await scope.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Calendar scope fits compact desktop')
  }
  await page.setViewportSize({width:1480,height:960})
  const weeklyCard=board.locator('.ag-card').filter({hasText:titles[0]}).first()
  await weeklyCard.waitFor()
  assert.equal(await weeklyCard.getAttribute('draggable'),'true')
  const weeklyTarget=expectedWeek(date).find(day=>day!==date)
  await weeklyCard.dragTo(board.locator('.ag-cell[data-date="'+weeklyTarget+'"]'))
  assert.equal((await modal.getByLabel('Date',{exact:true}).inputValue())+'T'+(await modal.getByLabel('Time',{exact:true}).inputValue()),weeklyTarget+'T10:30')
  await click(modal,'Cancel')
  await click(modal,'Close')
  assert.deepEqual(await queue(),original)
  await click(board,'Next week')
  assert.deepEqual(await displayedDates(),expectedWeek(shift(date,7)))
  assert.equal(await board.getByLabel('Go to date').inputValue(),shift(date,7))
  await click(board,'Previous week')
  assert.deepEqual(await displayedDates(),expectedWeek(date))
  await board.getByLabel('Go to date').fill('2028-12-31')
  assert.deepEqual(await displayedDates(),expectedWeek('2028-12-31'))
  await click(board,'Next week')
  assert.deepEqual(await displayedDates(),expectedWeek('2029-01-07'))
  assert.equal(await board.getByLabel('Go to date').inputValue(),'2029-01-07')
  await click(board,'Previous week')
  await board.getByLabel('Go to date').fill(date)
  // Filters affect the same real deliveries in either scope.
  await board.getByLabel('Channel',{exact:true}).selectOption('instagram')
  await board.getByLabel('Go to date').fill(date)
  assert.ok(await board.locator('.ag-card').count()>0)
  assert.equal(await weeklyCard.count(),0)
  await board.getByLabel('Channel',{exact:true}).selectOption('')
  await board.getByLabel('Go to date').fill(date)
  await click(scope,'Month')
  assert.equal(await button(scope,'Month').getAttribute('aria-pressed'),'true')
  assert.equal(await board.locator('.ag-cell').count(),monthSize(date))
  assert.equal(await board.getByLabel('Go to date').inputValue(),date)
  for(const [selected,count,first,last] of [['2027-02-01',28,'2027-02-01','2027-02-28'],['2027-05-01',42,'2027-04-26','2027-06-06']]){
    await board.getByLabel('Go to date').fill(selected)
    const dates=await displayedDates()
    assert.equal(dates.length,count)
    assert.equal(dates[0],first)
    assert.equal(dates.at(-1),last)
  }
  await board.getByLabel('Go to date').fill(date)
  await click(board,'Next month')
  assert.equal(await board.getByLabel('Go to date').inputValue(),date.slice(0,5)+'06-01')
  await click(board,'Previous month')
  await board.getByLabel('Go to date').fill(date)
  assert.equal(await board.locator('.ag-cell').count(),monthSize(date))
  assert.deepEqual(await queue(),original)
  const card=board.locator('.ag-card').first()
  const target=date.slice(0,-2)+'17'
  await card.dragTo(board.locator('.ag-cell[data-date="'+target+'"]'))
  assert.equal((await modal.getByLabel('Date',{exact:true}).inputValue())+'T'+(await modal.getByLabel('Time',{exact:true}).inputValue()),target+'T10:30')
  await click(modal,'Cancel')
  await click(modal,'Close')
  assert.deepEqual(await queue(),original)
  await card.click()
  await click(modal,'Manage post')
  await click(modal,'Done')
  await click(modal,'Close')
  await click(board,'Queue')
  await board.locator('.ag-preview img').waitFor()
  assert.deepEqual(await board.locator('[data-queue-group]').evaluateAll(groups=>groups.map(group=>[group.getAttribute('data-queue-group'),group.querySelectorAll('.ag-job').length])),[['upcoming',8],['completed',1]],'Queue groups real deliveries by action status, not just date')
  assert.equal(Date.parse(await board.locator('[data-queue-group=upcoming] .ag-pick time').first().getAttribute('datetime')),+start)
  assert.match(await board.locator('[data-queue-group=upcoming] .ag-pick time').first().innerText(),/May/i)
  await capture(page,'pubQueue')
  await click(board,'Edit schedule')
  await click(modal,'Cancel')
  await click(modal,'Close')
  await click(board,'Actions for '+titles[1])
  await click(modal,'Reschedule')
  await click(modal,'Cancel')
  await click(modal,'Close')
  await click(board,'Insights')
  const panels=board.locator('.ag-insights')
  await panels.getByText('Delivery overview').waitFor()
  assert.deepEqual(await panels.locator('dd').allTextContents(),['1','0','8','2'])
  await capture(page,'pubInsights')
  await board.getByLabel('Channel',{exact:true}).selectOption('instagram')
  assert.deepEqual(await panels.locator('dd').allTextContents(),['0','0','4','1'])
  await panels.getByLabel('Schedule month').selectOption(date.slice(0,7))
  const [download]=await Promise.all([page.waitForEvent('download'),click(panels,'Export CSV')])
  const csv=await readFile(await download.path(),'utf8')
  assert.ok(csv.includes(date.slice(0,7)+',instagram,0,0,4,0,0,0'))
  assert.doesNotMatch(csv,/linkedin|Studio arrival|Make space/)
  await click(panels,'Open queue')
  assert.equal(await board.locator('.ag-job').count(),4)
  await board.getByLabel('Channel',{exact:true}).selectOption('')
  assert.equal(await board.locator('.ag-job').count(),9)
  assert.deepEqual(await queue(),original)
  const opened=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/projects/'+design.id)&&r.ok())
  await click(board,'Open project')
  await page.locator('.pe-board').waitFor()
  await opened
  await page.close()
  // Simulate only read-only workspace membership at the billing boundary.
  // Deliveries remain actual local rows; no provider operation is authorised.
  const reader=await session()
  await reader.route(root+'/api/billing',async route=>{
    const response=await route.fetch()
    const plan=await response.json()
    const id='a'.repeat(32)
    await route.fulfill({headers:{'X-Studio-Workspace':response.headers()['x-studio-workspace']},json:{...plan,signedIn:true,accountEnabled:true,accountId:id,
      workspace:{id,role:'reviewer',actions:['jobs.read','projects.read','assets.read']}}})
  })
  await reader.goto(root+'/#planner')
  const readBoard=reader.locator('.agenda')
  await readBoard.getByLabel('Go to date').fill(date)
  await click(readBoard.getByRole('group',{name:'Calendar scope'}),'Week')
  const readCard=readBoard.locator('.ag-card').first()
  await readCard.waitFor()
  assert.equal(await readCard.getAttribute('draggable'),'false')
  assert.equal(await readCard.evaluate(el=>el.dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:new DataTransfer()}))),false)
  assert.equal(await button(readBoard,'Schedule post').count(),0)
  assert.deepEqual(await (await reader.request.get(root+'/api/deliveries')).json(),original)
  await reader.close()
  const french=await session()
  await french.addInitScript(()=>localStorage.setItem('social-studio.account-language','fr'))
  await french.goto(root+'/#planner')
  const translated=french.locator('.agenda')
  await translated.locator('.ag-cell').first().waitFor()
  await translated.getByLabel('Aller à la date',{exact:true}).fill(date)
  const frenchScope=translated.getByRole('group',{name:'Période du calendrier'})
  await click(frenchScope,'Semaine')
  assert.equal(await translated.locator('.ag-cell').count(),7)
  await button(translated,'Semaine suivante').waitFor()
  await click(frenchScope,'Mois')
  assert.equal(await translated.locator('.ag-cell').count(),monthSize(date))
  await french.close()
  const phone=await session(true)
  const list=phone.locator('.agenda')
  await phone.goto(root+'/#home')
  await phone.locator('.ws-dock').getByRole('button',{name:/planner/i}).tap()
  await list.getByLabel('Go to date').fill(date)
  await list.locator('.ag-job .ag-thumb img').nth(3).waitFor()
  async function compactAgenda(agenda,expectFour=false){
    const g=await agenda.evaluate(el=>{
      const bounds=e=>e.getBoundingClientRect()
      const dock=document.querySelector('.ws-dock')
      const first=bounds(el.querySelector('.ag-job'))
      const last=bounds(el.querySelectorAll('.ag-job')[3])
      const controls=[...el.querySelectorAll('.ag-head .sb,.ag-head .iconbtn,.ag-mode button,.ag-phone-controls button,.ag-phone-controls .ag-zone,.ag-tools .ag-date,.ag-tools .iconbtn,.ag-tools .sb,.ag-week .ag-day,.ag-job .iconbtn,.ag-job .ag-pick')]
      return {width:el.clientWidth,scroll:el.scrollWidth,first:first.top,last:last.bottom,dock:bounds(dock).top,jump:[...el.querySelectorAll('.ag-jump button')].map(e=>{const r=bounds(e);return {height:r.height,bottom:r.bottom,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}}),controls:controls.map(e=>[(e.querySelector('select')?.getAttribute('aria-label')||e.textContent.trim()),bounds(e).width,bounds(e).height])}
    })
    console.log('compact agenda',g)
    assert.ok(g.scroll<=g.width+1,'Agenda fits phone')
    assert.ok(g.controls.every(([,w,h])=>w>=24&&h>=32),'Agenda controls retain generous hit area')
    if(expectFour){
      assert.ok(g.last<=g.dock-16,'Four complete deliveries plus breathing room visible above bottom navigation at 390×844')
      assert.equal(g.jump.length,2,'Keep actual earlier and later navigation in the initial view')
      assert.ok(g.jump.every(b=>b.height>=32&&b.bottom<=g.dock-8&&b.hit),'Both genuine schedule navigation buttons visible and actionable')
    }
  }
  for(const width of [320,360,390]){
    await phone.setViewportSize({width,height:844})
    await compactAgenda(list,width===390)
  }
  await capture(phone,'planner-mobile')
  await compactAgenda(list,true)
  const frenchPhone=await session(true)
  await frenchPhone.addInitScript(()=>localStorage.setItem('social-studio.account-language','fr'))
  await frenchPhone.goto(root+'/#planner')
  const frenchList=frenchPhone.locator('.agenda')
  await frenchList.getByLabel('Aller à la date').fill(date)
  await frenchList.locator('.ag-job').nth(3).waitFor()
  for(const width of [320,360,390]){
    await frenchPhone.setViewportSize({width,height:844})
    await compactAgenda(frenchList,width===390)
  }
  await capture(frenchPhone,'planner-mobile-fr')
  await compactAgenda(frenchList,true)
  await frenchPhone.close()
  await list.locator('.ag-pick').first().tap()
  const sheet=phone.getByRole('dialog')
  await sheet.locator('.ag-post img').waitFor()
  for(const width of [320,360,390]){
    await phone.setViewportSize({width,height:844})
    await phone.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    const geometry=await sheet.evaluate(el=>{
      const r=el.getBoundingClientRect(), image=el.querySelector('.ag-post img'), art=image.getBoundingClientRect()
      const footer=[...el.querySelectorAll('.ag-large footer button')].map(button=>{
        const b=button.getBoundingClientRect()
        return {height:b.height,visible:b.top>=r.top&&b.bottom<=r.bottom&&button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}
      })
      return {width:r.width,top:r.top,bottom:r.bottom,left:r.left,right:r.right,artHeight:art.height,
        ratio:art.width/art.height,imageRatio:image.naturalWidth/image.naturalHeight,footer,scroll:el.scrollWidth,client:el.clientWidth}
    })
    assert.ok(geometry.left>=11&&geometry.right<=width-11&&geometry.top>=11&&geometry.bottom<=833,JSON.stringify(geometry))
    assert.ok(geometry.artHeight<=254&&Math.abs(geometry.ratio-geometry.imageRatio)<.02,'Complete portrait stays undistorted in the compact post preview')
    assert.equal(geometry.footer.length,2)
    assert.ok(geometry.footer.every(b=>b.height>=43&&b.visible)&&geometry.scroll<=geometry.client+1,JSON.stringify(geometry))
  }
  await capture(phone,'post-mobile')
  await click(sheet,'Manage post')
  await click(sheet,'Close')
  await plannerFilters(phone)('Channel','instagram')
  await list.getByLabel('Go to date').fill(date)
  assert.equal(await list.locator('.ag-job').count(),2)
  await click(list,'Calendar')
  assert.equal(await list.locator('.ag-day').count(),monthSize(date),'Mobile month has the same complete real weeks as desktop')
  assert.equal(await list.getByRole('group',{name:'Calendar scope'}).count(),0)
  await click(list,'Queue')
  assert.equal(await list.locator('.ag-job').count(),4)
  await click(list,'Schedule post')
  await sheet.getByLabel('Saved project').waitFor()
  await click(sheet,'Cancel')
  await click(list,'Insights')
  assert.deepEqual(await list.locator('.ag-insights dd').allTextContents(),['0','0','4','1'])
  for(const width of [320,390,620]){
    await phone.setViewportSize({width,height:780})
    assert.ok(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  assert.deepEqual(await (await phone.request.get(root+'/api/deliveries')).json(),original)
  await phone.setViewportSize({width:390,height:844})
  await click(list,'Agenda')
  await plannerFilters(phone)('Channel','')
  await list.getByLabel('Go to date').fill(date)
  await list.locator('.ag-pick').first().tap()
  const touchOpened=phone.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/projects/'+design.id)&&r.ok())
  await click(sheet,'Open project')
  await phone.locator('.pe-board').waitFor()
  await touchOpened
  await phone.close()
  // Rich local delivery evidence for Insights, isolated from the original
  // calendar/queue/mobile assertions above. Never call a provider, manufacture
  // a failed network attempt, or backdate historical publication records.
  const evidence=await session()
  await evidence.goto(root+'/#planner')
  assert.ok((await (await evidence.request.get(root+'/api/channels')).json()).every(c=>!c.connected))
  const image='data:image/jpeg;base64,'+(await readFile('../assets/builtin/images/studio/arch.jpg')).toString('base64')
  const saved=await (await evidence.request.get(root+'/api/projects/'+design.id)).json()
  const review={projectId:design.id,pageId:saved.pages[0].id,revision:saved.revision,audience:'limited'}
  const fixture='Local Insights review fixture'
  const create=async(id,project,channel,scheduledAt='',reviewSource)=>{
    const result=await evidence.request.post(root+'/api/deliveries',{data:{
      id,project,channel,scheduledAt,timeZone:'Africa/Lome',auto:false,alt:project,
      caption:fixture+' · '+project,image,...(reviewSource?{review:reviewSource}:{})
    }})
    assert.ok(result.ok(),await result.text())
    return result.json()
  }
  for(const [i,[name,channel]] of [
    ['Courtyard notes','linkedin'],['A considered space','linkedin'],['Field journal','linkedin'],
    ['Studio materials','facebook'],['The open workshop','facebook'],['Coastal textures','instagram']
  ].entries()){
    const id='insight-confirmed-'+i
    await create(id,name,channel)
    assert.ok((await evidence.request.post(root+'/api/deliveries/'+id+'/confirm',{data:{posted:true}})).ok())
  }
  await create('insight-ready','Summer lookbook','instagram')
  // The actual review contract binds the title as well as saved revision/page.
  // Both review records refer to this genuine Field Notes design; their
  // destinations distinguish them, not fictional source-project labels.
  const held=await create('insight-held',saved.name,'facebook','',review)
  const heldReview=(await (await evidence.request.get(root+'/api/deliveries')).json()).find(r=>r.id===held.id)
  assert.equal(heldReview.status,'awaiting')
  assert.ok(heldReview.approval.fingerprint)
  assert.ok((await evidence.request.post(root+'/api/deliveries/insight-held/approve',{data:{
    reviewed:true,approver:'Local fixture reviewer',fingerprint:heldReview.approval.fingerprint
  }})).ok())
  assert.ok((await evidence.request.post(root+'/api/deliveries/insight-held/withdraw',{data:{fingerprint:heldReview.approval.fingerprint}})).ok())
  await create('insight-review',saved.name,'linkedin','',review)
  for(const [i,name] of ['An evening at the studio','Meet the makers','Summer journal','Open workshop'].entries()){
    await create('insight-upcoming-'+i,name,['instagram','linkedin','facebook','linkedin'][i],new Date(Date.now()+(i+1)*3600000).toISOString())
  }
  const local=(await (await evidence.request.get(root+'/api/deliveries')).json()).filter(r=>r.id.startsWith('insight-'))
  assert.equal(local.length,13)
  assert.deepEqual(local.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}),{confirmed:6,manual:1,held:1,awaiting:1,queued:4})
  assert.ok(local.every(r=>!r.auto&&!r.receipt&&!r.verifiedAt))
  await evidence.reload()
  const insights=evidence.locator('.agenda')
  await click(insights,'Queue')
  await insights.getByLabel('Search releases').fill(fixture)
  await click(insights,'Insights')
  const summary=insights.locator('.ag-insights')
  await summary.getByText('Delivery overview').waitFor()
  assert.deepEqual(await summary.locator('dd').allTextContents(),['6','2','4','3'])
  await summary.getByText('0 verified receipts · 6 manual confirmations',{exact:true}).waitFor()
  await summary.getByText('0 failed · 1 on hold · 1 awaiting review',{exact:true}).waitFor()
  await summary.getByText('1 ready to post · 0 cancelled or replaced',{exact:true}).waitFor()
  assert.equal(await summary.locator('.ag-attention').count(),2)
  const sampleMonth=local.find(r=>r.status==='confirmed').scheduledAt.slice(0,7)
  await summary.getByLabel('Schedule month').selectOption(sampleMonth)
  const inMonth=local.filter(r=>r.scheduledAt.startsWith(sampleMonth))
  const posted=inMonth.filter(r=>r.status==='confirmed')
  assert.equal(await summary.locator('.ag-bars>div').count(),new Date(Number(sampleMonth.slice(0,4)),Number(sampleMonth.slice(5)),0).getDate())
  assert.equal(await summary.locator('.ag-bars>div').evaluateAll(nodes=>nodes.reduce((n,e)=>n+Number(e.dataset.count),0)),posted.length)
  assert.equal(await summary.locator('.ag-attention').count(),inMonth.filter(r=>r.status==='held'||r.status==='awaiting').length)
  const channelCounts=[...new Set(inMonth.map(r=>r.channel))].map(channel=>posted.filter(r=>r.channel===channel).length).sort((a,b)=>b-a).map(String)
  assert.deepEqual(await summary.locator('.ag-count b').allTextContents(),channelCounts)
  await capture(evidence,'pubInsights-local')
  await summary.getByLabel('Schedule month').selectOption('')
  await summary.locator('.ag-attention').filter({hasText:saved.name}).filter({hasText:'Facebook'}).click()
  const detail=evidence.getByRole('dialog')
  await detail.getByText(/On hold|Post on hold/).first().waitFor()
  assert.equal(await detail.getByRole('button',{name:'Download image',exact:true}).count(),0)
  await click(detail,'Close')
  for(const width of [320,390]){
    await evidence.setViewportSize({width,height:844})
    assert.ok(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  assert.deepEqual((await (await evidence.request.get(root+'/api/deliveries')).json()).filter(r=>r.id.startsWith('insight-')),local)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
