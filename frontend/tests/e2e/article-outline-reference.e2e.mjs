// Render a real authored article using existing rights-cleared in-app artwork.
// The outline must derive its hierarchy from editable body headings and never
// manufacture metadata or a disconnected table of contents. Details below are explicitly authored.
import assert from 'node:assert/strict'
import { mkdir,readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { newArticle,articleFile } from '../../src/features/articles/articlePlan.ts'
import { makeBlock } from '../../src/features/articles/articleText.ts'
import { importDocument } from '../helpers/writing-gallery.mjs'
import { projectInput } from '../helpers/native.mjs'
const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const source=new URL('../../../assets/builtin/starters/posters/showcase-open-air/',import.meta.url)
const manifest=JSON.parse(await readFile(new URL('manifest.json',source),'utf8'))
assert.match(manifest.license,/editable in-app copy/)
const project=JSON.parse(await readFile(new URL('project.json',source),'utf8'))
const photo=project.pages[0].layers.find(l=>l.name==='Open Air'&&l.kind==='image')
assert.ok(photo?.photo)
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,
      colorScheme:theme,locale:'en-GB',serviceWorkers:'block',permissions:['clipboard-write','clipboard-read']})
    const issues=[]
    page.on('pageerror',e=>issues.push(e.message))
    page.setDefaultTimeout(12000)
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    const draft=newArticle('UTC','en','article')
    draft.title='The art of making shade'
    draft.excerpt='What can a school courtyard teach us about living with the heat?'
    const prose=words=>({...makeBlock('paragraph'),text:words,font:'serif',size:20,leading:140})
    const headline=(kind,text)=>({...makeBlock(kind),text,font:'serif'})
    draft.blocks=[
      {...makeBlock('image'),src:photo.photo,alt:'Sunlight on a courtyard wall and planted archway',
        caption:'A shaded courtyard entrance.',featured:true,placement:'wide'},
      prose('At midday, a shaded seat offers a place to read and talk. In a school courtyard, the simplest gestures of design can make a welcome difference.'),
      prose('From the street the entrance is quiet. Beyond it, plants, walls and the open sky shape a comfortable place for people to pause.'),
      headline('h2','The courtyard'),prose('A garden invites the school community to gather outside.'),
      headline('h2','A place to gather'),prose('Children and teachers find different places to sit throughout the day.'),
      headline('h2','Following the sun'),prose('The pattern of light changes with the hour.'),
      headline('h3','East wall'),prose('The morning light reaches the eastern wall.'),
      headline('h3','West wall'),prose('The western side becomes a useful afternoon refuge.'),
      headline('h2','Beyond the gate'),prose('A welcoming entrance connects the school to its neighbourhood.'),
      headline('h2','Field notes'),prose('Observe the space across a whole day before choosing where to plant.')
    ]
    await page.goto(root+'/#projects')
    await importDocument(page,'article')
    const editor=page.locator('dialog.studio-articles')
    const button=(name,scope=editor)=>scope.getByRole('button',{name,exact:true}).first()
    const outline=editor.getByRole('navigation',{name:'Article headings',exact:true})
    const row=name=>outline.getByRole('button',{name,exact:true})
    const blocks=editor.locator('.ab-block')
    const field=index=>blocks.nth(index).locator('.ab-field')
    await editor.getByLabel('Article file',{exact:true}).setInputFiles(projectInput(JSON.parse(articleFile(draft))))
    await editor.getByLabel('Headline',{exact:true}).waitFor()
    for(const label of ['Save .verso','Save draft']){
      const action=button(label,editor.locator('.wr-header-actions'))
      assert.equal(await action.getAttribute('title'),label)
      assert.equal(await action.locator('svg').isVisible(),true,'Meaningful visible save icon')
      assert.equal(await action.locator('span').isVisible(),false,'Compact shared titlebar, no duplicate text')
      const bounds=await action.boundingBox()
      assert.ok(bounds.width>=32&&bounds.width<=40&&bounds.height>=32)
    }

    // A populated authored article starts with its true heading outline.
    await outline.waitFor()
    assert.equal(await button('Outline',editor.locator('.wr-article-mode')).getAttribute('aria-pressed'),'true')
    assert.deepEqual(await outline.locator('button[data-heading]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.level,n.dataset.heading])),
      draft.blocks.filter(b=>b.kind==='h2'||b.kind==='h3').map(b=>[b.kind==='h2'?'2':'3',b.text]))
    await row('H3 West wall').click()
    assert.equal(await blocks.nth(11).getAttribute('data-active'),'true')
    assert.equal(await field(11).evaluate(el=>el===document.activeElement),true)
    await field(11).fill('West wall revised')
    await row('H3 West wall revised').waitFor()
    await row('H2 Following the sun').click()
    assert.equal(await field(7).evaluate(el=>el===document.activeElement),true)
    const search=editor.getByRole('searchbox',{name:'Search article headings',exact:true})
    await search.fill('west')
    assert.equal(await outline.locator('button[data-heading]').count(),1)
    await row('H3 West wall revised').click()
    await button('Clear heading search').click()
    await row('H2 Field notes').waitFor()
    const before=await blocks.count()
    await button('Add section',editor.locator('.wr-article-outline')).click()
    assert.equal(await blocks.count(),before+1)
    assert.equal(await blocks.last().getAttribute('data-kind'),'h2')
    await field(before).fill('New observations')
    await row('H2 New observations').waitFor()
    await button('Undo body edit').click()
    await button('Undo body edit').click()
    assert.equal(await blocks.count(),before)
    await button('Pages & blocks',editor.locator('.wr-article-mode')).click()
    await editor.getByRole('searchbox',{name:'Search blocks',exact:true}).fill('field notes')
    await editor.getByRole('navigation',{name:'Document outline',exact:true}).getByRole('button',{name:'Field notes',exact:true}).click()
    assert.equal(await blocks.nth(15).getAttribute('data-active'),'true')
    await editor.getByRole('searchbox',{name:'Search blocks',exact:true}).fill('')
    await button('Outline',editor.locator('.wr-article-mode')).click()
    await row('Opening').click()
    assert.equal(await editor.getByLabel('Headline',{exact:true}).evaluate(el=>el===document.activeElement),true)
    // Enter real editorial metadata and private planning notes in the UI.
    await editor.getByRole('tab',{name:'Details',exact:true}).click()
    const details=editor.locator('.wr-details')
    await details.getByLabel('Author credit',{exact:true}).fill('Amara Koffi')
    await details.getByLabel('Category',{exact:true}).fill('Architecture')
    await details.getByLabel('Editorial date',{exact:true}).fill('2026-05-17')
    await details.getByLabel('New tag',{exact:true}).fill('Courtyard')
    await details.getByRole('button',{name:'Add tag',exact:true}).click()
    await details.getByLabel('New tag',{exact:true}).fill('Schools')
    await details.getByLabel('New tag',{exact:true}).press('Enter')
    await details.getByRole('button',{name:'Remove tag Schools',exact:true}).click()
    await details.getByLabel('New tag',{exact:true}).fill('Learning')
    await details.getByRole('button',{name:'Add tag',exact:true}).click()
    const notes=editor.locator('.wr-project-notes')
    await notes.locator('summary').click()
    await notes.getByLabel('Project notes',{exact:true}).fill('Private field note: verify the afternoon shade.')
    assert.equal(await editor.locator('.wr-editorial-kicker').textContent(),'Architecture')
    assert.match(await editor.locator('.wr-editorial-byline').innerText(),/Amara Koffi/)
    assert.match(await editor.locator('.wr-editorial-byline time').innerText(),/17 May 2026/)
    await field(1).focus()
    const [saved]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles/')),
      button('Save draft').click()
    ])
    assert.ok(saved.ok())
    const stored=await saved.json()
    assert.equal(stored.blocks[11].text,'West wall revised')
    assert.equal(stored.blocks.length,draft.blocks.length)
    assert.equal(stored.blocks[0].src,photo.photo)
    assert.deepEqual(stored.editorial,{author:'Amara Koffi',category:'Architecture',date:'2026-05-17',tags:['Courtyard','Learning'],notes:'Private field note: verify the afternoon shade.'})
    const reopened=await (await page.request.get(root+'/api/articles/'+stored.id)).json()
    assert.deepEqual(reopened.editorial,stored.editorial)
    await editor.getByText('Draft saved on this installation.').waitFor()
    await editor.getByRole('tab',{name:'Details',exact:true}).click()
    await editor.locator('.ar-story').evaluate(el=>{el.scrollTop=0})
    const savedNotice=editor.locator('.ar-message button[aria-label="Dismiss"]')
    if(await savedNotice.count())await savedNotice.click()
    await page.evaluate(()=>document.fonts.ready)
    await page.mouse.move(1,1)
    await page.screenshot({path:out+'/article-details-'+theme+'.png',animations:'disabled',caret:'hide'})
    assert.equal(await blocks.count(),draft.blocks.length)
    await editor.getByRole('tab',{name:'Sharing',exact:true}).click()
    const sharing=editor.locator('.ar-feature .sv-fold')
    if(await sharing.getAttribute('open')===null)await sharing.locator('summary').click()
    await editor.locator('.ar-story').evaluate(el=>{el.scrollTop=0})
    const message=page.locator('.ar-message button[aria-label="Dismiss"]')
    if(await message.count())await message.click()
    await page.evaluate(()=>document.fonts.ready)
    const image=editor.locator('.ab-block[data-kind=image] figure img').first()
    await image.evaluate(async el=>el.decode())
    const geometry=await image.evaluate(el=>{
      const box=el.getBoundingClientRect(), style=getComputedStyle(el.closest('.ab-media'))
      return {display:box.width/box.height,natural:el.naturalWidth/el.naturalHeight,
        padding:parseFloat(style.paddingTop),border:parseFloat(style.borderTopWidth)}
    })
    assert.ok(Math.abs(geometry.display-geometry.natural)<.03,'Inactive article image keeps its natural aspect ratio')
    assert.equal(geometry.padding,0,'Inactive article image does not retain editor input-card padding')
    assert.equal(geometry.border,0,'Inactive article image does not retain editor input-card border')
    await page.mouse.move(1,1)
    await page.screenshot({path:out+'/article-'+theme+'.png',animations:'disabled',caret:'hide'})
    // The same authored courtyard article is a genuine desktop/tablet/phone
    // preview, not a screenshot or fictional site theme. Capture the actual
    // source image, with its rights-cleared data and visible article excerpt.
    await button('Preview').click()
    const web=editor.locator('dialog.wr-web')
    const article=web.locator('article')
    const framePhoto=web.getByRole('img',{name:draft.blocks[0].alt,exact:true})
    const widthGroup=web.getByRole('group',{name:'Preview width',exact:true})
    assert.deepEqual(await widthGroup.locator('button').evaluateAll(buttons=>buttons.map(b=>b.dataset.device)),['desktop','laptop','tablet','mobile'])
    for(const [view,width] of [['Desktop',1200],['Laptop',1024],['Tablet',768],['Mobile',390]]){
      await button(view,web).click()
      await web.getByLabel('Preview dimensions',{exact:true}).filter({hasText:new RegExp('^'+width+' × [0-9]+ px$')}).waitFor()
      assert.equal(await article.evaluate(el=>el.offsetWidth),width)
      assert.equal(await article.getAttribute('data-preview-device'),view.toLowerCase())
      assert.equal(await widthGroup.locator('[aria-pressed=true]').count(),1)
      assert.equal(await article.locator('h1').innerText(),draft.title)
      assert.equal(await article.locator('.wr-preview-excerpt').innerText(),draft.excerpt)
      assert.equal(await framePhoto.getAttribute('src'),photo.photo)
      await framePhoto.evaluate(el=>el.decode())
      const aligned=await framePhoto.evaluate(el=>{
        const image=el.getBoundingClientRect()
        const caption=el.closest('figure').querySelector('figcaption').getBoundingClientRect()
        const scale=Math.min(image.width/el.naturalWidth,image.height/el.naturalHeight)
        const paintedWidth=el.naturalWidth*scale
        return {imageLeft:image.x+(image.width-paintedWidth)/2,imageRight:image.x+(image.width+paintedWidth)/2,captionLeft:caption.left,captionRight:caption.right}
      })
      assert.ok(Math.abs(aligned.captionLeft-aligned.imageLeft)<=1,view+' caption begins at the actual image edge: '+JSON.stringify(aligned))
      assert.ok(Math.abs(aligned.captionRight-aligned.imageRight)<=1,view+' caption wraps to the actual image width: '+JSON.stringify(aligned))
      const reading=web.getByLabel('Estimated reading time',{exact:true})
      assert.match(await reading.innerText(),/^About [1-9][0-9]* min read$/)
      assert.equal(await article.getByText(/Destination:/).count(),0,'No destination or site identity was configured')
      if(view==='Mobile'){
        assert.equal(await article.evaluate(el=>el.offsetHeight),768)
        const ring=await article.evaluate(el=>{const s=getComputedStyle(el);return [s.borderTopColor,s.backgroundColor,s.borderTopWidth]})
        assert.notEqual(ring[0],ring[1])
        assert.equal(ring[2],'5px')
      }
      if(view==='Desktop'||view==='Mobile')await page.screenshot({path:out+'/'+(view==='Mobile'?'wrPhone-courtyard':'wrBlog-courtyard')+'-'+theme+'.png',animations:'disabled',caret:'hide'})
    }
    await page.setViewportSize({width:320,height:640})
    const deviceHits=await widthGroup.locator('button').evaluateAll(buttons=>buttons.map(b=>{
      const r=b.getBoundingClientRect()
      return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }))
    assert.deepEqual(deviceHits,[true,true,true,true])
    await page.setViewportSize({width:1480,height:960})
    assert.doesNotMatch(await web.innerText(),/Private field note/)
    await web.getByRole('button',{name:'Export HTML',exact:true}).click()
    const transfer=page.locator('.wr-transfer-dialog')
    await transfer.getByLabel('Include byline and date').check()
    assert.equal(await transfer.getByLabel('Author',{exact:true}).inputValue(),'Amara Koffi')
    assert.equal(await transfer.getByLabel('Date',{exact:true}).inputValue(),'2026-05-17')
    await transfer.getByRole('button',{name:'Cancel',exact:true}).click()
    await button('Back to editor',web).click()
    await web.waitFor({state:'hidden'})
    await image.click()
    await button('Replace photo').waitFor()
    assert.equal(await blocks.first().getAttribute('data-active'),'true')
    assert.ok(await editor.locator('.ab-block[data-kind=image] .ab-media .ab-meta').first().isVisible())
    await page.setViewportSize({width:390,height:844})
    // Phones retain the existing Pages drawer entry and all outline actions.
    await editor.locator('.wr-mobile [data-control=outline]').click()
    await outline.waitFor()
    assert.ok(await row('H3 West wall revised').isVisible())
    await row('H3 West wall revised').click()
    assert.equal(await blocks.nth(11).getAttribute('data-active'),'true')
    assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    // Exercise a real article-derived caption separately from the generic
    // design caption editor. The locally authored source is neither a
    // scheduling approval nor a remotely published article.
    await page.setViewportSize({width:1480,height:960})
    await button('Publish').click()
    await button('Social preview').click()
    assert.ok(await button('Back to writing').isVisible(),'Return to the source article is distinct from caption editing')
    assert.ok(await button('Edit caption').isVisible(),'Edit caption describes focusing the inspector')
    const caption=editor.locator('textarea[aria-label="Post text"]')
    await caption.waitFor({state:'attached'})
    const captionFold=editor.locator('.wr-social-caption .sv-fold').first()
    if(await captionFold.getAttribute('open')===null)await captionFold.locator('summary').click()
    assert.equal(await caption.inputValue(),draft.excerpt)
    const actual='Where do you sit when the sun is directly overhead?\n\nAt midday, a shaded seat offers a place to read and talk. In our latest field note, we follow the shade through a school day.\n\n#Architecture #Design'
    const composerWidth=(await caption.boundingBox()).width
    assert.ok(composerWidth>=370,'Caption composer should have useful writing width, got '+composerWidth)
    assert.equal(await editor.locator('#wr-tree .wr-page-link').count(),0,'One authoritative network selector, not a duplicate list')
    await caption.fill(actual)
    const context=editor.getByRole('region',{name:'Caption source',exact:true})
    assert.equal(await editor.locator('#wr-tree .wr-caption-source').count(),1)
    await context.getByText(draft.title,{exact:true}).waitFor()
    await context.getByText('Alt text added',{exact:true}).waitFor()
    const thumbnail=context.locator('img')
    await thumbnail.evaluate(el=>el.decode())
    const dimensions=await thumbnail.evaluate(el=>el.naturalWidth+' × '+el.naturalHeight+' px')
    await context.getByText(dimensions,{exact:true}).waitFor()
    const postImage=editor.locator('.sv-social .wr-social-card img')
    assert.equal(await postImage.getAttribute('src'),photo.photo)
    assert.equal(await postImage.getAttribute('alt'),draft.blocks[0].alt)
    assert.equal(await thumbnail.getAttribute('src'),photo.photo)
    assert.equal(await editor.locator('.sv-social .sv-social-copy').innerText(),actual)
    await editor.getByText('Local preview only · Attach separately when posting',{exact:true}).waitFor()
    const network=editor.getByLabel('Preview network',{exact:true})
    await network.selectOption('instagram')
    assert.equal(await caption.inputValue(),draft.excerpt)
    await network.selectOption('linkedin')
    assert.equal(await caption.inputValue(),actual)
    const devices=editor.getByRole('group',{name:'Preview device',exact:true})
    const social=editor.locator('.wr-social-view .sv-social')
    const profiles=[['desktop','Desktop preview',540],['laptop','Laptop preview',480],['tablet','Tablet preview',415],['mobile','Mobile preview',350]]
    assert.equal(await devices.getByRole('button').count(),4)
    const actualWidths=[]
    for(const [profile,name,width] of profiles){
      const control=devices.getByRole('button',{name,exact:true})
      await control.focus()
      await control.press('Space')
      assert.equal(await control.getAttribute('title'),name)
      assert.equal(await control.getAttribute('aria-pressed'),'true')
      assert.equal(await devices.locator('button[aria-pressed=true]').count(),1)
      assert.equal(await social.getAttribute('data-preview-device'),profile)
      const box=await social.boundingBox()
      actualWidths.push(box.width)
      assert.ok(Math.abs(box.width-width)<=2,name+' actual source preview width '+box.width)
      assert.equal(await caption.inputValue(),actual)
      assert.equal(await postImage.getAttribute('src'),photo.photo)
    }
    console.log(theme,'Article caption device widths',actualWidths)
    assert.equal(new Set(actualWidths).size,4)
    await devices.getByRole('button',{name:'Desktop preview',exact:true}).click()
    if(await captionFold.getAttribute('open')===null)await captionFold.locator('summary').click()
    const copyGroup=editor.locator('.wr-social-caption .sv-fold').last()
    if(await copyGroup.getAttribute('open')===null)await copyGroup.locator('summary').click()
    await button('Copy text').click()
    await editor.getByText('Post text copied.',{exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),actual)
    await editor.locator('#wr-properties').evaluate(el=>el.scrollTop=0)
    await page.evaluate(()=>document.fonts.ready)
    await page.mouse.move(1,1)
    await page.screenshot({path:out+'/wrCaption-article-'+theme+'.png',animations:'disabled',caret:'hide'})
    for(const width of [320,390]){
      await page.setViewportSize({width,height:844})
      for(const [profile,name] of profiles){
        const control=devices.getByRole('button',{name,exact:true})
        await control.scrollIntoViewIfNeeded()
        await control.click()
        assert.equal(await social.getAttribute('data-preview-device'),profile)
        assert.ok(await control.evaluate(el=>{
          const r=el.getBoundingClientRect()
          return r.width>=36&&r.height>=36&&r.left>=0&&r.right<=innerWidth+1&&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }))
        assert.ok(await social.evaluate(el=>el.getBoundingClientRect().width<=innerWidth&&el.scrollWidth<=el.clientWidth+2))
      }
      assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    const still=await (await page.request.get(root+'/api/articles/'+stored.id)).json()
    assert.equal(still.excerpt,draft.excerpt)
    assert.equal(still.revision,stored.revision)
    assert.deepEqual(still.editorial?.socialCaptions,stored.editorial?.socialCaptions,'Unsaved caption remains private until explicit article save')
    assert.equal(still.status,'draft')
    assert.deepEqual(issues,[])
    console.log(theme,'article headings, search, editable navigation, add section, undo, block navigator and mobile passed')
    await page.close()
  }
  // Verify the actual French labels, accent-insensitive search and phone
  // outline drawer, including blank-article navigation defaults.
  const fr=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,
    colorScheme:'dark',locale:'fr-FR',serviceWorkers:'block'})
  fr.setDefaultTimeout(12000)
  const issues=[]
  fr.on('pageerror',e=>issues.push(e.message))
  await fr.addInitScript(()=>localStorage.setItem('social-studio.account-language','fr'))
  await fr.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
  await fr.goto(root+'/#articles')
  await fr.getByRole('button',{name:'Nouvel article',exact:true}).first().click()
  const editor=fr.locator('dialog.studio-articles')
  await editor.getByLabel('Titre',{exact:true}).waitFor()
  const openOutline=()=>editor.locator('.wr-mobile [data-control=outline]').click()
  await openOutline()
  const mode=editor.locator('.wr-article-mode')
  assert.equal(await mode.getByRole('button',{name:'Pages et blocs',exact:true}).getAttribute('aria-pressed'),'true')
  await editor.getByRole('button',{name:'Fermer les articles',exact:true}).click()
  const draft=newArticle('UTC','fr','article')
  draft.title='Un jour au jardin'
  draft.blocks=[{...makeBlock('paragraph'),text:'Le soleil monte sur la cour.'},
    {...makeBlock('h2'),text:'Été au jardin'},{...makeBlock('paragraph'),text:'Les élèves parlent.'},
    {...makeBlock('h3'),text:'À l’ombre'}]
  await fr.setViewportSize({width:1480,height:960})
  await importDocument(fr,'article')
  await editor.locator('.ar-scroll[aria-busy=false] .ar-import').waitFor()
  await editor.getByLabel('Fichier de l’article',{exact:true}).setInputFiles(projectInput(JSON.parse(articleFile(draft))))
  await editor.getByLabel('Titre',{exact:true}).waitFor()
  await fr.setViewportSize({width:390,height:844})
  await openOutline()
  const outline=editor.getByRole('navigation',{name:'Titres de l’article',exact:true})
  await outline.waitFor()
  assert.equal(await mode.getByRole('button',{name:'Plan',exact:true}).getAttribute('aria-pressed'),'true')
  await editor.getByRole('searchbox',{name:'Rechercher les titres de l’article',exact:true}).fill('ete')
  assert.equal(await outline.locator('button[data-heading]').count(),1)
  await outline.getByRole('button',{name:'H2 Été au jardin',exact:true}).click()
  assert.equal(await editor.locator('.ab-block').nth(1).getAttribute('data-active'),'true')
  assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  assert.deepEqual(issues,[])
  await fr.close()
  console.log('French mobile: blank article remains in Pages et blocs; authored heading view, accent search and navigation passed')
}finally{await browser.close()}
