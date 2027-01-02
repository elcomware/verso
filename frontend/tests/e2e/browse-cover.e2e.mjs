// Browse tiles are full-bleed visual excerpts. A full artwork view and the
// persisted project remain intact; the original aspect ratio is not changed.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {writingDraft} from '../../src/features/articles/writingStarters.ts'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 const seed=await browser.newPage()
 await seed.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
 await seed.goto(root+'/#create')
 await seed.getByRole('button',{name:'Official projects',exact:true}).click()
 await seed.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
 const [created]=await Promise.all([seed.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),seed.getByRole('button',{name:'Use starter',exact:true}).click()])
 assert.ok(created.ok());const {id}=await created.json()
 const poster=await(await seed.request.get(root+'/api/projects/'+id)).json()
 const book=writingDraft('book','UTC','en',1)
 assert.ok((await seed.request.put(root+'/api/articles/'+book.id,{data:book})).ok())
 await seed.close()
 for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
  page.setDefaultTimeout(10000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
  const shot=name=>page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
  const dimensions=async art=>await art.evaluate(el=>{
   const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect()
   return {fit:getComputedStyle(el).objectFit,position:getComputedStyle(el).objectPosition,width:el instanceof HTMLImageElement?el.naturalWidth:el.width,height:el instanceof HTMLImageElement?el.naturalHeight:el.height,frame:[r.width,r.height],parent:[el.parentElement.clientWidth,el.parentElement.clientHeight]}
  })
  const fill=async(art,label)=>{
   const d=await dimensions(art)
   assert.equal(d.fit,'cover',label+' uses undistorted full-bleed browse thumbnails')
   assert.ok(Math.abs(d.frame[0]-d.parent[0])<=1&&Math.abs(d.frame[1]-d.parent[1])<=1,JSON.stringify(d))
   return d
  }
  await page.goto(root+'/#home')
  const home=page.locator('.home-record .home-tile[data-kind=poster] .recent-cover img[data-rendered]')
  await home.waitFor()
  const d=await fill(home,'Home')
  assert.ok(d.height>d.width&&d.width>=500,'Higher-resolution actual portrait source, not stretched artwork')
  assert.ok(parseFloat(d.position.split(' ')[1])>70,'Dominant title is the focus of the portrait thumbnail')
  await shot('home-cards')
  await click('Options for '+poster.name)
  await click('View only',page.locator('.recent-actions'))
  const proof=page.getByRole('dialog',{name:'View-only project'})
  const art=proof.locator('.ro-paper canvas[data-rendered]');await art.waitFor()
  const full=await dimensions(art)
  assert.equal(full.fit,'contain','Full artwork view retains every authored edge')
  assert.ok(Math.abs(full.width/full.height-1080/1350)<.005)
  await click('Keep viewing',proof)
  await shot('full-artwork')
  await proof.getByTitle('Close',{exact:true}).click()
  await page.goto(root+'/#projects')
  const gallery=page.locator('.ws-project')
  await fill(gallery.locator('.ws-thumbnail canvas[data-rendered]').first(),'My projects')
  const realBook=gallery.locator('[data-kind=book] .ws-thumbnail img[data-rendered]')
  await realBook.waitFor()
  await fill(realBook,'Book cover')
  await shot('project-cards')
  await page.setViewportSize({width:390,height:844})
  await fill(gallery.locator('.ws-thumbnail canvas[data-rendered]').first(),'Phone project cards')
  assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await shot('project-cards-phone')
  assert.deepEqual(await(await page.request.get(root+'/api/projects/'+id)).json(),poster,'Browse crop never mutates original project')
  await page.close();assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
