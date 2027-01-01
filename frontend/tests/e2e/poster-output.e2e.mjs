import { reviewPhone, reviewShot } from '../helpers/review-shot.mjs'
import {readFile} from "node:fs/promises"
import {unzipSync} from "fflate"
import {PDFDocument} from "pdf-lib"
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
    const shot=async name=>{
      await page.mouse.move(1,1)
      await page.evaluate(()=>document.fonts.ready)
      await reviewShot(page, {path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})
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
    const original=await read()
    await page.locator('.pe-board canvas').first().waitFor()
    const d=page.locator('dialog.poster-output')
    const open=async()=>{
      await title('Export').click()
      await d.locator('.po-proof img').waitFor()
      await d.getByText('Your browser will download the file.').waitFor()
      assert.ok(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert.equal(await d.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(3px)','Poster export uses the same neutral scrim as video')
      if(theme==='dark'){
        const bg=await d.evaluate(el=>getComputedStyle(el).backgroundColor)
        const rgb=bg.match(/\d+/g).slice(0,3).map(Number)
        assert.ok(Math.max(...rgb)-Math.min(...rgb)<=8,'Dark export panel uses neutral graphite, not the old blue theme: '+bg)
      }
    }
    const download=async(name,ext)=>{
      const [dl]=await Promise.all([page.waitForEvent('download'),button(name,d).click()])
      assert.ok(dl.suggestedFilename().endsWith('.'+ext))
      const data=await readFile(await dl.path())
      await d.waitFor({state:'hidden'})
      return data
    }
    const box=name=>d.getByRole('combobox',{name})
    try{
      console.log(theme,original.contentType,original.format)
      await open()
      await shot('export')
      await button('Save .verso copy',d).click()
      const confirm=d.getByRole('checkbox',{name:/permission/})
      await d.locator('output').filter({hasText:'KiB'}).waitFor()
      assert.ok(await button('Save .verso copy',d).isDisabled())
      await shot('share')
      await button('Cancel',d).click()
      assert.deepEqual((await read()).pages,original.pages)
      await open()
      await button('Save .verso copy',d).click()
      await confirm.check()
      const files=unzipSync(await download('Save .verso copy','verso'))
      const project=JSON.parse(new TextDecoder().decode(files['project.json']))
      assert.equal(project.id,id)
      assert.deepEqual(project.pages[0].layers,original.pages[0].layers)
      await open()
      await box('File format').selectOption('pdf')
      const pdf=await PDFDocument.load(await download('Export PDF','pdf'))
      assert.equal(pdf.getPageCount(),1)
      await reviewPhone(page)
      await open()
      await shot('output-mobile')
      await box('Resolution').selectOption('0.5')
      await d.getByLabel('Transparent background').check()
      const png=await download('Export PNG','png')
      assert.equal(png.subarray(1,4).toString(),'PNG')
      assert.equal(png.readUInt32BE(16),540)
      assert.equal(png.readUInt32BE(20),675)
      await open()
      await page.keyboard.press('Escape')
      await d.waitFor({state:'hidden'})
      assert.deepEqual((await read()).pages,original.pages)
      assert.deepEqual(errors,[])
    }catch(e){await shot('failure');throw e}
    await page.close()
  }
}finally{await browser.close()}
