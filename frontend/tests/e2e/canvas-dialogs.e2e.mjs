import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      hasTouch:true,colorScheme:theme,locale:'en-GB',serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    const title=name=>page.getByTitle(name,{exact:true}).first()
    const board=page.locator('.pe-board')
    const shot=async name=>{
      await page.mouse.move(1,1)
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,name)
    }
    await page.goto(root+'/#create')
    await button('Official projects').click()
    await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),
      button('Use starter').click()
    ])
    assert.ok(response.ok(),await response.text())
    const {id}=await response.json()
    const api=root+'/api/projects/'+id
const read=async()=> (await page.request.get(api)).json()
    const source=await read()
    await board.locator('canvas').first().waitFor()
    try{
      const text=source.pages[0].layers.find(l=>l.en==='Coastal')
      await page.locator('[data-layer="'+text.id+'"]').first().click({force:true})
      const selection=board.locator('.picked').first()
      await selection.waitFor()
      const bounds=await selection.boundingBox()
      const trigger=title('Preview')
      await trigger.click()
      const preview=page.getByRole('dialog',{name:'Preview'})
      const canvas=preview.locator('canvas[data-rendered]')
      await canvas.waitFor()
      await shot('preview')
      const box=await canvas.boundingBox()
      assert.ok(box.height>650&&box.height<960)
      await page.keyboard.press('Escape')
      await preview.waitFor({state:'hidden'})
      assert.deepEqual(await selection.boundingBox(),bounds)
      await title('Help & shortcuts').click()
      const keys=page.getByRole('dialog',{name:'Help & shortcuts'})
      await keys.getByText('Duplicate selection').waitFor()
      await shot('shortcuts')
      await keys.getByRole('searchbox').fill('Paste')
      assert.equal(await keys.locator('dt').count(),1)
      await keys.getByText('Paste layers').waitFor()
      await page.keyboard.press('Escape')
      if(await keys.isVisible())await page.keyboard.press('Escape')
      await keys.waitFor({state:'hidden'})
      await page.locator('.platform-trigger').click()
      await page.locator('.platform-settings [data-size=square]').click()
      const start=button('Resize a copy',page.locator('.platform-settings'))
      await start.click()
      const copy=page.getByRole('dialog',{name:'Resize a copy'})
      await copy.locator('canvas[data-rendered]').waitFor()
      await shot('resize')
      await button('Cancel',copy).click()
      assert.deepEqual((await read()).pages,source.pages)
      await start.click()
const [saved]=await Promise.all([
        page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')&&r.url()!==api),
        button('Resize a copy',copy).click()
      ])
      assert.ok(saved.ok(),await saved.text())
      const next=await saved.json()
      const result=await (await page.request.get(root+'/api/projects/'+next.id)).json()
      assert.notEqual(result.id,id)
      assert.notEqual(result.pages[0].id,source.pages[0].id)
      assert.equal(result.format,'square')
      assert.equal(result.pages.length,source.pages.length)
      await board.locator('canvas[width="1080"][height="1080"]').first().waitFor()
      assert.equal((await read()).format,'portrait')
      assert.deepEqual((await read()).pages,source.pages)
      assert.deepEqual(errors,[])
    }catch(e){await shot('failure');throw e}
    finally{await page.close()}
  }
}finally{await browser.close()}
