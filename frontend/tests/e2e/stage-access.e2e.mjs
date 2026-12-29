// EW-080. Verify keyboard operation, accessible names, magnified document text
// and recovery at small CSS widths. This is not a screen-reader or phone result.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1280,height:840},deviceScaleFactor:2,hasTouch:true})
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const nav=page.locator('.sv-modes')
const stage=id=>nav.locator('[data-stage="'+id+'"]')
const titles=['write','design','video','publish']
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
const focused=async el=>assert.equal(await el.evaluate(b=>document.activeElement===b),true)
page.setDefaultTimeout(9500)
try {
  await page.goto(base+'/#create')
  await page.getByRole('button',{name:'Blank post',exact:true}).press('Enter')
  await nav.waitFor()
  const headline=page.getByRole('textbox',{name:'Headline',exact:true})
  const text='Les étapes d’une publication accessible'
  await headline.fill(text)
  await page.getByRole('textbox',{name:'Supporting text',exact:true}).fill('Suivre le projet, choisir une date et relire la légende. '.repeat(8))
  // Text-only zoom. Keep the paper fixed to check that paragraphs reflow.
  await page.addStyleTag({content:'.sv-field .sv-copy {font-size:34px!important} .sv-field[data-field=title] .sv-copy {font-size:56px!important}'})
  let checked=0
  for(const mode of titles) {
    await stage(mode).press('Enter')
    await nav.locator('[data-stage="'+mode+'"][aria-current="step"]').waitFor()
    assert.equal(await nav.locator('[aria-current="step"]').count(),1)
    assert.equal(await nav.getByRole('button').count(),4)
    await stage('write').focus()
    for (const [n,id] of titles.entries()) {
      if (n) await page.keyboard.press('Tab')
      await focused(stage(id))
    }
    await page.keyboard.press('Shift+Tab')
    await focused(stage('video'))
    for(const [width,height] of [[1280,840],[640,420],[360,806],[320,568]]) {
      await page.setViewportSize({width,height})
      await settle()
      const check=await page.evaluate(()=>{
        const issues=[]
        for(const el of document.querySelectorAll('.sv-stage button, .sv-ribbon button, .sv-copy')) {
          const r=el.getBoundingClientRect()
          if (!r.width||!r.height)continue
          const name=(el.getAttribute('aria-label')||el.textContent||'').trim()
          if (!name)issues.push(['unnamed',el.outerHTML.slice(0,95)])
          if (el.matches('.sv-copy')&&(el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1))issues.push(['text overflow',name])
          if (el.closest('.sv-modes')&&(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))||r.x<0||r.right>innerWidth+1))issues.push(['outside',name])
        }
        if (document.documentElement.scrollWidth>innerWidth+1)issues.push(['viewport overflow'])
        return issues
      })
      assert.deepEqual(check,[],mode+' '+width+' '+JSON.stringify(check))
      const ax=await nav.ariaSnapshot()
      assert.equal((ax.match(/button "/g)||[]).length,4,ax)
      checked++
    }
  }
  await stage('write').press('Space')
  await headline.waitFor()
  assert.equal(await headline.innerText(),text)
  assert.deepEqual(errors,[])
  console.log(checked+' layouts, four labelled stages per accessibility snapshot, forward and reverse Tab order, activation, retained copy and enlarged manuscript text passed.')
} finally {await browser.close()}
