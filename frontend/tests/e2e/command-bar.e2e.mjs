import {designFolds} from '../helpers/design-folds.mjs'
// Exercise the real editing surface and hit targets, with a disposable guest profile.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/command-bar'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width:1440, height:900 }, hasTouch:true })
page.setDefaultTimeout(7000)
const errors = []
page.on('console',msg=>{if(msg.text().startsWith('{\"bounds\"'))console.log(msg.text())})
page.on('pageerror', e => errors.push(e.message))
const loc = selector => page.locator(selector)
const button = (name, root=page) => root.getByRole('button', { name, exact:true })
const rail = loc('.pe-rail')
const press = key => page.keyboard.press(key)
const shot = name => page.screenshot({ path:out+'/'+name+'.png', animations:'disabled' })
const size = async (width, height) => {
  await page.setViewportSize({width,height})
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
const hit = async (targets) => {
  const blocked = await targets.evaluateAll(els => els.filter(b => {
    const box = b.getBoundingClientRect()
    return box.width && box.height && !b.contains(document.elementFromPoint(box.x + box.width / 2,box.y + box.height / 2))
  }).map(b=>b.title || b.textContent))
  assert.deepEqual(blocked, [])
}
// Ribbon actions sit in a deliberately scrollable band. An off-screen DOM
// button can retain a nonzero bounding box outside the painted clipping area;
// prove every action becomes genuinely hit-testable using the user's scroll
// controls rather than treating deliberately clipped children as overlap.
async function hitRibbon() {
  const band=rail.locator('.sv-band')
  const next=rail.getByRole('button',{name:'Next tools',exact:true})
  const previous=rail.getByRole('button',{name:'Previous tools',exact:true})
  const inspect=()=>band.evaluate(el=>{
    const viewport=el.getBoundingClientRect()
    const actions=[...el.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width&&b.getBoundingClientRect().height)
    const visible=actions.flatMap((b,index)=>{
      const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
      if(x<viewport.left||x>=viewport.right||y<viewport.top||y>=viewport.bottom)return []
      return [{index,name:b.title||b.textContent,hit:b.contains(document.elementFromPoint(x,y))}]
    })
    return {total:actions.length,visible,left:el.scrollLeft,right:el.scrollWidth-el.clientWidth-el.scrollLeft}
  })
  await band.evaluate(el=>{el.scrollLeft=0})
  const seen=new Set()
  let state=await inspect()
  const total=state.total
  for(let step=0;step<=total+2;step++){
    assert.equal(state.total,total,'Ribbon action inventory must remain stable while scrolling')
    assert.deepEqual(state.visible.filter(action=>!action.hit).map(action=>action.name),[],'Visible ribbon action is overlapped')
    state.visible.forEach(action=>seen.add(action.index))
    if(state.right<=1)break
    await next.waitFor()
    await page.waitForFunction(()=>!document.querySelector('.pe-rail [aria-label="Next tools"]')?.disabled)
    assert.ok(await next.isEnabled(),'Clipped actions require an enabled Next tools control')
    const old=state.left
    await next.click()
    await page.waitForFunction(old=>document.querySelector('.sv-band').scrollLeft>old,old)
    state=await inspect()
  }
  assert.equal(seen.size,total,'Every ribbon action must be reachable through its actual scroll controls')
  for(let step=0;state.left>1&&step<=total+2;step++){
    await previous.waitFor()
    await page.waitForFunction(()=>!document.querySelector('.pe-rail [aria-label="Previous tools"]')?.disabled)
    assert.ok(await previous.isEnabled(),'Previous tools must return to the start')
    const old=state.left
    await previous.click()
    await page.waitForFunction(old=>document.querySelector('.sv-band').scrollLeft<old,old)
    state=await inspect()
  }
  assert.ok(state.left<=1,'Ribbon must scroll back to its initial position')
  await hit(rail.locator('.sv-ribbon > button,.sv-end button'))
}
// Check the whole clickable area, including the transparent alignment and
// colour inputs. A clipped row can still pass a centre-point hit test.
async function canvasRow() {
  const tools=loc('.pe-centre .pe-tools')
  await tools.locator('.ss-context').waitFor()
  const issues=await tools.evaluate(el=>{
    const bounds=el.getBoundingClientRect()
    const bad=[]
    const stage=el.closest('.pe-centre').querySelector('.pe-stage').getBoundingClientRect()
    if(stage.top<bounds.bottom-1 || stage.top-bounds.top>52)bad.push('stage gap')
    let end=bounds.left
    // The two independently hit-testable steppers form one horizontal
    // command column. Check both vertical halves and then the whole column
    // against its neighbours; do not discard overflowing/clipped actions.
    for(const stack of el.querySelectorAll('.numeric-step-stack')){
      const r=stack.getBoundingClientRect()
      if(!r.width||!r.height)continue
      const up=stack.querySelector('.num-increase').getBoundingClientRect()
      const down=stack.querySelector('.num-decrease').getBoundingClientRect()
      const compact=stack.closest('.pe-step-compact'),minimum=compact&&innerWidth>=1101&&innerWidth<1250?21.5:27.5
      if(Math.abs(up.x+up.width/2-down.x-down.width/2)>.5||
        up.bottom>down.top+.5||up.top<r.top-.5||down.bottom>r.bottom+.5||
        up.width<minimum||down.width<minimum||up.height<16||down.height<16)
        bad.push('numeric step geometry')
      if(compact){
        const input=compact.querySelector('input[type=number]'),style=getComputedStyle(input)
        const ctx=document.createElement('canvas').getContext('2d');ctx.font=style.font
        const available=input.clientWidth-parseFloat(style.paddingLeft||'0')-parseFloat(style.paddingRight||'0')
        if(ctx.measureText('400').width>available+.5)bad.push('three-digit font size clipped')
      }
    }
    const controls=[...el.querySelectorAll('button, select, input, .numeric-step-stack')]
      .filter(node=>!node.matches('button.numeric-step-button'))
      .map(node=>({name:node.getAttribute('aria-label')||node.title||'Numeric adjustments',rect:node.getBoundingClientRect()}))
      .filter(({rect})=>rect.width && rect.height)
      .sort((a,b)=>a.rect.left-b.rect.left)
    for (const {name,rect} of controls) {
      if(rect.left<end-1||rect.right>bounds.right+1||rect.top<bounds.top-1||rect.bottom>bounds.bottom+1||
         Math.abs(rect.y+rect.height/2-(bounds.y+bounds.height/2))>3)bad.push(name)
      end=rect.right
    }
    if(bad.length)console.log(JSON.stringify({bounds:bounds.toJSON(),context:el.querySelector('.ss-context')?.getBoundingClientRect().toJSON(),controls:controls.map(c=>({name:c.name,rect:c.rect.toJSON()}))}))
    return bad
  })
  assert.deepEqual(issues,[],'Canvas controls must fit on one row at '+page.viewportSize().width+'px')
  await hit(tools.locator('button, select, input'))
}
async function layout(video=false) {
  const entry = video ? ['.pm-bin','.pm-monitor','.pm-options'] : ['.pe-layers','.pe-centre','.pe-inspect']
  const [left,centre,right] = await Promise.all(entry.map(e => loc('.pe-work > '+e).boundingBox()))
  assert.ok(left.x+left.width <= centre.x+1 && centre.x+centre.width <= right.x+1)
  assert.ok(centre.width >= 420 && centre.height >= 235)
  const bar = await rail.boundingBox()
  assert.ok(bar.width > centre.width && bar.y+bar.height <= centre.y+1)
  if (!video) await canvasRow()
  await hitRibbon()
  await hit(loc('.pe-tools button, .pe-tools select'))
  for (const selector of ['.pe-rail','.pe-tools',entry[0],entry[2]]) {
    const overflow = await loc(selector==='.pe-rail'?selector:'.pe-work '+selector).first().evaluate(el=>el.scrollWidth-el.clientWidth)
    assert.ok(overflow<=1, selector+' overflows by '+overflow)
  }
}
try {
  await page.goto(base+'/#create')
  const tabs = loc('.new-modes button')
  await tabs.first().waitFor()
  const names=['Templates','Posters','Carousel','Infographic','Diagrams','Video','Articles','Books','Mockups']
  assert.deepEqual(await tabs.allInnerTexts(),names)
  for(const width of [320,360,768,1024,1366,1440]) {
    await size(width,900)
    await hit(tabs)
    assert.ok(await loc('.new-modes').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  }
  await button('Mockups',loc('.new-modes')).tap()
  await page.waitForURL('**/#mockup')
  await loc('.mockup-presets').waitFor()
  assert.equal(await loc('.mockup-presets [data-mockup-preset]').count(),4)
  await shot('mockups')
  await button('Articles',loc('.new-modes')).tap()
  await loc('.ss-writing').waitFor()
  await shot('articles')
  await button('Books',loc('.new-modes')).tap()
  await button('New book').waitFor()
  await shot('books')
  await page.goto(base+'/#posters')
  await button('Blank poster',loc('.new-title')).click()
  await loc('.pe-board canvas[width="1080"]').waitFor()
  for (const w of [1101,1180,1280,1366,1920,1440]) { await size(w,820); await layout() }
  const view=button('Canvas view',loc('.pe-centre'))
  const menu=loc('.ss-view-menu')
  assert.equal(await loc('.sv-stage [title="Rulers"], .sv-stage [title="Grid"]').count(),0)
  await view.press('Enter')
  await menu.waitFor()
  assert.equal(await view.getAttribute('aria-expanded'),'true')
  for (const name of ['Rulers','Grid','Safe area','Fit canvas','Focus canvas']) {
    await menu.getByTitle(name,{exact:true}).waitFor()
  }
  await hit(menu.locator('button, select, input'))
  await press('Escape')
  await menu.waitFor({state:'hidden'})
  assert.equal(await view.getAttribute('aria-expanded'),'false')
  assert.ok(await view.evaluate(b=>b===document.activeElement))
  const preset = loc('.pe-tools select[aria-label="Canvas zoom"]:visible')
  await preset.selectOption('75')
  assert.equal(await loc('.ss-zoom:visible span').innerText(),'75%')
  await preset.selectOption('fit')
  await shot('canvas')
  await size(1101,768)
  for (const grip of ['inspector','outline']) await loc('.ss-grip-'+grip).press('End')
  await layout()
  await button('Edit on canvas').click()
  await canvasRow()
  await button('Cancel edits').click()
  await shot('narrow')
  for (const grip of ['inspector','outline']) await loc('.ss-grip-'+grip).press('Enter')
  await size(1440,820)
  const first=button('Text',rail)
  await first.focus()
  await press('ArrowRight')
  assert.ok(await button('Text styles',rail).evaluate(el=>el===document.activeElement))
  await press('End')
  const last=rail.locator('.sv-group button:enabled:visible').last()
  assert.ok(await last.evaluate(el=>el===document.activeElement))
  await press('Home')
  assert.ok(await first.evaluate(el=>el===document.activeElement))
  await press('Control+/')
  const find = page.getByRole('dialog',{name:'Find a tool'})
  const input = find.getByRole('searchbox')
  await input.waitFor()
  assert.ok(await input.evaluate(el=>el===document.activeElement))
  await input.fill('safe area')
  const safe = loc('.pe-board .safe-guide')
  const initial = await safe.isVisible()
  await press('Enter')
  await find.waitFor({state:'detached'})
  await safe.waitFor({state:initial?'hidden':'visible'})
  await button('Find a tool').tap()
  await input.fill('media')
  await shot('commands')
  await press('Escape')
  await find.waitFor({state:'detached'})
  assert.ok(await button('Find a tool').evaluate(el=>el===document.activeElement))
  for (const side of ['inspector','outline']) {
    const grip = loc('.ss-grip-'+side)
    const before=Number(await grip.getAttribute('aria-valuenow'))
    const min=Number(await grip.getAttribute('aria-valuemin'))
    const max=Number(await grip.getAttribute('aria-valuemax'))
    await grip.press('ArrowRight')
    assert.equal(Number(await grip.getAttribute('aria-valuenow')),Math.max(min,Math.min(max,before+(side==='inspector'?-12:12))))
    await grip.press('Enter')
    assert.equal(Number(await grip.getAttribute('aria-valuenow')),before)
  }
  await press('Control+/')
  await input.fill('font size')
  await button('Inspector · Typography',find).waitFor()
  await press('Enter')
  await button('Typography',loc('.pe-inspect')).waitFor()
  await button('Shapes',rail).click()
  await button('Rectangle').click()
  for (const w of [1101,1280,1440]) { await size(w,820); await canvasRow() }
  for(const [term,section] of [['corner radius','Shape'],['send to back','Layer order'],['gradient','Gradient & texture']]){
    await press('Control+/')
    await input.fill(term)
    await button('Inspector · '+section,find).click()
    await button(section,loc('.pe-inspect')).waitFor()
  }
  const dock=loc('.sv-stage')
  const panel=loc('.pe-inspect')
  const shortcuts=dock.locator('.sv-aids')
  const quick=name=>button(name,shortcuts)
  const more=quick('More design shortcuts')
  const shortcutMenu=page.getByRole('dialog',{name:'Design shortcuts',exact:true})
  async function shortcutAction(name,key) {
    let action=quick(name)
    if(!await action.isVisible()){
      await more.press('Enter')
      await shortcutMenu.waitFor()
      action=button(name,shortcutMenu)
    }
    if(key)await action.press(key);else await action.click()
    await shortcutMenu.waitFor({state:'hidden'})
  }
  async function shortcutNames(){
    if(!await more.isVisible())return shortcuts.locator('button').allInnerTexts()
    assert.equal(await shortcuts.locator('button').count(),2)
    await more.press('Enter')
    await shortcutMenu.waitFor()
    const names=['Inspector',...await shortcutMenu.locator(':scope > div > button').allInnerTexts()]
    await press('Escape')
    await shortcutMenu.waitFor({state:'hidden'})
    assert.ok(await more.evaluate(el=>document.activeElement===el))
    return names
  }
  const baseActions=['Inspector','Reuse']
  const objectActions=[...baseActions,'Position','Arrange','Colours','Animate']
  assert.deepEqual(await shortcutNames(),objectActions)
  await button('Lock',panel).click()
  assert.deepEqual(await shortcutNames(),baseActions)
  await button('Unlock',panel).click()
  await designFolds(page,'Blending & visibility')
  await button('Hide layer',panel).click()
  assert.deepEqual(await shortcutNames(),baseActions)
  await button('Show layer',panel).click()
  await quick('Toggle inspector').click()
  await panel.waitFor({state:'hidden'})
  await shortcutAction('Layer colours','Enter')
  await panel.locator('.ss-paint-expanded').waitFor()
  await shortcutAction('Position layer')
  assert.equal(await panel.locator('.ss-paint-expanded').count(),0)
  assert.equal(await button('Position',panel).getAttribute('aria-expanded'),'true')
  await shortcutAction('Arrange layers')
  await button('Send to back',panel).click()
  assert.ok(await button('Send to back',panel).isDisabled())
  await button('Bring to front',panel).click()
  await press('Control+g')
  await panel.locator('.ss-container-name').waitFor()
  await shortcutAction('Group colours')
  await panel.locator('.ss-paint-expanded').waitFor()
  await shortcutAction('Animate group')
  await button('Layer timing',panel).waitFor()
  await shortcutAction('Arrange group')
  await button('Stack order',panel).click()
  await shortcutAction('Position group')
  await button('Align group left',panel).waitFor()
  await shortcutAction('Arrange group')
  assert.equal(await button('Stack order',panel).getAttribute('aria-expanded'),'true')
  await button('Ungroup',panel).click()
  await press('Escape')
  assert.deepEqual(await shortcutNames(),baseActions)
  await shortcutAction('Reuse design parts','Enter')
  const parts=page.getByRole('dialog',{name:'Reuse',exact:true})
  await button('Used in this design',parts).waitFor()
  await press('Escape')
  await parts.waitFor({state:'hidden'})
  assert.ok(await page.evaluate(()=>document.activeElement?.getAttribute('data-gallery')==='reuse' ||
    document.activeElement?.getAttribute('aria-label')==='More design shortcuts'))
  await loc('[data-outline-path="item-title"]').or(button('Show writing slots')).first().waitFor()
  if(await button('Show writing slots').isVisible())await button('Show writing slots').click()
  await loc('[data-outline-path="item-title"]').click()
  await size(960,640)
  await button('Layers',rail).click()
  await loc('.pe-layers').waitFor()
  await shortcutAction('Position layer')
  await loc('.pe-layers').waitFor({state:'hidden'})
  await button('Position',panel).waitFor()
  await hit(button('Position',panel))
  await size(1440,820)
  await button('Toggle inspector',dock).click()
  await loc('.pe-inspect').waitFor({state:'hidden'})
  await shortcutAction('Animate layer')
  await button('Animate object',loc('.pe-inspect')).waitFor()
  await loc('.sv-modes [data-stage=video]').click()
  await loc('.pm-monitor').waitFor()
  for (const w of [1101,1280,1366,1440]) { await size(w,820); await layout(true) }
  await shot('video')
  await button('Find a tool').click()
  await input.fill('effects')
  await press('Enter')
  await find.waitFor({state:'detached'})
  assert.equal(await button('Effects',rail).getAttribute('aria-pressed'),'true')
  assert.deepEqual(errors,[])
  console.log('Eight creation tabs, panel placement and resizing, hit targets, keyboard search, command dispatch and focus restoration passed.')
} catch (error) {
  await shot('failure')
  throw error
} finally {
  await browser.close()
}
