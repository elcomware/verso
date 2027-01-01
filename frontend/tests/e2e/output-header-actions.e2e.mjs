// The shared icon buttons must exercise the real owner-specific preview and
// export routes, not merely render the correct CSS. No actual export/send.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { createProject } from '../../src/features/projects/model.ts'

const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/output-header-actions'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
try {
  for(const fr of [false,true]){
    const page=await browser.newPage({viewport:{width:1480,height:960},serviceWorkers:'block',
      locale:fr?'fr-FR':'en-GB',colorScheme:'light'})
    page.setDefaultTimeout(15000)
    const errors=[],outside=[],mutations=[],downloads=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('download',d=>downloads.push(d.suggestedFilename()))
    await page.route('**/*',route=>{
      const req=route.request(), url=req.url()
      if(url.startsWith(base+'/')){
        if(!['GET','HEAD'].includes(req.method())&&/\/api\/(deliveries|channels|media\/generation)/.test(url))
          mutations.push(req.method()+' '+url)
        return route.continue()
      }
      if(/^(data|blob):/.test(url))return route.continue()
      outside.push(url)
      return route.abort()
    })
    if(fr)await page.addInitScript(()=>localStorage.setItem('social-studio.account-language','fr'))
    const project={...createProject(),contentType:'poster',locale:fr?'fr':'en',
      name:fr?'Vérification des sorties':'Output route verification'}
    const stored=await page.request.put(base+'/api/projects/'+project.id,{data:project})
    assert.ok(stored.ok(),await stored.text())
    const deliveries=await (await page.request.get(base+'/api/deliveries')).json()
    await page.goto(base+'/#projects')
    await page.locator('.ws-project .ws-designs .ws-open').filter({hasText:project.name}).click()
    const head=page.locator('.pe-head')
    const dock=page.locator('.sv-stage:visible')
    const label=(english,french)=>fr?french:english
    const btn=(root,name)=>root.getByRole('button',{name,exact:true})
    const waitMode=async mode=>{
      await dock.locator('[data-stage="'+mode+'"][aria-current=step]').waitFor()
      await head.waitFor()
    }
    async function proof(canvas) {
      await canvas.waitFor({state:'visible'})
      // Default unpainted canvas is 300×150. Verify an actual rendered surface
      // with nontransparent sample pixels, not just a modal/empty placeholder.
      await page.waitForFunction(el=>{
        if(!el?.width||!el?.height||el.width===300&&el.height===150)return false
        try {
          const small=document.createElement('canvas');small.width=8;small.height=8
          const ctx=small.getContext('2d');ctx.drawImage(el,0,0,8,8)
          const bytes=ctx.getImageData(0,0,8,8).data
          return Array.from(bytes).some((v,i)=>i%4===3&&v>0)
        }catch{return false}
      },await canvas.elementHandle())
    }
    for(const theme of ['light','dark']){
      await page.emulateMedia({colorScheme:theme})
      await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme)
      for(const mode of ['design','write','video','publish']){
        await dock.locator('[data-stage="'+mode+'"]').click()
        await waitMode(mode)
        if(mode==='publish')await page.getByLabel(label('Post format','Format de publication'),{exact:true}).selectOption('page')
        const projects=btn(head,label('My projects','Mes projets'))
        assert.equal(await projects.count(),1)
        assert.equal(await projects.innerText(),'','Editor project navigation is icon-only with an accessible name')
        assert.equal(await projects.getAttribute('title'),label('My projects','Mes projets'))
        assert.ok(await projects.locator('svg').count() >= 1)
        const brand=btn(head,label('Return to workspace','Retour à l’espace de travail'))
        assert.equal(await brand.count(),1)
        assert.equal(await brand.innerText(),'','All four editing workspaces use only the Verso mark, not the wordmark')
        assert.equal(await brand.locator('img').count(),1)

        const preview=btn(head,label('Preview','Aperçu'))
        const output=btn(head,label('Export','Exporter'))
        assert.equal(await preview.count(),1)
        assert.equal(await output.count(),1)
        assert.equal(await head.locator('.sv-output-action').count(),2)
        const chrome=await head.locator('button:is(.sv-theme-button,.pe-notes-launch,.sv-output-action):visible').evaluateAll(nodes=>nodes.map(el=>{
          const r=el.getBoundingClientRect(),svg=el.querySelector('svg'),s=getComputedStyle(el)
          return {name:el.getAttribute('aria-label'),width:r.width,height:r.height,stroke:getComputedStyle(svg).strokeWidth,icon:svg.getBoundingClientRect().width,
            bg:s.backgroundColor,border:s.borderRadius}
        }))
        assert.ok(chrome.length>=3&&chrome.every(c=>c.width===chrome[0].width&&c.height===chrome[0].height&&c.stroke===chrome[0].stroke&&c.icon===chrome[0].icon&&c.bg===chrome[0].bg&&c.border===chrome[0].border),'Common aligned header icon geometry and treatments: '+JSON.stringify(chrome))
        if((await page.viewportSize()).width>=941)assert.ok(await head.locator('.sv-output-divider').isVisible())
        const distances=await head.evaluate(h=>{
          const buttons=[...h.querySelectorAll('button:is(.sv-theme-button,.pe-notes-launch,.sv-output-action)')].filter(b=>b.getBoundingClientRect().width>0)
          const rs=buttons.map(b=>b.getBoundingClientRect()), right=h.getBoundingClientRect().right
          return {gaps:rs.slice(1).map((r,i)=>r.left-rs[i].right),edge:right-rs.at(-1).right}
        })
        assert.ok(distances.gaps.every(g=>g<=10.5&&g>=0)&&distances.edge<=9,'Consistent compact header command spacing: '+JSON.stringify(distances))

        assert.equal(await page.getByRole('button',{name:label('Preview','Aperçu'),exact:true}).count(),1,'No duplicate preview command')
        assert.equal(await page.getByRole('button',{name:label('Export','Exporter'),exact:true}).count(),1,'No duplicate export command')
        await preview.click()
        if(mode==='design'){
          const dialog=page.getByRole('dialog',{name:label('Preview','Aperçu'),exact:true})
          await proof(dialog.locator('.cv-paper canvas'))
          await dialog.locator('.cv-dismiss').click()
          await dialog.waitFor({state:'hidden'})
        }else if(mode==='write'){
          const dialog=page.getByRole('dialog',{name:label('Design preview','Aperçu du visuel'),exact:true})
          await proof(dialog.locator('.sv-proof canvas'))
          await btn(dialog,'Close').click()
          await dialog.waitFor({state:'hidden'})
        }else if(mode==='video'){
          const cinema=page.locator('.pm-root[data-playback=true]')
          await cinema.locator('.vm-playback').waitFor()
          await proof(cinema.locator('.pm-screen canvas').first())
          await btn(cinema,label('Back to editor','Retour à l’éditeur')).click()
          await cinema.waitFor({state:'hidden'})
        }else{
          const dialog=page.locator('dialog.pe-popup[open]').filter({has:page.locator('.sv-social')})
          await proof(dialog.locator('canvas[data-painted=true]'))
          await btn(dialog,'Close').click()
          await dialog.waitFor({state:'hidden'})
        }
        await waitMode(mode)
        await output.click()
        if(mode==='video'){
          const dialog=page.locator('dialog.export-design.export-video[open]')
          await dialog.getByLabel(label('Resolution','Résolution'),{exact:true}).waitFor()
          await dialog.getByLabel(label('Frame rate','Cadence'),{exact:true}).waitFor()
          await dialog.getByTitle('Close export',{exact:true}).click()
          await dialog.waitFor({state:'hidden'})
        }else{
          const dialog=page.locator('dialog.poster-output[open]')
          await dialog.locator('.po-proof img').waitFor()
          // The poster sheet uses an implicit wrapping label; its accessible
          // name can include option text. Locate the actual labelled select
          // and assert its genuine formats instead of a brittle exact string.
          const formats=dialog.locator('label.po-field').filter({hasText:new RegExp('^'+label('File format','Format du fichier'))}).locator('select')
          await formats.waitFor({state:'visible'})
          assert.ok((await formats.locator('option').evaluateAll(options=>options.map(o=>o.value))).includes('png'))
          assert.equal(await formats.inputValue(),'png')
          await dialog.getByTitle(label('Close export','Fermer'),{exact:true}).click()
          await dialog.waitFor({state:'hidden'})
        }
        await waitMode(mode)
        console.log(fr?'fr':'en',theme,mode,'real header preview and export opened and closed')
      }
    }
    const after=await (await page.request.get(base+'/api/deliveries')).json()
    assert.deepEqual(after,deliveries)
    assert.deepEqual(mutations,[])
    assert.deepEqual(downloads,[])
    assert.deepEqual(outside,[])
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
