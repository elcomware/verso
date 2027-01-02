// Optional real installed-voice proof. Two pronunciation aliases for one
// written word must stay separate as a creator switches EN/FR narration.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const p=await browser.newPage({viewport:{width:1480,height:960},colorScheme:'light',serviceWorkers:'block'})
p.setDefaultTimeout(20000)
const payloads=[],external=[]
await p.route('**/*',r=>{
 const u=new URL(r.request().url());if(u.origin!==base){external.push(u.hostname);return r.abort()}
 if(u.pathname==='/api/media/generation/render')payloads.push(r.request().postDataJSON())
 return r.continue()
})
const btn=(n,root=p)=>root.getByRole('button',{name:n,exact:true}).first()
const voice=p.getByRole('dialog',{name:'Voice studio'}),model=voice.getByRole('combobox',{name:'Provider & model'})
const advanced=voice.locator('.gen-pacing-advanced'),pronounce=voice.getByRole('button',{name:/^Pronunciation/})
const expand=async()=>{if(!await advanced.evaluate(e=>e.open))await advanced.locator(':scope > summary').click();if(await pronounce.getAttribute('aria-expanded')!=='true')await pronounce.click()}
const setAlias=async(value)=>{
 await expand();await voice.getByLabel('Word',{exact:true}).fill('Verso')
 await voice.getByLabel('Say it like',{exact:true}).fill(value)
 await btn('Add word',voice).click()
}
const rule=async(value)=>{await expand();await voice.getByText('Verso → '+value,{exact:true}).waitFor()}
try{
 await p.goto(base+'/#videos');await btn('Blank video',p.locator('.new-title')).click()
 await p.locator('.sv-modes [data-stage="video"]').click();await btn('Write a title').click()
 await p.getByLabel('Scene text',{exact:true}).fill('Verso')
 const open=async()=>{await btn('Voiceover').click();await btn('Voice studio').click();await voice.waitFor()}
 await open()
 await model.selectOption('piper_cori');await setAlias('Ver so');await rule('Ver so')
 await model.selectOption('piper_siwis');await setAlias('Vair so');await rule('Vair so')
 await model.selectOption('piper_cori');await rule('Ver so')
 assert.equal(await voice.getByText('Verso → Vair so',{exact:true}).count(),0)
 await model.selectOption('piper_siwis');await rule('Vair so')
 await voice.getByRole('button',{name:'Close',exact:true}).click()
 await saveLocal(p,false)
 await p.reload();await p.locator('.pm-root').waitFor();await open()
 await model.selectOption('piper_cori');await rule('Ver so')
 await model.selectOption('piper_siwis');await rule('Vair so')
 const script=voice.getByLabel('Voice-over script')
 await script.fill('Verso aide à créer. [pause 0.5s] Continuons.')
 const consent=voice.getByLabel(/Send only the text above/);await consent.check()
 await voice.locator('button.gen-main').filter({hasText:'Generate'}).click()
 await voice.locator('.gen-result audio').waitFor({timeout:90000})
 assert.deepEqual(payloads.at(-1).pacing.say,[{word:'Verso',as:'Vair so'}])
 assert.match(payloads.at(-1).prompt,/^Verso aide/)
 await voice.getByRole('button',{name:'Close',exact:true}).click()
 await open();await model.selectOption('piper_cori');await rule('Ver so')
 await voice.getByLabel('Voice-over script').fill('Verso makes work simpler. [pause 0.5s] Let us continue.')
 await voice.getByLabel(/Send only the text above/).check();await voice.locator('button.gen-main').filter({hasText:'Generate'}).click()
 await voice.locator('.gen-result audio').waitFor({timeout:90000})
 assert.deepEqual(payloads.at(-1).pacing.say,[{word:'Verso',as:'Ver so'}])
 assert.match(payloads.at(-1).prompt,/^Verso makes/)
 await voice.getByRole('button',{name:'Close',exact:true}).click()
 const id=await p.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
 const doc=await(await p.request.get(base+'/api/projects/'+id)).json()
 assert.equal(doc.pages[0].en.title,'Verso')
 assert.deepEqual(external,[])
 console.log('Actual English and French voices each used their independent pronunciation alias; visible written title remained Verso.')
}finally{await browser.close()}
