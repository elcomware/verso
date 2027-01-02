import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {seedDesign} from '../helpers/bundled-design.mjs'
import {loadComposition} from '../helpers/composition.mjs'

const root='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,locale:'en-GB',hasTouch:true,serviceWorkers:'block'})
    page.setDefaultTimeout(12000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).origin===root?r.continue():r.abort())
    // An actual bundled editable design without an applied brand.
    await page.goto(root+'/#create')
    const btn=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
    await btn('Official projects').click()
    await page.locator('.official [data-starter="official:showcase-coastal-forms"] .sh-open').click()
    const [response]=await Promise.all([page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/projects/')),btn('Use starter').click()])
    const {id}=await response.json()
    const read=async pid=>(await page.request.get(root+'/api/projects/'+pid)).json()
    let original=await read(id)
    const gallery=page.getByRole('dialog',{name:'Text styles',exact:true})
    const assertPairContrast=async()=>{
      const pair=btn('Insert brand pairing',gallery)
      await pair.waitFor()
      const result=await pair.evaluate(el=>{
        const hex=value=>{
          const c=document.createElement('canvas');c.width=c.height=1
          const ctx=c.getContext('2d');ctx.fillStyle=value;ctx.fillRect(0,0,1,1)
          return [...ctx.getImageData(0,0,1,1).data]
        }
        const l=rgb=>rgb.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
          .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0)
        const base=getComputedStyle(el),bg=l(hex(base.backgroundColor))
        return [...el.children].map(child=>{
          const fg=getComputedStyle(child).color,ink=l(hex(fg))
          return {text:child.textContent,fg,expected:base.color,ratio:(Math.max(bg,ink)+.05)/(Math.min(bg,ink)+.05)}
        })
      })
      assert.equal(result.length,3)
      for(const row of result){
        assert.equal(row.fg,row.expected,'Pairing label must use actual brand foreground: '+JSON.stringify(row))
        assert.ok(row.ratio>=4.5,'Pairing sample text contrast: '+JSON.stringify(row))
      }
    }
    const open=async()=>{
      await page.locator('.pe-board canvas').first().waitFor()
      await page.locator('.sv-tools').getByTitle('Text styles',{exact:true}).first().click()
      await gallery.waitFor()
    }
    const openDocument=async(doc)=>{
      await page.goto(root+'/#projects')
      const rows=page.locator('.ws-open').filter({has:page.getByText(doc.name,{exact:true})})
      const loaded=page.waitForResponse(r=>r.url()===root+'/api/projects/'+doc.id&&r.request().method()==='GET'&&r.ok())
      await rows.first().click()
      await loaded
      await page.locator('.pe-board canvas').first().waitFor()
      console.log('Explicitly selected project',doc.id,doc.name)
    }
    const save=async(pid,check)=>{
      await page.keyboard.press('Control+s')
      const end=Date.now()+12000
      do{const p=await read(pid);if(check(p.pages[0]))return p.pages[0];await page.waitForTimeout(100)}while(Date.now()<end)
      assert.fail('Expected saved text edit')
    }
    const edit=async text=>{
      const direct=page.locator('.pe-board .direct-copy')
      await direct.waitFor()
      await page.keyboard.press('Control+a')
      await page.keyboard.insertText(text)
      await page.keyboard.press('Control+Enter')
      await direct.waitFor({state:'detached'})
    }
    await open()
    await btn('Text box',gallery).waitFor()
    assert.equal(await gallery.getByText('Brand styles',{exact:true}).count(),0,'Do not claim an unapplied brand')
    assert.equal(await btn('Insert brand pairing',gallery).count(),0)
    for(const label of ['Headline','Subheading','Paragraph','Overline','Editorial','Signature'])assert.ok(await btn(label,gallery).isVisible())
    await gallery.getByRole('searchbox',{name:'Search text styles'}).fill('paragraph')
    assert.ok(await btn('Paragraph',gallery).isVisible())
    assert.equal(await btn('Headline',gallery).count(),0)
    await gallery.getByRole('searchbox',{name:'Search text styles'}).fill('')
    await page.screenshot({path:out+'/text-gallery-'+theme+'.png',animations:'disabled'})
    await btn('Text box',gallery).click()
    await edit('An editable text box')
    const plain=await save(id,p=>p.layers.at(-1)?.en==='An editable text box')
    assert.equal(plain.layers.length,original.pages[0].layers.length+1)
    assert.equal(plain.layers.at(-1).libraryItem,undefined)
    // Insertion and the subsequent inline text edit are separate undo steps.
    const undo=page.getByTitle('Undo',{exact:true}).first()
    await undo.click()
    const inserted=await save(id,p=>p.layers.at(-1)?.en==='Your text here')
    assert.equal(inserted.layers.length,original.pages[0].layers.length+1)
    assert.equal(inserted.layers.at(-1).id,plain.layers.at(-1).id)
    assert.deepEqual(inserted.layers.slice(0,-1),original.pages[0].layers)
    await undo.click()
    const restored=await save(id,p=>p.layers.length===original.pages[0].layers.length)
    assert.deepEqual(restored.layers,original.pages[0].layers)
    // Genuine existing bundled Maison Ora project carries the brand definition.
    const branded=await seedDesign(page,root,'coast')
    original=await read(branded.id)
    assert.ok(original.pages[0].brand?.name)
    const brand=original.pages[0].brand
    await openDocument(branded)
    await open()
    await gallery.getByText('Brand styles',{exact:true}).waitFor()
    await gallery.getByText(brand.name,{exact:true}).waitFor()
    await btn('Insert brand pairing',gallery).waitFor()
    await assertPairContrast()
    await page.screenshot({path:out+'/text-gallery-brand-'+theme+'.png',animations:'disabled'})
    await btn('Brand heading',gallery).click()
    await edit('A branded heading')
    const heading=await save(branded.id,p=>p.layers.at(-1)?.en==='A branded heading')
    assert.equal(heading.layers.at(-1).face,brand.heading??brand.font)
    assert.equal(heading.layers.at(-1).libraryItem,'preset.text.headline')
    assert.deepEqual(heading.brand,brand)
    // The same real shelf must fit and stay actionable at phone size.
    await page.setViewportSize({width:390,height:844})
    await page.locator('.sv-tools').getByTitle('More',{exact:true}).first().click()
    await btn('Text styles',page.getByRole('dialog')).click()
    await gallery.waitFor()
    assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1))
    await btn('Brand body text',gallery).scrollIntoViewIfNeeded()
    assert.ok((await btn('Brand body text',gallery).boundingBox()).height>=44)
    await page.screenshot({path:out+'/text-gallery-phone-'+theme+'.png',animations:'disabled'})
    await btn('Brand body text',gallery).click()
    await edit('A branded body')
    const body=await save(branded.id,p=>p.layers.at(-1)?.en==='A branded body')
    assert.equal(body.layers.at(-1).face,brand.font)
    assert.equal(body.layers.at(-1).libraryItem,'preset.text.paragraph')
    assert.deepEqual(body.brand,brand)
    // Use an existing rights-reviewed production pack recipe with deliberately
    // distinct real heading and body fonts; no fabricated brand identity.
    await page.setViewportSize({width:1480,height:960})
    await loadComposition(page,root)
    const distinct=await page.evaluate(()=>{
      const pack=art.packs.find(p=>p.name==='Field report')
      return JSON.parse(JSON.stringify(art.packProject(pack,'Square post')))
    })
    assert.ok(distinct.pages[0].brand?.heading)
    assert.notEqual(distinct.pages[0].brand.heading,distinct.pages[0].brand.font)
    // Synthetic typography customization on this independent test project;
    // never alter the installed starter or its authored content/rights.
    distinct.pages[0].brand.labelStyle={face:'Mono',bold:true}
    assert.ok((await page.request.put(root+'/api/projects/'+distinct.id,{data:distinct})).ok())
    const baseline=await read(distinct.id)
    const source=baseline.pages[0], kit=source.brand
    // Refresh the project list, then choose the exact fixture rather than
    // assuming a newer draft replaces the tab's remembered selection.
    await page.reload()
    await openDocument(distinct)
    await open()
    await gallery.getByText(kit.name,{exact:true}).waitFor()
    await btn('Brand label',gallery).waitFor()
    await btn('Brand label',gallery).click()
    await edit('An editable campaign label')
    const label=await save(distinct.id,p=>p.layers.at(-1)?.en==='An editable campaign label')
    assert.equal(label.layers.at(-1).face,'Mono')
    assert.equal(label.layers.at(-1).bold,true)
    assert.deepEqual(label.layers.slice(0,-1),source.layers)
    await undo.click()
    await save(distinct.id,p=>p.layers.at(-1)?.en==='FIELD NOTES   /   01')
    await undo.click()
    await save(distinct.id,p=>p.layers.length===source.layers.length)
    await open()
    const pairing=btn('Insert brand pairing',gallery)
    await pairing.waitFor()
    await gallery.getByRole('searchbox',{name:'Search text styles'}).fill('pairing')
    assert.ok(await pairing.isVisible())
    assert.equal(await btn('Headline',gallery).count(),0)
    await gallery.getByRole('searchbox',{name:'Search text styles'}).fill('')
    await assertPairContrast()
    await page.screenshot({path:out+'/text-gallery-pairing-'+theme+'.png',animations:'disabled'})
    const checkPair=async()=>{
      const inserted=await save(distinct.id,p=>p.layers.length===source.layers.length+2)
      const [head,kicker]=inserted.layers.slice(-2)
      assert.equal(head.kind,'text');assert.equal(kicker.kind,'text')
      assert.equal(head.face,kit.heading);assert.equal(kicker.face,kit.labelStyle.face);assert.equal(kicker.bold,kit.labelStyle.bold)
      assert.equal(head.libraryItem,'preset.text.headline');assert.equal(kicker.libraryItem,'preset.text.kicker')
      assert.equal(head.en,'A clear idea');assert.equal(kicker.en,'FIELD NOTES   /   01')
      assert.ok(head.folderId&&head.folderId===kicker.folderId)
      assert.ok(head.y+head.h<kicker.y&&kicker.y+kicker.h<=1)
      assert.deepEqual(inserted.layers.slice(0,-2),source.layers)
      assert.deepEqual(inserted.brand,kit)
      return inserted
    }
    await pairing.click()
    const paired=await checkPair()
    await undo.click()
    const undone=await save(distinct.id,p=>p.layers.length===source.layers.length)
    assert.deepEqual(undone.layers,source.layers)
    await page.getByTitle('Redo',{exact:true}).first().click()
    const redone=await checkPair()
    assert.deepEqual(redone.layers,paired.layers)
    await undo.click()
    await save(distinct.id,p=>p.layers.length===source.layers.length)
    await page.setViewportSize({width:390,height:844})
    await page.locator('.sv-tools').getByTitle('More',{exact:true}).first().click()
    await btn('Text styles',page.getByRole('dialog')).click()
    await pairing.scrollIntoViewIfNeeded()
    assert.ok((await pairing.boundingBox()).height>=44)
    assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.screenshot({path:out+'/text-gallery-pairing-phone-'+theme+'.png',animations:'disabled'})
    await pairing.click()
    await checkPair()
    await undo.click()
    assert.deepEqual((await save(distinct.id,p=>p.layers.length===source.layers.length)).layers,source.layers)
    assert.deepEqual(errors,[])
    await page.close()
    console.log(theme,'real plain and brand text additions, search, undo, phone')
  }
}finally{await browser.close()}
