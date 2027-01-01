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
  await capture(page,'pubCalendar')
  const card=board.locator('.ag-card').first()
  const target=date.slice(0,-2)+'17'
  await card.dragTo(board.locator('.ag-cell[data-date="'+target+'"]'))
  assert.equal(await modal.locator('input[type=datetime-local]').inputValue(),target+'T10:30')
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
  const phone=await session(true)
  const list=phone.locator('.agenda')
  await phone.goto(root+'/#home')
  await phone.locator('.ws-dock').getByRole('button',{name:/planner/i}).tap()
  await list.getByLabel('Go to date').fill(date)
  await list.locator('.ag-job .ag-thumb img').nth(3).waitFor()
  await capture(phone,'planner-mobile')
  await list.locator('.ag-pick').first().tap()
  const sheet=phone.getByRole('dialog')
  await sheet.locator('.ag-post img').waitFor()
  await capture(phone,'post-mobile')
  await click(sheet,'Manage post')
  await click(sheet,'Close')
  await plannerFilters(phone)('Channel','instagram')
  await list.getByLabel('Go to date').fill(date)
  assert.equal(await list.locator('.ag-job').count(),2)
  await click(list,'Calendar')
  assert.equal(await list.locator('.ag-day').count(),42)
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
  assert.deepEqual(errors,[])
}finally{await browser.close()}
