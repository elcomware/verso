import assert from 'node:assert/strict'

// A button can fit while its caption is ellipsised. Check both and hit-test
// the two commands sharing the final cell.
export async function checkDesignPhoneRibbon(page, fr=false) {
  const viewport=page.viewportSize()
  const ribbon=page.locator('.sv-tools .sv-ribbon')
  const captions=fr
    ? ['Texte','Formes','Éléments','Grilles','Média','Dessiner','Calques','Styles','Plus']
    : ['Text','Shapes','Elements','Layouts','Media','Draw','Layers','Styles','More']
  for(const width of [320,360,390,430]){
    await page.setViewportSize({width,height:width===320?640:844})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    })
    const visible=ribbon.locator('button:visible')
    assert.deepEqual(await ribbon.locator('.sv-band button:visible').allInnerTexts(),captions)
    assert.equal(await visible.count(),11)
    const failures=await visible.evaluateAll(buttons=>buttons.flatMap(button=>{
      const {left,right,top,bottom,width,height}=button.getBoundingClientRect()
      const hit=document.elementFromPoint(left+width/2,top+height/2)
      const label=button.querySelector('.sv-mini-name')
      return left<0||top<0||right>innerWidth||bottom>innerHeight||!button.contains(hit)||
        height<42||width<(label?44:30)||(label&&(label.scrollWidth>label.clientWidth+1||label.scrollHeight>label.clientHeight+1))
        ? [button.title] : []
    }))
    assert.deepEqual(failures,[],'Clipped or covered design tools at '+width)
  }
  await ribbon.locator('.sv-fold').tap()
  await ribbon.locator('.sv-band').waitFor({state:'hidden'})
  await ribbon.locator('.sv-fold').tap()
  await ribbon.locator('.ss-command-find').tap()
  const find=page.getByRole('dialog',{name:fr?'Rechercher un outil':'Find a tool',exact:true})
  await find.waitFor()
  await page.keyboard.press('Escape')
  await find.waitFor({state:'hidden'})
  await page.setViewportSize(viewport)
}
