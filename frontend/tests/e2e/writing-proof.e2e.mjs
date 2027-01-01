import { documentProjects, importDocument } from '../helpers/writing-gallery.mjs'
import { newArticle, articleFile } from '../../src/features/articles/articlePlan.ts'
import { makeBlock } from '../../src/features/articles/articleText.ts'
import { projectInput } from '../helpers/native.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const theme of ['light', 'dark']) {
    const fr = theme === 'dark'
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(url + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
    const field = (name) => page.getByLabel(name, { exact: true })
    await page.goto(url + '/#articles')
    await button('New article').click()
    const title = fr ? 'Le dossier scolaire' : 'The school courtyard'
    await field('Headline').fill(title)
    const language = page.locator('summary[aria-label="Language"]')
    if (!(await field('Article language').isVisible())) await language.click()
    await field('Article language').selectOption(fr ? 'fr' : 'en')
    const first = field('Paragraph 1')
    const text = fr ? 'La famille ont le dossier.' : 'They has the form.'
    const fixed = fr ? 'La famille a le dossier.' : 'They have the form.'
    await first.fill(text)
    await first.press('End')
    await first.press('Enter')
    const second = field('Paragraph 2')
    await second.fill(fr ? 'La bibliothèquue est ouverte.' : 'A beautifull library is open.')
    await first.press('Home')
    await button('Review writing').click()
    const panel = page.locator('.wr-proof')
    await panel.locator('[data-issue=grammar]').first().waitFor()
    await panel.locator('[data-issue=spelling]').first().waitFor()
    const previous = button('Previous suggestion',panel)
    const next = button('Next suggestion',panel)
    assert.ok(await previous.isDisabled())
    const count = await panel.locator('[data-issue]').count()
    assert.ok(count>=2)
    assert.equal(await panel.locator('[data-issue][data-current=true]').count(),1)
    await next.click()
    await panel.locator('[data-issue]').nth(1).filter({has:button('Show passage')}).waitFor()
    assert.equal(await panel.locator('[data-issue]').nth(1).getAttribute('data-current'),'true')
    assert.equal(await first.innerText(),text)
    const original = await panel.locator('[data-current=true] del').textContent()
    await button('Show passage',panel.locator('[data-current=true]')).click()
    assert.equal(await page.evaluate(()=>getSelection()?.toString()),original)
    assert.equal(await first.innerText(),text)
    await previous.click()
    assert.ok(await previous.isDisabled())
    await page.screenshot({ path: out + '/wrProof-short-' + theme + '.png', animations: 'disabled' })
    await button('Ignore', panel.locator('[data-issue=spelling]').first()).click()
    assert.equal(await first.innerText(), text)
    await button('Accept', panel.locator('[data-issue=grammar]').first()).click()
    assert.equal(await first.innerText(), fixed)
    assert.ok(
      await first.evaluate(
        (el) => el === document.activeElement && el.contains(getSelection().anchorNode),
      ),
    )
    await button('Undo body edit').click()
    assert.equal(await first.innerText(), text)
    await button('Redo body edit').click()
    assert.equal(await first.innerText(), fixed)
    await button('Save draft').click()
    await page.getByText(/Draft saved/).waitFor()
    await page.reload()
    await (await documentProjects(page, 'article')).filter({ hasText: title }).first().click()
    await first.waitFor()
    assert.equal(await first.innerText(), fixed)
    assert.equal(await field('Article language').inputValue(), fr ? 'fr' : 'en')
    assert.deepEqual(errors, [])
    console.log(theme, 'proof and persistence')
    await page.close()
  }
  // Use a real editable architectural feature article, not an HTML mockup or
  // a synthetic correction panel. The existing in-app starter carries its
  // own approved artwork/license. Preserve short English/French tests above.
  const folder=new URL('../../../assets/builtin/starters/posters/showcase-the-art-of-making-shade/',import.meta.url)
  const pack=JSON.parse(await readFile(new URL('manifest.json',folder),'utf8'))
  assert.match(pack.license,/editable in-app copy/)
  const sample=JSON.parse(await readFile(new URL('project.json',folder),'utf8'))
  const photograph=sample.pages[0].layers.find(l=>l.kind==='image'&&l.photo)
  assert.ok(photograph?.photo)
  for(const theme of ['light','dark']){
    const page=await browser.newPage({colorScheme:theme,viewport:{width:1480,height:960},deviceScaleFactor:2,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort())
    const draft=newArticle('UTC','en','article')
    draft.title='The art of making shade'
    draft.excerpt='What can a school courtyard teach us about living with the heat?'
    const prose=text=>({...makeBlock('paragraph'),text,font:'serif',size:20,leading:140})
    const heading=(kind,text)=>({...makeBlock(kind),text,font:'serif'})
    draft.blocks=[
      prose('Each family need a shaded place to rest. Two girls turn the low branch into a bookshelf. A teacher rests a bicycle against the trunk and joins the circle.'),
      prose('From the street, the school looks like a single wall. Walk through the gate and the building opens up. The lenght of a short strip of paving is enough for two children to walk side by side.'),
      heading('h2','The courtyard'),
      prose('At the far end, the roof reaches the last classroom. Under it, a long bench catches the afternoon breeze. No one had to put up a sign in order to tell the children where to sit.'),
      {...makeBlock('image'),src:photograph.photo,alt:'The western arcade at midday',caption:'A sunlit school courtyard.',placement:'wide'},
      heading('h2','A place to gather'),prose('A garden invites the school community to gather outside.'),
      heading('h2','Following the sun'),prose('The pattern of light changes with the hour.'),
      heading('h3','East wall'),prose('The morning light reaches the eastern wall.'),
      heading('h3','West wall'),prose('The western side becomes a useful afternoon refuge.'),
      heading('h2','Beyond the gate'),prose('A welcoming entrance connects the school to its neighbourhood.'),
      heading('h2','Field notes'),prose('Observe the space across a whole day before choosing where to plant.')
    ]
    await page.goto(url+'/#projects')
    await importDocument(page,'article')
    const editor=page.locator('dialog.studio-articles')
    await editor.getByLabel('Article file',{exact:true}).setInputFiles(projectInput(JSON.parse(articleFile(draft))))
    await editor.getByLabel('Headline',{exact:true}).waitFor()
    const blocks=editor.locator('.ab-block')
    const field=index=>blocks.nth(index).locator('.ab-field')
    const [saved]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles/')),
      editor.getByRole('button',{name:'Save draft',exact:true}).click()
    ])
    assert.ok(saved.ok())
    const stored=await saved.json()
    assert.equal(stored.blocks[4].src,photograph.photo)
    assert.equal(stored.blocks.length,draft.blocks.length)
    await editor.getByText('Draft saved on this installation.').waitFor()
    const documentActions=editor.locator('details.wr-document-actions, .wr-document-actions details').first()
    await documentActions.waitFor()
    assert.equal(await documentActions.evaluate(el=>el.open),false,'Dangerous and document-level actions should not crowd Review or Content')
    const duplicate=editor.getByRole('button',{name:'Duplicate as draft',exact:true,includeHidden:true})
    assert.equal(await duplicate.isVisible(),false)
    await documentActions.locator('summary').click()
    assert.equal(await duplicate.isVisible(),true)
    assert.equal(await editor.getByRole('button',{name:'Delete draft',exact:true}).isVisible(),true)
    await documentActions.locator('summary').click()

    const notice=editor.locator('.ar-message button[aria-label="Dismiss"]')
    if(await notice.count())await notice.click()
    await field(0).focus()
    await editor.getByRole('button',{name:'Review writing',exact:true}).click()
    const panel=editor.locator('.wr-proof')
    const grammar=panel.locator('[data-issue=grammar]').filter({has:page.locator('del',{hasText:'need'})})
    const spelling=panel.locator('[data-issue=spelling]').filter({has:page.locator('del',{hasText:'lenght'})})
    const style=panel.locator('[data-issue=style]').filter({has:page.locator('del',{hasText:'in order to'})})
    await grammar.waitFor()
    await spelling.waitFor()
    await style.waitFor()
    assert.equal(await grammar.locator('ins').innerText(),'needs')
    assert.equal(await style.locator('ins').innerText(),'to')
    assert.equal(await editor.getByRole('navigation',{name:'Article headings',exact:true}).locator('[data-heading]').count(),7)
    await editor.locator('.ar-story').evaluate(el=>{el.scrollTop=0})
    await page.evaluate(()=>document.fonts.ready)
    await editor.locator('.ab-block[data-kind=image] figure img').first().evaluate(el=>el.decode())
    await page.mouse.move(1,1)
    await page.screenshot({path:out+'/wrProof-'+theme+'.png',animations:'disabled',caret:'hide'})
    // Accept an actual optional style suggestion; change only its range.
    const original=draft.blocks[3].text
    await style.getByRole('button',{name:'Accept',exact:true}).click()
    assert.equal(await field(3).innerText(),original.replace('in order to','to'))
    await editor.getByRole('button',{name:'Undo body edit',exact:true}).click()
    assert.equal(await field(3).innerText(),original)
    // Real comments attach to a stable block, not a transient screen index.
    await editor.getByRole('button',{name:'Comments',exact:true}).click()
    const passage=editor.getByLabel('Comment passage',{exact:true})
    await passage.selectOption(stored.blocks[3].id)
    await editor.getByLabel('Comment',{exact:true}).fill('Private comment: check the claim about shade.')
    await editor.getByRole('button',{name:'Add comment',exact:true}).click()
    const card=editor.locator('.wr-comment').filter({hasText:'Private comment: check the claim about shade.'})
    await card.waitFor()
    await card.getByRole('button',{name:'Show passage',exact:true}).click()
    assert.ok(await field(3).evaluate(el=>el===document.activeElement))
    await card.getByRole('button',{name:'Resolve',exact:true}).click()
    assert.equal(await card.getAttribute('data-state'),'resolved')
    await card.getByRole('button',{name:'Reopen',exact:true}).click()
    assert.equal(await card.getAttribute('data-state'),'open')
    await page.screenshot({path:out+'/wrComments-'+theme+'.png',animations:'disabled',caret:'hide'})
    await page.setViewportSize({width:390,height:844})
    if(!await card.isVisible())await editor.locator('.wr-mobile [data-control=properties]').click()
    await card.getByRole('button',{name:'Resolve',exact:true}).scrollIntoViewIfNeeded()
    assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await card.getByRole('button',{name:'Resolve',exact:true}).evaluate(el=>{
      const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }))
    await page.screenshot({path:out+'/wrComments-mobile-'+theme+'.png',animations:'disabled',caret:'hide'})
    await page.setViewportSize({width:1480,height:960})
    const [savedComment]=await Promise.all([
      page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/articles/')),
      editor.getByRole('button',{name:'Save draft',exact:true}).click(),
    ])
    assert.ok(savedComment.ok())
    const reopened=await (await page.request.get(url+'/api/articles/'+stored.id)).json()
    assert.equal(reopened.editorial.comments.length,1)
    assert.equal(reopened.editorial.comments[0].blockId,stored.blocks[3].id)
    assert.equal(reopened.editorial.comments[0].text,'Private comment: check the claim about shade.')
    await card.getByRole('button',{name:'Show passage',exact:true}).click()
    await editor.getByRole('button',{name:'Remove block 4',exact:true}).click()
    await editor.getByRole('button',{name:'Remove',exact:true}).click()
    await card.getByText('Original passage removed',{exact:true}).waitFor()
    assert.equal(await card.getByRole('button',{name:'Show passage',exact:true}).count(),0)
    await editor.getByRole('button',{name:'Undo body edit',exact:true}).click()
    await card.getByRole('button',{name:'Show passage',exact:true}).waitFor()
    await editor.getByRole('button',{name:'Suggestions',exact:true}).click()
    await editor.locator('.wr-proof').waitFor()
    assert.deepEqual(errors,[])
    console.log(theme,'real multi-heading article, grammar, spelling, optional clarity and undo')
    await page.close()
  }
} finally {
  await browser.close()
}
