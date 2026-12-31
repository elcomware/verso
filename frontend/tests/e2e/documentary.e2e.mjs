import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {saveLocal} from '../helpers/save-local.mjs'
const out=process.env.STUDIO_RESULTS||'test-results/documentary'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1560,height:980},colorScheme:'dark'})
const el=s=>page.locator(s)
const button=name=>page.getByRole('button',{name,exact:true}).first()
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
page.setDefaultTimeout(100000)
const shot=async key=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(1600)
  await page.screenshot({path:out+'/'+key+'.png',animations:'disabled'})
}
const clips=el('.pm-clip')
const tracks=el('.pm-sound')
try{
  await page.goto('http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)+'/#videos')
  await el('[data-template=firstline]').click()
  await el('.cg-shot select').selectOption('5')
  const preview=el('.cg-focus video')
  await preview.evaluate(async v=>{v.currentTime=21;await v.play();v.pause()})
  await shot('gallery')
  await button('Open a copy').click()
  const report=el('.cg-selected [role=alert]')
  await tracks.nth(3).or(report).first().waitFor()
  if(await report.count())throw Error(await report.innerText())
  assert.equal(await clips.count(),78)
  assert.equal(await el('.pm-ruler').getAttribute('aria-valuemax'),'21600')
  await shot('opening')
  await clips.nth(24).click()
  await shot('headline')
  await saveLocal(page,false)
  await page.reload()
  await tracks.nth(3).waitFor()
  assert.equal(await clips.count(),78)
  await clips.nth(63).click()
  await shot('music')
  await clips.last().click()
  await shot('credits')
  await button('Export').click()
  await el('.video-check strong').waitFor()
  await shot('export')
  assert.ok(await button('Save MP4').isEnabled())
  if(process.env.SS8_LONG_EXPORT==='1'){
    const download=page.waitForEvent('download',{timeout:3600000})
    await button('Save MP4').click()
    await (await download).saveAs(out+'/documentary.mp4')
  }
  assert.deepEqual(errors,[])
  console.log('Documentary, 78 scenes, 4 audio tracks, reload and 21600 frame export preflight verified.')
}catch(e){
  await shot('failure')
  console.log((await el('body').innerText()).slice(-420))
  throw e
}finally{await browser.close()}
