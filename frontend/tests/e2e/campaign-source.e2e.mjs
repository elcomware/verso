// Actual local API and user-facing controlled-source review. No provider,
// automatic posting, external requests, or project edits from source review.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createProject} from '../../src/features/projects/model.ts'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
 for(const [theme,fr] of [['light',false],['dark',true]]){
  const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,serviceWorkers:'block'})
  await page.addInitScript(lang=>localStorage.setItem('social-studio.account-language',lang),fr?'fr':'en')
  await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  const errors=[],writes=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))writes.push([r.method(),new URL(r.url()).pathname])})
  const t=(en,french)=>fr?french:en
  const doc=createProject()
  doc.name='Synthetic school source '+theme;doc.locale=fr?'fr':'en';doc.format='square'
  doc.pages[0].en.title='Open day on 12 February';doc.pages[0].fr.title='Journée ouverte le 12 février'
  doc.pages[0].copyOverrides={square:{fr:{title:{value:'Adaptation locale française'}}}}
  assert.ok((await page.request.put(root+'/api/projects/'+doc.id,{data:doc})).ok())
  const read=async(path)=>{const r=await page.request.get(root+path);assert.ok(r.ok(),path);return r.json()}
  const baseline=await read('/api/projects/'+doc.id)
  await page.goto(root+'/#home')
  const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=8;canvas.height=8;return canvas.toDataURL('image/png')})
  const delivery='campaign-proof-'+theme
  const scheduled=await page.request.post(root+'/api/deliveries',{data:{id:delivery,channel:'linkedin',project:doc.name,caption:'Synthetic old caption '+theme,alt:'Synthetic image',image:png,auto:false,review:{projectId:doc.id,pageId:doc.pages[0].id,revision:baseline.revision,audience:'limited'}}})
  assert.ok(scheduled.ok(),await scheduled.text())
  const pending=(await read('/api/deliveries')).find(v=>v.id===delivery)
  assert.ok(pending.approval?.fingerprint)
  assert.ok((await page.request.post(root+'/api/deliveries/'+delivery+'/approve',{data:{reviewed:true,approver:'Synthetic reviewer',fingerprint:pending.approval.fingerprint}})).ok())
  // Local evidence only, not an external post.
  assert.ok((await page.request.post(root+'/api/deliveries/'+delivery+'/confirm',{data:{posted:true}})).ok())
  const old=(await read('/api/deliveries')).find(v=>v.id===delivery)
  const oldMedia=await (await page.request.get(root+'/api/deliveries/'+delivery+'/media')).body()
  assert.equal(old.status,'confirmed')
  const dialog=page.getByRole('dialog',{name:t('Controlled sources','Sources contrôlées'),exact:true})
  const button=(name,scope=dialog)=>scope.getByRole('button',{name,exact:true})
  const label=(name,scope=dialog)=>scope.getByLabel(name,{exact:true})
  const open=async()=>{
   await button(t('Options for ','Options pour ')+doc.name,page).click()
   await button(t('Controlled sources','Sources contrôlées'),page).click()
   await dialog.waitFor()
   await dialog.getByText(doc.name,{exact:true}).waitFor()
  }
  const close=async()=>{await button(t('Close','Fermer')).click();await dialog.waitFor({state:'hidden'})}
  const shot=async name=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:out+'/'+name+'-'+theme+'.png',animations:'disabled'})}
  await page.reload();await open()
  await button(t('New source','Nouvelle source')).click()
  // Save an actual date fact with independently linked master, FR override,
  // and the same reviewed historical delivery. No fake album/approval.
  await label(t('Source date','Date source')).fill('2027-02-12')
  const fields=dialog.locator('.cs-target')
  await label(t('Language','Langue'),fields.nth(0)).selectOption('en')
  await button(t('Add field','Ajouter un champ')).click()
  await label(t('Language','Langue'),fields.nth(1)).selectOption('fr')
  await fields.nth(1).getByText('Adaptation locale française',{exact:true}).waitFor()
  await button(t('Add field','Ajouter un champ')).click()
  await label(t('Language','Langue'),fields.nth(2)).selectOption('en')
  await label(t('Historical reviewed delivery (optional)','Livraison validée historique (facultatif)'),fields.nth(2)).selectOption(delivery)
  await shot('linked-fields')
  await button(t('Save source and links','Enregistrer la source et les liens')).click()
  await dialog.getByText(t('Source revision 1','Révision source 1'),{exact:true}).waitFor()
  await close()
  await page.reload();await open()
  const reloadedIndex=await read('/api/campaigns/project/'+doc.id)
  assert.equal(reloadedIndex.items.length,1)
  assert.equal(reloadedIndex.items[0].fact.date,'2027-02-12')
  assert.equal(reloadedIndex.items[0].revision,1)
  const dateRow=dialog.locator('.cs-list button').filter({hasText:'2027-02-12'})
  assert.equal(await dateRow.count(),1)
  await dateRow.getByText('2027-02-12',{exact:true}).waitFor()
  await dateRow.getByText(t('Revision 1','Révision 1'),{exact:true}).waitFor()
  await dateRow.click()
  await button(t('Revise source','Réviser la source')).click()
  await label(t('Source date','Date source')).fill('2027-02-19')
  await button(t('Save correction','Enregistrer la correction')).click()
  await dialog.getByText(t('Source revision 2','Révision source 2'),{exact:true}).waitFor()
  assert.deepEqual(await dialog.locator('.cs-impact').evaluateAll(rows=>rows.map(r=>r.dataset.state)),['review','override','frozen'])
  await shot('review')
  for(const width of [1024,768,390,360,320]){
   await page.setViewportSize({width,height:width<500?740:900})
   assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'overflow '+width)
   assert.ok(await dialog.locator('.campaign-source').evaluate(d=>d.scrollWidth<=d.clientWidth+1),'inner overflow '+width)
   await button(t('Revise source','Réviser la source')).click()
   await label(t('Source date','Date source')).waitFor()
   await button(t('Cancel','Annuler')).click()
  }
  await shot('review-phone')
  await close();await page.setViewportSize({width:1480,height:960});await page.reload();await open()
  await button(t('New source','Nouvelle source')).click()
  await label(t('Fact type','Type de fait')).selectOption('message')
  await label(t('English message','Message anglais')).fill('Welcome families')
  await label(t('French message','Message français')).fill('Bienvenue aux familles')
  await button(t('Save source and links','Enregistrer la source et les liens')).click()
  await dialog.getByText(t('Source revision 1','Révision source 1'),{exact:true}).waitFor()
  await close()
  const listed=await read('/api/campaigns/project/'+doc.id)
  assert.equal(listed.items.length,2)
  const stored=await read('/api/campaigns/'+listed.items.find(v=>v.fact.kind==='date').id)
  assert.equal(stored.source.revision,2)
  assert.deepEqual(stored.impacts.map(v=>v.state),['review','override','frozen'])
  assert.deepEqual(await read('/api/projects/'+doc.id),baseline)
  assert.deepEqual((await read('/api/deliveries')).find(v=>v.id===delivery),old)
  assert.deepEqual(await (await page.request.get(root+'/api/deliveries/'+delivery+'/media')).body(),oldMedia)
  assert.deepEqual(writes.filter(([,path])=>path.startsWith('/api/projects/')||path.startsWith('/api/deliveries')),[])
  assert.deepEqual(errors,[])
  console.log(theme,fr?'FR':'EN','actual source date/bilingual create, reload, review-only correction and 5 widths; project and reviewed delivery byte-identical')
  await page.close()
 }
}finally{await browser.close()}
