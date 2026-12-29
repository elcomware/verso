import { createProject } from '../../src/features/projects/model.ts'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
const out=process.env.STUDIO_RESULTS||'test-results/provider-fr'
await mkdir(out,{recursive:true})
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER})
try {
 const page=await browser.newPage({viewport:{width:320,height:740}})
 page.setDefaultTimeout(7000)
 const p={...createProject(),locale:'fr'}
 assert.ok((await page.request.put(base+'/api/projects/'+p.id,{data:p})).ok())
 await page.goto(base+'/#media')
 const button=name=>page.getByRole('button',{name,exact:true})
 await button('Générer').click()
 await button('Fournisseurs IA').click()
 const flow=page.locator('.gen')
 await flow.getByText(/Les créations gratuites sont publiques/).waitFor()
 await flow.getByText(/Citez elevenlabs.io/).waitFor()
 for (const width of [320,360,768,1440]){
  await page.setViewportSize({width,height:960})
  assert.ok(await flow.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 await page.screenshot({path:out+'/choix-fr.png'})
 await button('Adobe Firefly · Vidéo').click()
 await flow.getByLabel('Consigne à copier').fill('Une fenêtre sous la pluie')
 await flow.getByLabel('Ajouter un format').selectOption({label:'Travelling avant lent'})
 assert.ok((await flow.getByLabel('Consigne à copier').inputValue()).includes('Travelling avant lent'))
 for (const width of [320,360,768,1440]){
  await page.setViewportSize({width,height:960})
  assert.ok(await flow.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 console.log('French video provider and 4 viewport widths passed')
} finally { await browser.close() }
