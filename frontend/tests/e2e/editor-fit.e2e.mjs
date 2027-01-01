// Cross responsive boundaries with the same open draft and inspect the real
// panels. Additional suites exercise authoring, export and keyboard controls.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
const base='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const out=process.env.STUDIO_RESULTS||'test-results/editor-fit'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1366,height:800},hasTouch:true})
page.setDefaultTimeout(6000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const loc=s=>page.locator(s).first()
const button=name=>page.getByRole('button',{name,exact:true}).first()
const shot=name=>page.screenshot({path:out+'/'+name+'.png',animations:'disabled',caret:'hide'})
const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))})
const sizes=[[320,568],[360,740],[390,844],[414,896],[568,320],[640,360],[720,860],[768,1024],[810,810],[811,650],[820,1180],[915,412],[1000,695],[1001,810],[1024,768],[1100,780],[1101,740],[1180,820],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440]]
const samples=[320,390,568,768,915,1001,1101,1366,1920,2560]
async function check(view) {
  for (const [width,height] of sizes) {
    const id=view+'-'+width
    await page.setViewportSize({width,height})
    await settle()
    const video=view==='video', canvas=view==='canvas'
    const targets=video?['.pm-root','.pm-monitor','.pm-controls','.pm-screen canvas','.pm-timeline','.pm-scroll']:
      canvas?['.pe-root','.pe-head','.pe-centre','.pe-board canvas']:
      ['.studio-articles','.ar-columns','.ar-story','.ar-scroll','.wr-mobile','.wr-outline','.ar-columns aside']
    const bad=await page.evaluate(({targets,video,canvas})=>{
      const issues=[]
      for(const selector of targets){
        const el=document.querySelector(selector)
        if(!el) {issues.push(selector+' missing');continue}
        const b=el.getBoundingClientRect()
        if(!b.width && !b.height && (selector.includes('wr-')||selector.includes('aside')))continue
        if(!b.width||!b.height||b.left < -1 || b.right>innerWidth+1 ||
          ((video||canvas)&&(b.top < -1||b.bottom>innerHeight+1))) {
          issues.push(selector+' bounds '+[b.x,b.y,b.width,b.height].map(Math.round))
        }
        if(!['.pm-controls','.pm-scroll'].includes(selector)&&el.scrollWidth>el.clientWidth+1) issues.push(selector+' overflows '+(el.scrollWidth-el.clientWidth))
      }
      if(video) {
        // Zoom can extend a scene horizontally. Stacked tracks may also
        // scroll vertically but must remain reachable in the scroll area.
        const scroller=document.querySelector('.pm-scroll')
        for(const track of document.querySelectorAll('.pm-tracks .pm-line, .pm-sound, .pm-empty-audio')) {
          const b=track.getBoundingClientRect(), parent=scroller.getBoundingClientRect()
          const top=b.top-parent.top-scroller.clientTop+scroller.scrollTop
          if(b.height<14||top< -1||top+b.height>scroller.scrollHeight+1||
            (scroller.scrollHeight>scroller.clientHeight+1&&!['auto','scroll'].includes(getComputedStyle(scroller).overflowY)))
            issues.push('clipped track')
        }
      }
      if(video && innerHeight>530) {
        const timeline=document.querySelector('.pm-timeline').offsetHeight
        const wide=innerWidth>1100 && innerHeight>=740
        // This scenario is an empty film: do not reserve the height of a
        // populated audio mix. The twelve-track and populated film cases
        // have their own exact resizing and lane tests.
        if(document.querySelector('.pm-sound'))issues.push('unexpected audio in blank fixture')
        const expected=wide?160:194
        if(timeline>expected || (wide && timeline!==expected))issues.push('unexpected timeline height '+timeline)
      }
      return issues
    },{targets,video,canvas})
    if(samples.includes(width)||bad.length)await shot(id)
    errors.push(...bad.map(v=>id+' '+v))
    if(video){
      const open=button('Browse project media')
      const drawer=await open.isVisible()
      if(drawer)await open.click()
      await loc('.ss-scene-thumb canvas').waitFor()
      await settle()
      const fit=await loc('.ss-page-list.pm-assets button').evaluate(b=>{
        const rect=el=>el.getBoundingClientRect()
        const [index,thumb,title,dur]=[...b.children].map(rect)
        const style=getComputedStyle(b.children[1])
        return thumb.width>=34 && thumb.height>=30 && !parseFloat(style.padding) && style.outlineStyle==='none' &&
          getComputedStyle(b.querySelector('canvas')).objectFit==='contain' && rect(b).height>=40 &&
          index.right<=thumb.left && thumb.right<=title.left && title.width>=40 && title.right<=dur.left && dur.right<=rect(b).right
      })
      if(!fit)errors.push(id+' scene preview')
      if(!fit||samples.includes(width))await shot('scenes-'+width)
      if(drawer) await loc('.pm-library-open .pm-assets button').click()
    }
  }
  console.log(view,sizes.length,'layouts checked',errors.length,'issues so far')
}
try {
  await page.goto(base+'/#create')
  await button('Blank post').click()
  await page.locator('.sv-modes [data-stage=design]').click()
  await loc('.pe-board canvas[width="1080"]').waitFor()
  await check('canvas')
  await button('Video editor').click()
  await loc('.pm-screen canvas').waitFor()
  await check('video')
  for(const kind of ['article','book']) {
    await page.goto(base+'/#'+kind+'s')
    await page.reload()
    await button('New '+kind).click()
    await loc('.ar-story').waitFor()
    await check(kind)
    await button('Close '+kind+'s').click()
  }
  assert.deepEqual(errors,[])
} catch (e) {
  console.error(errors)
  await shot('last')
  throw e
} finally { await browser.close() }
