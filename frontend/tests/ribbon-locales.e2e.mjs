// EW-113. Choose the project language in the app, leaving the host in English.
// Exercise the French captions and inspect the actual selection-specific tools.
// The saved inventory exposes mixed-language accessible names for follow-up.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/ribbon-locales'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1440,height:900}
const page=await browser.newPage({viewport:desktop,locale:'en-GB',hasTouch:true,serviceWorkers:'block'})
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
const loc=s=>page.locator(s)
const bar=loc('.sv-ribbon')
const button=(name,root=page)=>root.getByRole('button',{name,exact:true})
const tool=name=>button(name,bar)
const labelled=(name,root=page)=>root.getByLabel(name,{exact:true})
const pressed=async (b,expected=true)=>assert.equal(await b.getAttribute('aria-pressed'),String(expected))
const settle=()=>page.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
})
const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
const inventory={}
const labels={
  write:['Créer à partir de texte','Nouvelle page','Paragraphe','Gras','Italique','Souligner','Barrer','Surligner',
    'Majuscules','Minuscules','Page','En continu','Source','Dupliquer','Supprimer'],
  design:['Modèles','Insérer','Texte','Images libres','Médias','Fonds','Marque','Calques','Plus',
    'Nouvelle','Dupliquer','Aperçu','Rechercher Ctrl /',''],
  video:['Médias','Images libres','Clips','Texte','Audio','Effets','Scinder','Marque','Plus',
    'Importer','Exemples','Sous-titres','Rechercher Ctrl /',''],
  publish:['Image','Carrousel','PDF','MP4','Sauvegarde','Légende','Planifier'],
}
async function record(name,selector){
  const rows=await loc(selector).evaluateAll(nodes=>nodes.map(el=>({
    label:el.getAttribute('aria-label')||el.title||el.innerText.trim(),
    caption:el.innerText.trim().replace(/\s+/g,' '),
    disabled:el.matches(':disabled'),pressed:el.getAttribute('aria-pressed'),
    group:el.closest('[role=group]')?.getAttribute('aria-label')||'',
  })))
  assert.ok(rows.length&&rows.every(r=>r.label),name+' controls must be named')
  inventory[name]=rows
  return rows
}
async function inspect(stage){
  if(stage!=='write')await loc('.sv-modes [data-stage='+stage+']').click()
  await loc('.sv-modes [data-stage='+stage+'][aria-current=step]').waitFor()
  await settle()
  assert.deepEqual(await loc('.sv-modes button').allInnerTexts(),['Écrire','Création','Vidéo','Publier'])
  const rows=await record(stage,'.sv-ribbon .sv-band button:visible,.sv-ribbon .sv-end button:visible')
  assert.deepEqual(rows.map(r=>r.caption),labels[stage],stage+' French captions')
  assert.equal(new Set(rows.map(r=>r.label)).size,rows.length,stage+' duplicate command')
  await tool('Réduire le ruban').press('Enter')
  assert.equal(await bar.locator('.sv-band').isVisible(),false)
  await tool('Développer le ruban').press('Enter')
  assert.equal(await bar.locator('.sv-band').isVisible(),true)
}
async function compact(stage,expected){
  for(const [width,height] of [[320,640],[568,320],[915,412]]) {
    if(stage==='design'&&width>680)continue
    await page.setViewportSize({width,height})
    await settle()
    const labels=bar.locator('.sv-mini-name:visible')
    assert.deepEqual(await labels.allInnerTexts(),expected)
    const invalid=await labels.evaluateAll(nodes=>nodes.filter(n=>{
      const b=n.closest('button'),band=n.closest('.sv-band').getBoundingClientRect()
      const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
      return !b.contains(hit)||r.top<band.top-1||r.bottom>band.bottom+1||
        n.clientWidth<n.scrollWidth-1||n.clientHeight<n.scrollHeight-1
    }).map(n=>n.textContent))
    assert.deepEqual(invalid,[],stage+' clipped or covered at '+width)
    if(width===568)await shot(stage+'-fr-landscape')
  }
  await page.setViewportSize(desktop)
  await settle()
}
try {
  await page.goto(url+'/#create')
  await button('Write').click()
  await loc('.sv-writing-meta select').selectOption('fr')
  await inspect('write')
  assert.ok(await tool('Supprimer').isDisabled())
  const body=loc('.sv-paper').getByRole('textbox',{name:'Corps du texte',exact:true})
  await body.fill('Au bord de la lagune')
  await body.press('Control+a')
  await tool('Italique').click()
  assert.equal(await body.locator('span').first().evaluate(el=>el.style.fontStyle),'italic')
  await button('Centrer',loc('.sv-inspector')).click()
  assert.equal(await body.evaluate(el=>el.style.textAlign),'center')
  await tool('Source').click()
  await loc('.sv-paper textarea').first().waitFor()
  for(const name of labels.write.slice(3,10))assert.ok(await tool(name).isDisabled(),name+' in Source')
  await button('Revenir à la mise en forme').click()
  await body.waitFor()
  assert.equal(await body.innerText(),'Au bord de la lagune')
  await tool('Dupliquer').click()
  assert.ok(await tool('Supprimer').isEnabled())
  await tool('Supprimer').click()
  await button('Supprimer la page').click()
  assert.ok(await tool('Supprimer').isDisabled())

  await inspect('design')
  await compact('design',['Ajout','Texte','Images','Média','Fond','Plans','Régl.','Plus'])
  const find=tool('Rechercher un outil')
  await find.click()
  const search=page.getByRole('searchbox',{name:'Rechercher un outil'})
  await search.fill('operation absente')
  await page.getByText('Aucun outil trouvé',{exact:true}).waitFor()
  await search.fill('inserer')
  assert.deepEqual(await loc('.ss-commands button').allInnerTexts(),['Insérer'])
  await search.press('Enter')
  const insert=loc('.pe-insert-scroll')
  await insert.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('../src/photographs/chair.jpg',import.meta.url)))
  const photos=loc('.photo-sizing')
  await photos.waitFor()
  await record('image','.photo-sizing button:visible,.ss-context button:visible')
  for(const name of ['Fit image','Fill frame','Flip horizontally','Flip vertically']){
    const control=photos.getByTitle(name,{exact:true})
    await control.click()
    await pressed(control)
  }
  const mask=labelled('Image mask')
  await mask.selectOption('diamond')
  assert.equal(await mask.inputValue(),'diamond')
  await button('Undo').click()
  assert.equal(await mask.inputValue(),'')
  if(!await insert.isVisible())await bar.getByText('Insérer',{exact:true}).click()
  await button('Deux colonnes',insert).click()
  await button('Sélectionner le groupe Colonne 1').waitFor()
  await record('columns','.pe-folder-heading > summary button:visible,.ss-context button:visible')
  await button('Masquer le groupe Colonne 1').click()
  await button('Afficher le groupe Colonne 1').click()
  const remove=button('Supprimer le groupe Deux colonnes')
  await button('Verrouiller le groupe Colonne 2').click()
  assert.ok(await remove.isDisabled())
  assert.ok(await button('Masquer le groupe Deux colonnes').isDisabled())
  await button('Déverrouiller le groupe Colonne 2').click()
  assert.ok(await remove.isEnabled())

  await inspect('video')
  await compact('video',['Média','Images','Clips','Scinder','Marque','Plus'])
  const options=loc('.pm-options')
  await record('clip','.pm-options button:visible')
  assert.ok(await button('Move clip earlier',options).isDisabled())
  assert.ok(await button('Move clip later',options).isDisabled())
  await bar.locator('.sv-long-name').filter({hasText:/^Plus$/}).click()
  await button('Adjust colour',loc('.pe-popup')).click()
  await pressed(button('Colour settings',options))
  await record('colour','.pm-options button:visible')
  const light=labelled('Brightness',options)
  const first=Number(await light.inputValue())
  await button('Increase brightness',options).click()
  assert.ok(Number(await light.inputValue())>first)
  await button('Reset colours',options).click()
  assert.equal(Number(await light.inputValue()),first)
  await button('Video settings',options).click()
  const length=labelled('Clip length',options)
  const seconds=Number(await length.inputValue())
  await button('Increase clip length',options).click()
  assert.ok(Number(await length.inputValue())>seconds)
  await button('Decrease clip length',options).click()
  assert.equal(Number(await length.inputValue()),seconds)

  await inspect('publish')
  await tool('Légende').click()
  const caption=loc('.sv-inspector textarea').first()
  await settle()
  assert.ok(await caption.evaluate(el=>el===document.activeElement))
  await caption.fill('Une promenade à Lomé')
  await button('Aperçu téléphone').click()
  await pressed(button('Aperçu téléphone'))
  await button('Aperçu ordinateur').click()
  await pressed(button('Aperçu téléphone'),false)
  assert.equal(await caption.inputValue(),'Une promenade à Lomé')

  await page.goto(url+'/#books')
  await loc('.wr-templates button').first().click()
  const blocks=loc('.ab-block')
  await blocks.first().waitFor()
  await record('book','.ab-ribbon button:visible')
  await record('block','.ab-block[data-active=true] button:visible,.wr-selected button:visible,.wr-shift button:visible')
  const n=await blocks.count()
  assert.ok(await button('Monter la sélection').isDisabled())
  await tool('Insérer Encadré').click()
  const tone=labelled('Type d’encadré',blocks.nth(1))
  await tone.selectOption('warning')
  assert.equal(await blocks.count(),n+1)
  await button('Dupliquer la sélection').click()
  assert.equal(await labelled('Type d’encadré',blocks.nth(2)).inputValue(),'warning')
  await tool('Annuler la modification').click()
  assert.equal(await blocks.count(),n+1)
  await tool('Rétablir la modification').click()
  assert.equal(await blocks.count(),n+2)
  await button('Supprimer le bloc 3').click()
  await button('Annuler',blocks.nth(2)).click()
  assert.equal(await blocks.count(),n+2)
  await button('Supprimer le bloc 3').click()
  await button('Supprimer',blocks.nth(2)).click()
  assert.equal(await blocks.count(),n+1)
  assert.equal(await tone.inputValue(),'warning')
  assert.deepEqual(errors,[])
  console.log('French captions across four stages, compact labels, text, image, nested columns, clip, caption and book block actions passed.')
} catch(e) {
  console.error('Last inventory',Object.keys(inventory).at(-1),errors)
  await shot('failure')
  throw e
} finally {
  await writeFile(out+'/inventory.json',JSON.stringify(inventory,null,2)+'\n')
  await browser.close()
}
