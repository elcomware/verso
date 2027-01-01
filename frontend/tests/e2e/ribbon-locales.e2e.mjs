import {checkDesignPhoneRibbon} from '../helpers/design-phone-ribbon.mjs'
import {designFolds} from '../helpers/design-folds.mjs'
// EW-113. Choose the project language in the app, leaving the host in English.
// Exercise the French captions and inspect the actual selection-specific tools.
// The saved inventory exposes mixed-language accessible names for follow-up.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/ribbon-locales'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const desktop={width:1440,height:900}
const colorScheme=process.env.STUDIO_TEST_THEME==='dark'?'dark':'light'
const page=await browser.newPage({viewport:desktop,colorScheme,locale:'en-GB',hasTouch:true,serviceWorkers:'block'})
page.setDefaultTimeout(12000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.route('**/*',route=>new URL(route.request().url()).origin===url?route.continue():route.abort())
const loc=s=>page.locator(s)
const bar=loc('.sv-ribbon')
const button=(name,root=page)=>root.getByRole('button',{name,exact:true})
const tool=name=>button(name,loc('.sv-ribbon,.sv-stage [data-context-rail]'))
const labelled=(name,root=page)=>root.getByLabel(name,{exact:true})
const pressed=async (b,expected=true)=>assert.equal(await b.getAttribute('aria-pressed'),String(expected))
const settle=()=>page.evaluate(async()=>{
  await document.fonts.ready
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
})
const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
const inventory={}
const labels={
  write:['Créer à partir de texte','Nouvelle page','Paragraphe','Insérer un bloc','Gras','Italique','Souligner','Barrer','Surligner',
    'Majuscules','Minuscules','Page','En continu','Source','Dupliquer','Supprimer'],
  design:['Texte','','Éléments','Médias','Dessiner','Marque','Modèles','Formes','Disposition','Graphiques',
    'Bibliothèque','Réutiliser','Fonds','Calques',
    'Nouvelle','Dupliquer','Aperçu','Rechercher Ctrl /',''],
  video:['Modèles','Médias','Images libres','Clips','Importer des médias','Texte','Audio','Effets','Marque',
    'Exemples','Animer','Mixeur','Voix off','Sous-titres','',''],
  publish:['Image','Carrousel','PDF','MP4','Envoyer une copie','Sauvegarde','Plateforme et taille','Légende','Planifier'],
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
  const moved={write:['Page','En continu','Source'],video:['Mixeur','Voix off','Sous-titres'],publish:['Plateforme et taille','Légende','Planifier'],design:[]}[stage]
  assert.deepEqual(rows.map(r=>r.caption),labels[stage].filter(c=>!moved.includes(c)),stage+' French ribbon captions')
  const context=await loc('.sv-stage [data-context-rail] button').allInnerTexts()
  assert.deepEqual(context,{write:['Page','Continu','Texte brut'],video:['Mixeur','Voix','Sous-titres'],publish:['Taille','Légende','Planifier'],design:[]}[stage],stage+' French rail captions')
  assert.equal(new Set(rows.map(r=>r.label)).size,rows.length,stage+' duplicate command')
  const visual=stage==='design'||stage==='video'
  const work=loc('.pe-work')
  const before=visual?(await work.boundingBox()).y:0
  if(visual){
    const text=bar.locator('button[title="Text"]').first()
    const icon=await text.locator('svg').first().boundingBox()
    const label=await text.locator('.sv-long-name').boundingBox()
    assert.ok(label.x>=icon.x+icon.width && Math.abs(label.y+label.height/2-icon.y-icon.height/2)<2,
      stage+' desktop caption sits beside its icon')
  }
  await tool('Réduire le ruban').press('Enter')
  assert.equal(await bar.locator('.sv-band').isVisible(),false)
  if(visual){
    const top=(await work.boundingBox()).y
    const dock=await loc('.sv-stage').boundingBox()
    assert.ok(top<=before-12 && (dock.x+dock.width<=(await work.boundingBox()).x+1 || dock.y+dock.height<=top),stage+' folded ribbon returns space without covering work')
    assert.ok(await tool('Développer le ruban').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  await tool('Développer le ruban').press('Enter')
  if(visual)assert.equal((await work.boundingBox()).y,before)
  assert.equal(await bar.locator('.sv-band').isVisible(),true)
}
async function compact(stage,expected){
  for(const [width,height] of [[320,640],[568,320],[915,412]]) {
    if(stage==='design'&&width>680)continue
    await page.setViewportSize({width,height})
    await settle()
    const design=stage==='design'
    const controls=bar.locator(design?'.sv-band button:visible':'.sv-mini-name:visible')
    if(design){
      assert.deepEqual(await controls.evaluateAll(nodes=>nodes.map(b=>b.getAttribute('aria-label'))),expected)
      assert.deepEqual(await controls.evaluateAll(nodes=>nodes.map(b=>b.dataset.hint)),
        ['Texte','Formes','Éléments','Disposition','Médias','Dessiner','Calques','Propriétés','Plus'])
      assert.ok(await controls.evaluateAll(nodes=>nodes.every(b=>b.querySelector('svg')?.getBoundingClientRect().width>0)))
    }else assert.deepEqual(await controls.allInnerTexts(),expected)
    const invalid=await controls.evaluateAll(nodes=>nodes.filter(n=>{
      const b=n.closest('button'),band=n.closest('.sv-band').getBoundingClientRect()
      const r=n.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
      return !b.contains(hit)||r.top<band.top-1||r.bottom>band.bottom+1||
        n.clientWidth<n.scrollWidth-1||n.clientHeight<n.scrollHeight-1
    }).map(n=>n.closest('button').getAttribute('aria-label')))
    assert.deepEqual(invalid,[],stage+' clipped or covered at '+width)
    if(width===568)await shot(stage+'-fr-landscape')
  }
  await page.setViewportSize(desktop)
  await settle()
}
try {
  await page.goto(url+'/#create')
  await button('Blank post').click()
  await loc('.sv-writing-meta summary').click()
  await loc('.sv-writing-meta select').selectOption('fr')
  await inspect('write')
  assert.ok(await tool('Supprimer').isDisabled())
  const body=loc('.sv-paper').getByRole('textbox',{name:'Corps du texte',exact:true})
  await body.fill('Au bord de la lagune')
  await body.press('Control+a')
  await tool('Italique').click()
  assert.equal(await body.locator('span').first().evaluate(el=>el.style.fontStyle),'italic')
  await loc('.sv-inspector summary[aria-label="Mise en forme"]').click()
  await button('Centrer',loc('.sv-inspector')).click()
  assert.equal(await body.evaluate(el=>el.style.textAlign),'center')
  await tool('Source').click()
  await loc('.sv-paper textarea').first().waitFor()
  for(const name of labels.write.slice(4,11))assert.ok(await tool(name).isDisabled(),name+' in Source')
  await button('Revenir à la mise en forme').click()
  await body.waitFor()
  assert.equal(await body.innerText(),'Au bord de la lagune')
  await tool('Dupliquer').click()
  assert.ok(await tool('Supprimer').isEnabled())
  await tool('Supprimer').click()
  await button('Supprimer la page').click()
  assert.ok(await tool('Supprimer').isDisabled())

  await inspect('design')
  await checkDesignPhoneRibbon(page,true)
  await compact('design',['Text','Shapes','Elements','Layouts','Media','Draw','Layers','Open inspector','More'])
  // "Grille" also occurs in the aliases for layout containers.
  await page.keyboard.press('Control+/')
  const gridSearch=page.getByRole('searchbox',{name:'Rechercher un outil'})
  await gridSearch.fill('grille')
  assert.equal(await loc('.ss-commands button').first().innerText(),'Grille')
  await gridSearch.press('Enter')
  await loc('.sv-grid').waitFor()
  await button('Affichage du canevas').click()
  const view=loc('.ss-view-menu')
  for(const title of ['Règles','Grille']){
    await view.getByTitle(title,{exact:true}).waitFor()
    assert.equal(await loc('.sv-stage').getByTitle(title,{exact:true}).count(),0)
  }
  await view.getByTitle('Grille',{exact:true}).click()
  await loc('.sv-grid').waitFor({state:'hidden'})
  await page.keyboard.press('Escape')
  await view.waitFor({state:'hidden'})
  const styles=bar.locator('button.sv-text-styles')
  await styles.press('Enter')
  const menu=page.getByRole('dialog',{name:'Styles de texte',exact:true})
  await menu.waitFor()
  assert.deepEqual(await menu.locator('.sv-options button').allTextContents(),
    ['Zone de texte','Grand titre','Sous-titre','Paragraphe','Surtitre','Éditorial','Signature'])
  for(const [key,name] of [['End','Signature'],['ArrowDown','Zone de texte'],['ArrowUp','Signature'],['Home','Zone de texte']]){
    await page.keyboard.press(key)
    assert.ok(await button(name,menu).evaluate(el=>document.activeElement===el))
  }
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  assert.ok(await styles.evaluate(el=>document.activeElement===el))
  await styles.press('Space')
  await button('Grand titre',menu).press('Enter')
  await menu.waitFor({state:'hidden'})
  await loc('.pe-tree').waitFor()
  const find=tool('Rechercher un outil')
  await tool('Creative library').hover()
  await page.getByRole('tooltip').filter({hasText:'Bibliothèque'}).waitFor()
  await tool('Creative library').click()
  const library=page.getByRole('dialog',{name:'Bibliothèque créative'})
  await library.getByRole('button',{name:'Composants'}).waitFor()
  await page.keyboard.press('Escape')
  await library.waitFor({state:'hidden'})
  await find.click()
  const search=page.getByRole('searchbox',{name:'Rechercher un outil'})
  await search.fill('operation absente')
  await page.getByText('Aucun outil trouvé',{exact:true}).waitFor()
  await search.fill('medias')
  assert.deepEqual(await loc('.ss-commands button').allInnerTexts(),['Médias'])
  await search.press('Enter')
  const media=page.getByRole('dialog',{name:'Médias',exact:true})
  await button('Médiathèque',media).waitFor()
  await button('Images libres',media).waitFor()
  const choosing=page.waitForEvent('filechooser')
  await button('Importer une image',media).click()
  await (await choosing).setFiles(fileURLToPath(new URL('../../../assets/builtin/images/photographs/chair.jpg',import.meta.url)))
  await media.waitFor({state:'hidden'})
  await designFolds(page,'Forme et cadrage')
  const photos=loc('.photo-sizing')
  await photos.waitFor()
  await record('image','.photo-sizing button:visible,.ss-context button:visible')
  for(const name of ['Ajuster l’image','Remplir le cadre','Miroir horizontal','Miroir vertical']){
    const control=photos.getByTitle(name,{exact:true})
    await control.click()
    await pressed(control)
  }
  const mask=labelled('Masque de l’image')
  await mask.selectOption('diamond')
  assert.equal(await mask.inputValue(),'diamond')
  await button('Annuler',loc('.pe-head')).click()
  assert.equal(await mask.inputValue(),'')
  await bar.locator('[data-gallery=layouts]').click()
  const layouts=page.getByRole('dialog',{name:'Disposition',exact:true})
  for(const label of ['Groupe','Rangée','Colonne'])await button(label,layouts).waitFor()
  await button('Deux colonnes',layouts).click()
  await layouts.waitFor({state:'hidden'})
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
  await tool('Importer des médias').click()
  const imports=page.getByRole('dialog',{name:'Importer des médias',exact:true})
  assert.deepEqual(await imports.locator('.pm-import-menu button').allInnerTexts(),['Importer un clip','Importer un son','Fichiers du projet'])
  await page.keyboard.press('Escape')
  await imports.waitFor({state:'hidden'})
  assert.ok(await tool('Rechercher un outil').locator('svg').isVisible())
  const options=loc('.pm-options')
  const tabs=options.locator('.pm-tabs button:visible')
  const mediaPanel=button('Médias · panneau',loc('.pm-bin-nav'))
  if(await mediaPanel.isVisible())await mediaPanel.click()
  await button('Ouvrir le générateur de médias',loc('.pm-source-heading')).waitFor()
  const scenePanel=button('Scènes · panneau',loc('.pm-bin-nav'))
  if(await scenePanel.isVisible())await scenePanel.click()
  assert.equal(await options.locator('.pe-row > div > b').first().innerText(),'Au bord de la lagune','Real authored scene text is the inspector title')
  const modes=page.getByRole('group',{name:'Mode vidéo',exact:true})
  const tabTitles={
    Vidéo:'Réglages vidéo',Texte:'Réglages du texte',Effets:'Réglages des effets',
    Couleur:'Réglages de couleur',Audio:'Réglages audio',Durée:'Réglages de durée',
    Dessiner:'Dessiner · Réglages',Animer:'Animer · Réglages',Scène:'Réglages de la scène',
  }
  for(const [mode,labels] of [
    ['Dessin',['Dessiner','Durée','Texte','Couleur','Audio']],
    ['Animation 2D',['Animer','Durée','Texte','Couleur','Audio']],
    ['Studio 3D',['Scène','Durée','Texte','Couleur','Audio']],
    ['Montage',['Vidéo','Texte','Effets','Couleur','Audio']],
  ]){
    await button(mode,modes).click()
    await pressed(button(mode,modes))
    assert.deepEqual(await tabs.allInnerTexts(),labels,mode+' inspector captions')
    assert.deepEqual(await tabs.evaluateAll(nodes=>nodes.map(b=>[b.title,b.getAttribute('aria-label')])),
      labels.map(l=>[tabTitles[l],tabTitles[l]]),mode+' inspector titles and accessible names')
    await pressed(button(tabTitles[labels[0]],options))
  }
  const timeline=loc('.pm-controls')
  for(const name of ['Clip précédent','Lire','Clip suivant','Lecture en boucle','Zoom avant','Zoom arrière']){
    assert.ok(await button(name,timeline).isVisible(), name)
  }
  await button('Réglages du texte',options).click()
  await openVideoGroups(page, 'Contenu du texte', 'Typographie')
  await labelled('Texte de la scène',options).waitFor()
  for(const name of ['Gras','Italique','Souligner','Aligner à gauche','Centrer','Aligner à droite']){
    assert.ok(await button(name,options).isVisible(), name)
  }
  await page.setViewportSize({width:390,height:844})
  await button('Réglages des effets',options).tap()
  await pressed(button('Réglages des effets',options))
  await settle()
  const clipped=await tabs.evaluateAll(nodes=>nodes.filter(b=>{
    const rect=b.getBoundingClientRect()
    return b.scrollWidth>b.clientWidth+1||rect.x<0||rect.right>innerWidth||
      !b.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
  }).map(b=>b.innerText))
  assert.deepEqual(clipped,[],'French video inspector controls must fit on phones')
  await shot('inspector-fr-phone-'+colorScheme)
  const overlaps=[]
  for(const width of [320,360,390,430,768,1024,1366,1440]){
    await page.setViewportSize({width,height:844})
    await settle()
    const issues=await loc('.pm-monitor .pe-tools, .pm-bin > .pe-row').evaluateAll(rows=>rows.flatMap(row=>{
      const outer=row.getBoundingClientRect()
      const errors=[]
      if(!outer.width)return errors
      for(const child of row.querySelectorAll(':scope > button, :scope > select')){
        const r=child.getBoundingClientRect()
        if(r.width&&(r.left<outer.left-1||r.right>outer.right+1||child.scrollWidth>child.clientWidth+1)){
          errors.push([child.title||child.getAttribute('aria-label'),Math.round(r.right-outer.right),child.scrollWidth-child.clientWidth])
        }
      }
      return errors
    }))
    if(issues.length)overlaps.push([width,issues])
  }
  assert.deepEqual(overlaps,[], 'Video controls must fit in French')
  await page.setViewportSize({width:390,height:844})
  await button('Réglages des effets',options).tap()
  await button('Terminé',options).tap()
  await options.locator('.pm-options-close').waitFor({state:'hidden'})
  await page.setViewportSize(desktop)
  await button('Réglages vidéo',options).click()
  await compact('video',['Média','Images','Clips','Scinder','Marque','Plus'])
  await openVideoGroups(page, 'Actions du clip')
  await record('clip','.pm-options button:visible')
  assert.ok(await button('Avancer le clip',options).isDisabled())
  assert.ok(await button('Reculer le clip',options).isDisabled())
  await button('Réglages de couleur',options).click()
  await pressed(button('Réglages de couleur',options))
  await openVideoGroups(page, 'Réglages des couleurs')
  await record('colour','.pm-options button:visible')
  await shot('colour-fr-'+colorScheme)
  const light=labelled('Luminosité',options)
  const first=Number(await light.inputValue())
  await button('Augmenter · Luminosité',options).click()
  assert.ok(Number(await light.inputValue())>first)
  await button('Réinitialiser les couleurs',options).click()
  assert.equal(Number(await light.inputValue()),first)
  await button('Réglages vidéo',options).click()
  await openVideoGroups(page, 'Durée du clip')
  const length=options.getByRole('slider',{name:'Durée du clip',exact:true})
  const seconds=Number(await length.inputValue())
  await button('Augmenter · Durée du clip',options).click()
  assert.ok(Number(await length.inputValue())>seconds)
  await button('Diminuer · Durée du clip',options).click()
  assert.equal(Number(await length.inputValue()),seconds)

  await inspect('publish')
  await tool('Légende').click()
  const caption=loc('textarea[aria-label="Post caption"]')
  await settle()
  assert.ok(await caption.evaluate(el=>el===document.activeElement))
  await caption.fill('Une promenade à Lomé')
  await tool('Retour au post').click()
  await button('Aperçu téléphone').click()
  await pressed(button('Aperçu téléphone'))
  await button('Aperçu ordinateur').click()
  await pressed(button('Aperçu téléphone'),false)
  await tool('Légende').click()
  assert.equal(await caption.inputValue(),'Une promenade à Lomé')

  await page.goto(url+'/#books')
  await button('Idées de création',page.getByRole('group',{name:'Type de modèle'})).click()
  await loc('.vi-jacket').nth(3).waitFor()
  await button('Ouvrir une copie',loc('.vi-actions')).click()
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
