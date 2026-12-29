// Use real gallery copies. A preview must never create a project or bring in a voice.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
import { profileKeys } from '../../src/adapters/profileKeys.ts'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
const errors=[]
const titles={characters:['Character Studio','Studio de personnages'],wheel:['One Wheel, Six Questions','Une roue, six questions']}
async function gallery(locale,width,tier){
  const page=await browser.newPage({viewport:{width,height:880},hasTouch:width===390,serviceWorkers:'block'})
  page.setDefaultTimeout(35000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
  await page.addInitScript(([lang,key,plan])=>{
    localStorage.setItem('social-studio.account-language',lang)
    sessionStorage.setItem(key,plan)
  },[locale,profileKeys.previewPlan,tier])
  await page.goto(url+'/#videos')
  return page
}
const button=(root,name)=>root.getByRole('button',{name,exact:true}).first()
async function selectFilm(page,key,fr){
  await page.locator('.cg-library input[type=search]').fill(titles[key][Number(fr)])
  const card=page.locator('.cg-card[data-template="'+key+'"]')
  await card.click()
  assert.equal(await page.locator('.cg-selected h3').innerText(),titles[key][Number(fr)])
  const focus=page.locator('.cg-selected')
  const list=focus.locator('.cg-shot select')
  assert.equal(await list.locator('option').count(),key==='wheel'?27:9)
  await list.selectOption(key==='wheel'?'2':'8')
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('.cg-selected canvas')
    return canvas?.width>400&&canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data.some(n=>n>50)
  })
  const preview=focus.locator('.cg-film')
  await preview.click()
  await preview.filter({hasText:fr?'Arrêter':'Stop'}).waitFor()
  await preview.click()
  assert.ok(await focus.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  return button(focus,fr?'Ouvrir une copie':'Open a copy')
}
try{
  const phone=await gallery('fr',390,'free')
  for(const key of ['characters','wheel']){
    await selectFilm(phone,key,true)
    assert.equal(await phone.locator('.cg-selected .sv-preview-plan[data-locked=true]').count(),1)
  }
  await phone.close()
  const page=await gallery('en',1440,'ultimate')
  const projects=async (suffix='')=>(await page.request.get(url+'/api/projects'+suffix)).json()
  let wheel
  for(const key of ['wheel','characters']){
    const before=await projects()
    const open=await selectFilm(page,key,false)
    assert.equal((await projects()).length,before.length)
    const [save]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().startsWith(url+'/api/projects/')),
      open.click(),
    ])
    assert.ok(save.ok(),await save.text())
    await page.locator('.pm-root').waitFor()
    const entry=await save.json()
    assert.ok(entry.id&&!before.some(b=>b.id===entry.id))
    const read=async()=>projects('/'+entry.id)
    const doc=await read()
    assert.equal(doc.pages.length,key==='wheel'?27:9)
    assert.equal(await page.locator('.pm-sound').count(),0)
    if(key==='wheel'){
      wheel=doc.pages.findIndex(p=>p.timing.wheel)
      assert.ok(wheel>=0)
      await page.goto(url+'/#videos')
      continue
    }
    assert.equal(doc.characters[0].look.name,'Tari')
    assert.equal(doc.pages[8].timing.stage.pip,'roundTrip')
    assert.ok(doc.pages.every(p=>p.timing.stage.speaker==='none'&&!p.timing.stage.speechCurve))
    for(const [name,index] of [['wheel',wheel],['characters',8]]){
      await button(page,'Templates').click()
      const sheet=page.locator('dialog.tool-sheet')
      await sheet.getByLabel('Find a page template').fill(titles[name][0])
      await sheet.locator('.tile').nth(index).click()
      await sheet.waitFor({state:'hidden'})
      await saveLocal(page,false)
      const updated=await read()
      const first=updated.pages[0]
      if(name==='wheel')assert.ok(first.timing.wheel&&!first.timing.stage)
      else assert.equal(first.timing.stage.pip,'roundTrip')
      assert.equal(first.id,doc.pages[0].id)
      assert.equal(first.duration,doc.pages[0].duration)
      assert.deepEqual(updated.pages.slice(1),doc.pages.slice(1))
      await button(page,'Undo').click()
      await saveLocal(page,false)
      assert.deepEqual((await read()).pages,doc.pages)
    }
  }
  assert.deepEqual(errors,[])
  console.log('Teaching templates passed preview, phone, locks, copy, reuse and undo')
}finally{await browser.close()}
