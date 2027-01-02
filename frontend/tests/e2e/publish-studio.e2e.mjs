import {thinGrip} from '../helpers/resize-grips.mjs'
// Disposable loopback workspace. No external requests or connected publishing.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { seedDesign } from '../helpers/bundled-design.mjs'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
    timezoneId:'Africa/Lome',serviceWorkers:'block',acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.route('**/*',route=>{
    const request=route.request()
    const u=new URL(request.url())
    if(u.origin!==root)return route.abort()
    if(request.method()!=='GET'&&(u.pathname.startsWith('/api/channels')||
      u.pathname.startsWith('/api/deliveries')&&request.postDataJSON()?.auto!==false)){
      errors.push('Unexpected social write')
      return route.abort()
    }
    return route.continue()
  })
  const get=async path=>(await page.request.get(root+'/api/'+path)).json()
  const channels=await get('channels')
  assert.ok(channels.every(c=>!c.connected))
  const design=await seedDesign(page,root,'field')
  const original=await get('projects/'+design.id)
  const composer=page.locator('dialog.ep-studio')
  const button=(name,where=composer)=>where.getByRole('button',{name,exact:true})
  const tap=(name,where)=>button(name,where).click()
  const setup=page.locator('.ag-setup')
  const open=async()=>{
    await tap('Schedule post',page.locator('.agenda .ag-head'))
    await setup.getByLabel('Saved project').selectOption(design.id)
    await setup.locator('img[data-rendered]').waitFor()
    await setup.getByLabel('Publish to').selectOption('linkedin')
    await setup.getByLabel('Date',{exact:true}).fill('2040-04-26')
    await setup.getByLabel('Time',{exact:true}).fill('10:30')
    await tap('Review post',setup)
    await composer.locator('.ep-poster img').waitFor()
  }
  await page.goto(root+'/#planner')
  await open()
  await tap('Close planner')
  assert.deepEqual(await get('deliveries'),[])
  await open()
  const caption='What makes a space feel right for learning? Start with light, shade and room to move.'
  await composer.locator('.ep-options > .ep-label textarea').fill(caption)
  await composer.locator('.sv-social-copy').getByText(caption).waitFor()
  const poster=composer.locator('.ep-poster img')
  const image=await poster.getAttribute('src')
  const width=async selector=>composer.locator(selector).evaluate(el=>el.clientWidth)
  const desktop=await width('.sv-social')
  const previews=composer.getByRole('group',{name:'Preview device'})
  assert.equal(await previews.getByRole('button').count(),4)
  const widths=[]
  for(const name of ['Desktop','Laptop','Tablet','Mobile']){
    await previews.getByRole('button',{name:name+' preview',exact:true}).click()
    assert.equal(await composer.locator('.sv-social').getAttribute('data-preview-device'),name.toLowerCase())
    assert.equal(await previews.locator('button[aria-pressed=true]').count(),1)
    widths.push(await width('.sv-social'))
  }
  assert.ok(widths[0]>=widths[1]&&widths[1]>=widths[2]&&widths[2]>widths[3],JSON.stringify(widths))
  await previews.getByRole('button',{name:'Desktop preview',exact:true}).click()
  assert.equal(await width('.sv-social'),desktop)
  assert.equal(await composer.locator('.ep-channels button[data-channel-priority]').first().getAttribute('aria-pressed'),'true','Selected destination remains first')
  const networks=()=>composer.locator('.ep-channels button[data-channel-priority]')
  const collapsed=await networks().count()
  const more=composer.getByRole('button',{name:/^More networks/})
  assert.ok(await more.isVisible(),'Other services are accessible without a crowded default list')
  assert.equal(await more.getAttribute('aria-expanded'),'false')
  await more.click()
  const expanded=await networks().count()
  assert.ok(expanded>collapsed,'Every other destination is visible on demand')
  await composer.getByRole('button',{name:'Fewer networks',exact:true}).click()
  assert.equal(await networks().count(),collapsed)
  assert.equal(await composer.locator('.ep-channels button[aria-pressed=true]').count(),1)
  const left=await width('.ep-sources'),right=await width('.ep-options')
  const grip=side=>composer.getByRole('separator',{name:side})
  await thinGrip(grip('Channels width'))
  await thinGrip(grip('Post details width'))
  await grip('Channels width').press('ArrowRight')
  assert.equal(await width('.ep-sources'),left+12)
  await grip('Channels width').press('Enter')
  assert.equal(await width('.ep-sources'),left)
  const separator=grip('Post details width')
  const box=await separator.boundingBox()
  const y=box.y+box.height/2
  await page.mouse.move(box.x+7,y)
  await page.mouse.down()
  await page.mouse.move(box.x-22,y,{steps:5})
  await page.mouse.up()
  assert.equal(await width('.ep-options'),right+29)
  await separator.dblclick()
  assert.equal(await width('.ep-options'),right)
  await button('Desktop preview').focus()
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('dialog img')].map(i=>i.decode()))
      await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
    })
    for(const selector of ['.ep-head','.ep-sources','.ep-preview','.ep-options','.ep-footer']){
      assert.ok(await composer.locator(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),selector)
    }
    // The detached publishing editor must use the same neutral chrome as
    // the visual editors, not the older blue root theme. Its social network
    // preview deliberately keeps its own independent palette.
    const palette=await composer.evaluate(el=>{
      const ctx=document.createElement('canvas').getContext('2d')
      const rgb=node=>{
        ctx.fillStyle=getComputedStyle(node).backgroundColor
        ctx.fillRect(0,0,1,1)
        return [...ctx.getImageData(0,0,1,1).data].slice(0,3)
      }
      return {panel:rgb(el),board:rgb(el.querySelector('.ep-preview')),social:getComputedStyle(el.querySelector('.svp-post')).backgroundColor}
    })
    assert.deepEqual(palette.panel,colorScheme==='dark'?[35,39,39]:[255,255,255])
    assert.ok(Math.max(...palette.board)-Math.min(...palette.board)<=10,'Neutral studio board: '+JSON.stringify(palette.board))
    assert.equal(palette.social,colorScheme==='dark'?'rgb(32, 43, 51)':'rgb(255, 255, 255)','Preserve social platform preview surface')
    await page.screenshot({path:out+'/pubStudio-'+colorScheme+'.png',animations:'disabled'})
    console.log(colorScheme,'pubStudio')
  }
  const [download]=await Promise.all([page.waitForEvent('download'),tap('Export preview image')])
  assert.ok(download.suggestedFilename().endsWith('.jpg'))
  assert.deepEqual(await readFile(await download.path()),Buffer.from(image.split(',')[1],'base64'))
  assert.deepEqual(await get('deliveries'),[])
  await tap('Schedule post')
  const queue=page.locator('dialog.ew-planner')
  await queue.getByText(/Added to the queue/).waitFor()
  await tap('Close planner',queue)
  const jobs=await get('deliveries')
  assert.equal(jobs.length,1)
  const [job]=jobs
  assert.equal(job.status,'queued')
  assert.equal(job.auto,false)
  assert.equal(job.channel,'linkedin')
  assert.equal(job.caption,caption)
  assert.equal(job.scheduledAt,'2040-04-26T10:30:00Z')
  assert.ok((await get('deliveries/'+job.id+'/media')).image===image)
  assert.deepEqual(await get('channels'),channels)
  assert.deepEqual(await get('projects/'+design.id),original)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
