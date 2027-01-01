import {actionIcons} from '../helpers/category-icons.mjs'
import { reviewDesktop, reviewPhoneContext } from '../helpers/review-viewport.mjs'
// Disposable profiles. Reject external requests and leave every account untouched.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/settings-design'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const errors=[]
const button=(root,name)=>root.getByRole('button',{name,exact:true})
async function check(context,theme,locale='en'){
  const { width, height } = context.viewport
  const mobile=width<761,fr=locale==='fr'
  const page=await browser.newPage({serviceWorkers:'block',...context,colorScheme:theme})
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
  const settings=page.locator('.ws-settings')
  const nav=settings.locator('.ws-sections')
  const select=name=>button(nav,name).click()
  const active=settings.locator('.ws-config-current')
  const fit=async(label)=>{
    await page.evaluate(()=>document.fonts.ready)
    const size=await settings.evaluate(el=>[el.scrollWidth,el.clientWidth])
    assert.ok(size[0]<=size[1]+1,JSON.stringify({width,label,size}))
  }
  const shot=async id=>{
    await fit(id)
    await page.screenshot({path:out+'/'+id+'-'+theme+'.png',animations:'disabled'})
  }
  await page.goto(url+'/#home')
  await page.evaluate(([mode,lang])=>{
    localStorage.setItem('social-studio.display-mode',mode)
    localStorage.setItem('social-studio.account-language',lang)
  },[theme,locale])
  await page.reload()
  if(mobile)await button(page,fr?'Afficher la navigation':'Expand navigation').click()
  await button(page.locator('.ss-side'),fr?'Paramètres':'Settings').click()
  await nav.waitFor()
  const tabs=await nav.locator('button').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('aria-label')))
  assert.ok(tabs.length>=6)
  if(!mobile)await actionIcons(nav,['article','infographic','diagram','slate'])
  if(mobile){
    const touchRows=await nav.locator('button').evaluateAll(nodes=>nodes.map(el=>({label:el.getAttribute('aria-label'),height:el.getBoundingClientRect().height})))
    assert.ok(touchRows.every(row=>row.height>=44),JSON.stringify(touchRows))
    await shot(width===390?'settings-mobile':'narrow-'+locale)
    for(const [i,label] of tabs.entries()){
      await select(label)
      await active.locator('h2').first().waitFor()
      await active.locator('progress,p[role=status]').first().waitFor({state:'hidden'})
      assert.ok(!await nav.isVisible())
      await fit(label)
      if(i%2) await button(settings,fr?'Retour aux paramètres':'Back to settings').click()
      else await page.goBack()
      await nav.waitFor()
      assert.equal(new URL(page.url()).hash,'#settings')
      assert.ok(!await active.count())
    }
  }else{
    await active.getByRole('heading',{name:'Compare plans'}).waitFor()
    await button(active,'Edit profile').click()
    const modal=page.locator('.ws-edit-identity')
    const backdrop=await page.locator('dialog:has(.ws-edit-identity)').evaluate(el=>{
      const css=getComputedStyle(el,'::backdrop')
      return {blur:css.backdropFilter,color:css.backgroundColor}
    })
    assert.equal(backdrop.blur,'blur(3px)','Settings confirmation should visually separate its background')
    assert.equal(backdrop.color,theme==='dark'?'rgba(3, 8, 9, 0.58)':'rgba(13, 31, 29, 0.34)')
    const name=modal.getByLabel('Display name',{exact:true})
    const language=modal.getByLabel('Display language')
    const save=button(modal,'Save changes')
    await name.fill('    ')
    assert.ok(await save.isDisabled())
    await name.fill('Draft')
    await language.selectOption('fr')
    await button(modal,'Cancel').click()
    assert.equal(await active.getByText('Draft',{exact:true}).count(),0)
    await button(active,'Edit profile').click()
    assert.equal(await language.inputValue(),'en')
    await name.fill('  Amara K.  ')
    await modal.locator('input[type=file]').setInputFiles({name:'wrong.png',mimeType:'image/png',buffer:Buffer.from('no')})
    await modal.getByRole('alert').waitFor()
    assert.ok(await save.isDisabled())
    await modal.locator('input[type=file]').setInputFiles('../assets/builtin/images/photographs/clay.jpg')
    await modal.getByAltText('Profile preview').waitFor()
    await shot('editprofile')
    await save.click()
    await active.locator('.ws-identity').getByText('Amara K.',{exact:true}).waitFor()
    await shot('settings')
    await select('Workspace')
    await button(active,'Rename workspace').click()
    const workspace=modal.getByLabel('Workspace name',{exact:true})
    await workspace.fill(' ')
    assert.ok(await button(modal,'Save changes').isDisabled())
    await workspace.fill('Draft')
    await page.keyboard.press('Escape')
    assert.equal(await active.getByText('Draft',{exact:true}).count(),0)
    await button(active,'Rename workspace').click()
    await workspace.fill('Elcomware Studio')
    await shot('renameorg')
    await button(modal,'Save changes').click()
    await active.getByText('Elcomware Studio',{exact:true}).waitFor()
    await select('Preferences')
    await shot('settings-theme')
    const mode=active.getByRole('group',{name:'App appearance'})
    for(const choice of ['System','Light','Dark',theme==='light'?'Light':'Dark']){
      await button(mode,choice).click()
      assert.equal(await page.locator('html').getAttribute('data-theme'),choice==='System'?theme:choice.toLowerCase())
    }
    await active.getByLabel('Project time zone').selectOption('Africa/Lagos')
    await active.getByLabel('Project date language').selectOption('fr-FR')
    await active.getByLabel('Display language').selectOption('fr')
    await active.getByLabel('Langue de l’application').selectOption('en')
    await active.getByLabel('Reduce motion').check()
    await active.getByLabel('Increase contrast').check()
    await active.getByLabel('Display scale').selectOption('110')
    await fit('scale')
    const bottom=await page.locator('.ss-body').evaluate(el=>el.getBoundingClientRect().bottom)
    assert.ok(bottom<=height+1,JSON.stringify({height,bottom}))
    await page.reload()
    await active.locator('.ws-identity').getByText('Amara K.',{exact:true}).waitFor()
    assert.equal(await active.locator('img.ws-avatar').count(),1)
    await select('Workspace')
    await active.getByText('Elcomware Studio',{exact:true}).waitFor()
    await select('Preferences')
    assert.equal(await active.getByLabel('Project time zone').inputValue(),'Africa/Lagos')
    assert.equal(await active.getByLabel('Project date language').inputValue(),'fr-FR')
    assert.equal(await active.getByLabel('Display scale').inputValue(),'110')
    assert.equal(await page.locator('html[data-reduce-motion][data-increase-contrast]').count(),1)
    await active.getByLabel('Display scale').selectOption('100')
    await button(page,'Account menu').click()
    await button(page,'Account settings').click()
    await active.getByRole('heading',{name:'Compare plans'}).waitFor()
  }
  await page.close()
}
try{
  for(const theme of ['light','dark']){
    await check(reviewDesktop,theme)
    await check(reviewPhoneContext,theme)
    await check({viewport:{width:320,height:640}},theme,'fr')
  }
  assert.deepEqual(errors,[])
  console.log('Settings profile, theme, region, persistence and mobile categories with Back passed in both themes.')
}finally{await browser.close()}
