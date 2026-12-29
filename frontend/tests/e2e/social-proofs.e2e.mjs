// Generate local post proofs for visual comparison. Never load a receiving app.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createProject } from '../../src/features/projects/model.ts'
const origin = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/social-proofs'
await mkdir(out,{recursive:true})
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({viewport:{width:1540,height:1120},deviceScaleFactor:2,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/') ? r.continue() : r.abort())
  page.setDefaultTimeout(12000)
  const draft=createProject()
  draft.name='Coastal Forms'
  Object.assign(draft.pages[0].en,{title:draft.name,label:'RESORT 27',body:'From the terrace to the shore.'})
  assert.ok((await page.request.put(origin+'/api/projects/'+draft.id,{data:draft})).ok())
  await page.goto(origin+'/#projects')
  const deliveries=async()=>(await page.request.get(origin+'/api/deliveries')).json()
  assert.deepEqual(await deliveries(),[])
  await page.locator('.ws-project .ws-open').first().click()
  await page.locator('.pe-board canvas').first().waitFor()
  await page.locator('.sv-modes button[data-stage=publish]').click()
  await page.locator('.sv-inspector summary[aria-label="Caption"]').click()
  const select=page.getByLabel('Preview network',{exact:true})
  const caption=page.getByRole('textbox',{name:'Post caption',exact:true})
  const post=page.locator('.sv-publish .sv-social')
  const results=[]
  const versions={
    linkedin:'How do you capture a sea breeze in fabric? Our new collection pairs loose silhouettes with the colours of the coast. #CoastalForms',
    instagram:'Sea breeze, sunlit linen and a splash of coral. #CoastalForms',
    facebook:'Come see Coastal Forms at our open studio this Saturday. Which colour would you wear?',
    x:'Coastal Forms arrives on Saturday. See you by the water. #Resort27',
    threads:'Which colour brings the seaside to mind for you?',
    bluesky:'An afternoon by the sea inspired this season’s palette. #CoastalForms',
    mastodon:'Our coastal palette starts with a single thread of coral. #Design',
    pinterest:'Coral linen and relaxed summer silhouettes from the Resort 27 collection.',
    youtube:'Step behind the scenes of the Coastal Forms collection.',
    tiktok:'The colour of a summer afternoon. #CoastalForms',
    whatsapp:'Open studio · Saturday at 10',
    snapchat:'A little sunshine for your day.',
  }
  for (const [id,text] of Object.entries(versions)){
    await select.selectOption(id)
    await caption.fill(text)
    await caption.blur()
    assert.equal(await post.getAttribute('data-network'),id)
    await post.locator('canvas[data-painted=true]').waitFor()
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
    assert.ok((await post.locator('.sv-social-copy').textContent()).endsWith(text))
    const size = await post.evaluate(n=>{
      const c=n.querySelector('canvas')
      return {cssWidth:n.clientWidth,cssHeight:n.clientHeight,overflow:n.scrollWidth-n.clientWidth,
        bitmap:[c.width,c.height],alpha:c.getContext('2d').getImageData(48,48,1,1).data[3]}
    })
    assert.equal(size.alpha,255)
    assert.ok(size.overflow<=1)
    assert.deepEqual(size.bitmap,[768,960])
    const file=id+'.png'
    await post.screenshot({path:out+'/'+file,animations:'disabled'})
    results.push({id,file,...size})
  }
  assert.deepEqual(await deliveries(),[])
  assert.deepEqual(errors,[])
  await writeFile(out+'/checks.json',JSON.stringify(results,null,2))
  console.log(results.length,'offline still previews captured with independent captions. No delivery created.')
} finally {await browser.close()}
