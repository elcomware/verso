// EW-041. Revisit one local project. No forced GC, reload or browser restart.
import assert from 'node:assert/strict'
import { measure, rss, url, waitFrames, write } from '../helpers/bench-profile.mjs'
import { saveLocal } from '../helpers/save-local.mjs'
import { seedDesign } from '../helpers/bundled-design.mjs'
import { setTimeout as delay } from 'node:timers/promises'
await measure(async(page,browser)=>{
  const samples=[]
  const button=(name,root=page)=>root.getByRole('button',{name,exact:true}).first()
  const home=page.locator('.sh-home')
  const board=page.locator('.pe-board canvas[width="1080"]').first()
  const ids=async()=>(await(await page.request.get(url+'/api/projects')).json()).map(o=>o.id)
  const measureAt=async(label)=>{
    await waitFrames(page)
    const values={label,...await rss(browser),canvases:await page.locator('canvas').count()}
    samples.push(values)
    console.log(values.label,values.browserMB,values.canvases)
  }
  const departing = async locator => {
    const canvases = await locator.evaluateAll(nodes => {
      window.departing = nodes
      return nodes.length
    })
    assert.ok(canvases > 0)
  }
  const released = async () => {
    const freed = await page.evaluate(() => {
      const result = window.departing.every(c => !c.isConnected && c.width === 0)
      delete window.departing
      return result
    })
    assert.ok(freed, 'unmounted canvases should release their bitmaps')
  }
  await seedDesign(page,url,'coast')
  await page.goto(url+'/#home')
  await button('My projects').click()
  await page.locator('.ws-open').first().click()
  await board.waitFor()
  await saveLocal(page,false)
  const initial=await ids()
  assert.equal(initial.length,1)
  await page.evaluate(()=>document.fonts.ready)
  for(let i=1;i<=10;i++){
    await measureAt('canvas-'+i)
    await departing(board)
    await button('My projects', page.locator('.pe-head')).click()
    if(!await home.isVisible())await button('Home').click()
    await home.locator('.agenda').waitFor()
    assert.equal(await home.locator('canvas').count(),0)
    await page.locator('.pe-board').waitFor({state:'detached'})
    await delay(850)
    await released()
    await measureAt('home-'+i)
    assert.deepEqual(await ids(),initial)
    if(i<10){
      await button('My projects').click()
      await page.locator('.ws-thumbnail canvas[data-rendered]').first().waitFor()
      await departing(page.locator('.ws-thumbnail canvas'))
      await page.locator('.ws-open').first().click()
      await board.waitFor()
      await delay(300)
      await released()
    }
  }
  await delay(10000)
  await measureAt('settled')
  const counts=samples.filter(s=>s.label.startsWith('home')).map(s=>s.canvases)
  assert.equal(new Set(counts).size,1,'Home must not accumulate visible or hidden project canvases')
  await write('reopen',{browser:browser.version(),samples})
})
