// Local-browser profile/welcome verification, no live account provider.
// The physical keyboard layout and native install remain separate gates.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir,mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const profile=await mkdtemp(join(tmpdir(),'verso-fr-profile-'))
let context,page
const errors=[]
const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
async function launch(){
 await context?.close()
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.STUDIO_BROWSER||undefined,locale:'en-GB',colorScheme:'light',viewport:{width:1366,height:768},serviceWorkers:'block'})
 context.setDefaultTimeout(12000)
 await context.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
 page=context.pages()[0]||await context.newPage();page.on('pageerror',e=>errors.push(e.message))
 await page.goto(root+'/#welcome')
 await page.locator('.wel-card').waitFor()
}
async function language(button,choice){
 await btn(button).click();await page.getByRole('menuitemradio',{name:choice,exact:true}).click()
}
const shot=async name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
try{
 await launch()
 await language('Language','Français')
 await btn('Créer un profil local').waitFor()
 await shot('welcome-fr')
 await btn('Créer un profil local').click()
 let field=page.getByLabel('Nom affiché',{exact:true})
 await field.fill('   ')
 await btn('Enregistrer et continuer').click()
 await page.getByText('Saisissez un nom pour continuer.',{exact:true}).waitFor()
 await shot('profile-validation-fr')
 await field.fill('Aïcha K.')
 await language('Langue','English')
 field=page.getByLabel('Display name',{exact:true})
 assert.equal(await field.inputValue(),'Aïcha K.')
 await language('Language','Français')
 field=page.getByLabel('Nom affiché',{exact:true})
 assert.equal(await field.inputValue(),'Aïcha K.')
 await shot('profile-entry-fr')
 await btn('Enregistrer et continuer').click()
 await page.locator('.sh-home').waitFor()
 const open=async()=>{
  await page.locator('.home-primary').click()
  await page.locator('.format-chooser').waitFor()
  await page.locator('[data-format=posters]').click()
  await page.getByRole('heading',{name:'Nouveau contenu',exact:true}).waitFor()
  await page.locator('.starter-proof canvas[data-rendered]').waitFor()
  await page.waitForFunction(()=>[...document.querySelectorAll('.sh-cover')].filter(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}).every(e=>{const img=e.querySelector('img'),c=e.querySelector('canvas');return img?img.complete&&img.naturalWidth>0:!!c?.dataset.rendered}))
  await shot('new-content-fr')
  await page.keyboard.press('Escape')
  await page.goto(root+'/#home')
  await btn('Aide et assistance').click()
  await page.locator('.guide-quick').waitFor()
  await shot('help-fr')
  assert.ok(await page.locator('.guide-quick').getByRole('searchbox').count()===1)
  await page.keyboard.press('Escape')
 }
 await open()
 await launch()
 await btn('Continuer avec le profil local de Aïcha K.').waitFor()
 await shot('profile-reopened-fr')
 await btn('Continuer avec le profil local de Aïcha K.').click()
 await page.locator('.sh-home').waitFor()
 await open()
 assert.deepEqual(errors,[])
 console.log('Actual French entry preserved Aïcha K. across English/French changes and restart; New content and Help available before and after')
}finally{
 await context?.close()
 await rm(profile,{recursive:true,force:true})
}
