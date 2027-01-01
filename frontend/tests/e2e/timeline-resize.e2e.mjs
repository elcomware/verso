import {thinGrip} from '../helpers/resize-grips.mjs'
// Fill every audio lane with distinct, local non-musical diagnostic signals or synthetic speech.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { addAudio } from '../helpers/audio-tracks.mjs'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/timeline-resize'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
page.setDefaultTimeout(16000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
const mixer = page.locator('.pm-mixer')
const lanes = page.locator('.pm-sound')
const grip = page.locator('.pm-timeline-resizer')
const button = (root, name) => root.getByRole('button', { name, exact: true })
const snap = name => page.screenshot({ path: out + '/' + name + '.png', animations: 'disabled' })
const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

async function heights() {
  await settle()
  return page.evaluate(() => Object.fromEntries(
    ['.pm-timeline', '.pm-clip', '.pm-sound', '.pm-sound > svg'].map(selector =>
      [selector, document.querySelector(selector).getBoundingClientRect().height]),
  ))
}
function grew(before, after) {
  for (const [selector, height] of Object.entries(before))
    assert.ok(height > 0 && after[selector] > height, selector + ' height ' + height + ' → ' + after[selector])
}
async function drag(dy) {
  const { x, y, width, height } = await grip.boundingBox()
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2, y + height / 2 + dy, { steps: 10 })
  await page.mouse.up()
  return heights()
}

// Scroll only the timeline. Check the entire lane and label are reachable
// below the pinned scene strip before Playwright can auto-scroll to a click.
async function reveal(index) {
  const lane = lanes.nth(index)
  await lane.evaluate((node, i) => {
    const view = node.closest('.pm-scroll')
    if (i === 0) view.scrollTop = 0
    else if (i === 11) view.scrollTop = view.scrollHeight
    else node.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, index)
  await settle()
  await checkVisible(index)
}

async function checkVisible(index) {
  const row = await lanes.nth(index).evaluate((node, i) => {
    const view = node.closest('.pm-scroll')
    const label = view.querySelectorAll('.pm-lane-name')[i].getBoundingClientRect()
    const scene = view.querySelector('.pm-line').getBoundingClientRect()
    const rect = node.getBoundingClientRect()
    const bottom = view.getBoundingClientRect().top + view.clientHeight
    const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
    return {
      visible: rect.top >= scene.bottom - 1 && rect.bottom <= bottom + 1 && node.contains(hit),
      aligned: Math.abs(label.top - rect.top) < 1 && Math.abs(label.bottom - rect.bottom) < 1,
      slot: node.dataset.slot, top: rect.top, end: rect.bottom, minimum: scene.bottom, bottom,
    }
  }, index)
  assert.ok(row.visible && row.aligned, JSON.stringify(row))
}

try {
  await page.goto(base + '/#videos')
  await page.locator('.cg-card').filter({ hasText: 'The Moon That Almost Missed Class' }).click()
  await button(page.locator('.cg-selected'), 'Open a copy').click()
  await lanes.nth(1).locator('svg').waitFor()
  await lanes.first().click()
  const kinds = [
    ['soundtrack', 'Music', 'Use music'],
    ['voice', 'Voiceover', 'Use voiceover'],
    ['effects', 'Sound effects', 'Shoreline ambience'],
  ]
  const labels = new Map()
  const sourceNames=new Map()
  for (let number = 1; number <= 4; number++) {
    for (const [kind, label, source] of kinds) {
      const slot = number === 1 ? kind : kind + '-' + number
      labels.set(slot, number === 1 ? label : label + ' ' + number)
      // Each category receives its own distinct real source. Replace the
      // two inherited starter recordings without playing them. Test-only
      // bed noise, synthetic speech and decaying pulses are not music.
      const existing=page.locator('.pm-sound[data-slot="'+slot+'"]')
      if(await existing.count()){
        await existing.click()
        await openVideoGroups(page,'Audio source')
      }else await addAudio(page,label)
      const basename=(kind==='soundtrack'?'Bed noise':kind==='voice'?'Voice take':'Effect pulse')+' '+String(number).padStart(2,'0')+'.wav'
      const file=out+'/'+basename
      const input=kind==='soundtrack'
          ? 'anoisesrc=amplitude=0.13:duration='+(12+number)+':sample_rate=48000:seed='+(240+number)
          : kind==='voice'
          ? 'flite=text=Recording '+number+'. This is a genuine local speech take for the timeline and mixing check.'+(number===3?' Our next step is a real recording that can be trimmed and moved across the full timeline. Each spoken phrase adds a useful cue. We save the original recording and verify its start and duration and only change the selected track. Other recordings remain exactly where they were.':'')+':voice=slt'
          : 'aevalsrc=0.3*sin(2*PI*'+(180+number*80)+'*t)*exp(-5*mod(t\\,1.5)):s=48000:d='+(7+number)
      const shaping=kind==='soundtrack'?['-af','volume=0.12+0.88*abs(sin(2*PI*'+(.25+.09*number)+'*t)):eval=frame']:[]
      execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',input,...shaping,'-ar','48000','-ac','1',file])
      sourceNames.set(slot,basename)
      await page.getByLabel('Import audio file',{exact:true}).setInputFiles(file)
      await existing.locator('.pm-audio-clip-name').waitFor({state:'attached'})
      await page.waitForFunction(({slot,basename})=>document.querySelector('.pm-sound[data-slot="'+slot+'"] .pm-audio-clip-name')?.textContent===basename,{slot,basename})
      assert.ok((await existing.getAttribute('title')).includes(basename),'Full exact short source identity remains available in its real lane tooltip')
      const approval=page.getByRole('checkbox',{name:/I own this recording/})
      if(!(await approval.isChecked()))await approval.check()
      await existing.locator('svg path').waitFor({state:'attached'})

    }
  }
  assert.equal(await lanes.count(), 12)
  assert.equal(await mixer.locator('.pm-track-row').count(), 12)
  for(const kind of ['soundtrack','voice','effects'])assert.equal(await page.locator('.pm-sound[data-kind='+kind+']').count(),4)
  const paths=await lanes.evaluateAll(items=>items.map(el=>el.querySelector('svg path').getAttribute('d')))
  assert.equal(new Set(paths).size,12,'All twelve actual decoded recordings have distinct waveform silhouettes')
  assert.equal(await page.locator('.pm-sound svg polygon[data-wave=rms]').count(),12)
  const beds=await page.locator('.pm-sound[data-kind=soundtrack]').evaluateAll(items=>items.map(row=>{
    const points=row.querySelector('polygon[data-wave=rms]').getAttribute('points').split(' ').slice(1,801)
    const levels=points.map(p=>18-Number(p.split(',')[1]))
    return {span:Math.max(...levels)-Math.min(...levels),max:Math.max(...levels)}
  }))
  assert.ok(beds.every(b=>b.max>0&&b.span>b.max*.5),'Each imported, dynamically shaped synthetic bed has a real varying energy contour rather than a solid block: '+JSON.stringify(beds))


  await mixer.getByText('All 12 tracks are in use.').waitFor()
  for (const root of [mixer, page.locator('.pm-names')])
    assert.ok(await button(root, 'Add audio').isDisabled(), 'No thirteenth track')
  for (let i = 0; i < labels.size; i++) {
    await reveal(i)
    const lane = lanes.nth(i)
    const label = labels.get(await lane.getAttribute('data-slot'))
    const filename=sourceNames.get(await lane.getAttribute('data-slot'))
    const header=page.locator('.pm-lane-name[data-slot="'+await lane.getAttribute('data-slot')+'"]')
    const filenameLabel=lane.locator('.pm-audio-clip-name')
    await filenameLabel.waitFor({state:'attached'})
    assert.equal(await filenameLabel.textContent(),filename)
    assert.ok((await lane.getAttribute('title')).includes(filename))
    assert.ok((await lane.getAttribute('aria-label')).endsWith(' · '+filename))
    assert.ok((await header.locator('button:first-child').getAttribute('title')).includes(filename))
    assert.equal(await header.locator('.pm-lane-identity small').count(),0,'Track controls display only track identity, never duplicate file names')
    const identity=await lane.evaluate(row=>{
      const clip=row.querySelector('.pm-audio-clip'),file=row.querySelector('.pm-audio-clip-name'),wave=row.querySelector('svg')
      const r=clip.getBoundingClientRect(),source=file.getBoundingClientRect(),w=wave.getBoundingClientRect()
      return {sourceWidth:source.width,inClip:source.left>=r.left-.5&&source.right<=r.right+.5&&source.top>=r.top-.5&&source.bottom<=r.bottom+.5,aboveWave:source.bottom<=w.top+1}
    })
    assert.ok(identity.inClip&&identity.aboveWave&&identity.sourceWidth>0,'Filename occupies the upper clip band, separately from waveform: '+JSON.stringify(identity))

    await lane.click()
    assert.equal(await lane.getAttribute('aria-pressed'), 'true')
    assert.equal(await button(mixer, 'Edit ' + label).getAttribute('aria-pressed'), 'true')
  }
  const sfxNames=page.locator('.pm-lane-name[data-kind=effects] button:first-child')
  assert.deepEqual(await sfxNames.locator('.pm-lane-identity b').allTextContents(),['SFX','SFX 2','SFX 3','SFX 4'])
  assert.deepEqual(await sfxNames.evaluateAll(items=>items.map(el=>el.getAttribute('aria-label'))),['Edit · Sound effects','Edit · Sound effects 2','Edit · Sound effects 3','Edit · Sound effects 4'])
  assert.ok(await sfxNames.locator('.pm-lane-identity b').evaluateAll(items=>items.every(el=>el.scrollWidth<=el.clientWidth+1)),'All SFX numbers readable at timeline width')
  assert.equal(await lanes.last().getAttribute('data-slot'), 'effects-4')
  // Different real sources now occupy independent bounded intervals, not
  // full-length colored lanes. Move Music 2 and Voiceover 3 using the same
  // real pointer handles a user drags, then cut only the selected voice.
  const geometry=()=>lanes.evaluateAll(items=>Object.fromEntries(items.map(row=>{
    const clip=row.querySelector('.pm-audio-clip'),wave=row.querySelector('svg')
    return [row.dataset.slot,{start:Number(clip.dataset.start),end:Number(clip.dataset.end),wave:wave.querySelector('path').getAttribute('d')}]
  })))
  const close=(actual,target,tolerance=.2)=>assert.ok(Math.abs(actual-target)<=tolerance,`${actual} differs from ${target}`)
  async function slide(slot,edge,seconds){
    const lane=page.locator('.pm-sound[data-slot="'+slot+'"]')
    const index=await lane.evaluate(n=>Array.from(n.parentElement.querySelectorAll('.pm-sound')).indexOf(n))
    await reveal(index)
    // The lane centre may be empty, but selection refers to the real Slot.
    await lane.click({position:{x:Math.min(70,(await lane.boundingBox()).width/2),y:10}})
    const grip=lane.locator('[data-edge='+edge+']')
    const p=await grip.boundingBox(),r=await lane.boundingBox()
    await page.mouse.move(p.x+p.width/2,p.y+p.height/2)
    await page.mouse.down()
    await page.mouse.move(p.x+p.width/2+r.width*seconds/180,p.y+p.height/2,{steps:14})
    await page.mouse.up()
    await page.waitForTimeout(400)
    await settle()
    await lane.locator('.pm-audio-clip').waitFor()
  }
  let previous=await geometry()
  await slide('soundtrack-2','move',51-previous['soundtrack-2'].start)
  let changed=await geometry()
  close(changed['soundtrack-2'].start,51)
  close(changed['soundtrack-2'].end-changed['soundtrack-2'].start,previous['soundtrack-2'].end-previous['soundtrack-2'].start)
  for(const slot of Object.keys(previous))if(slot!=='soundtrack-2')assert.deepEqual(changed[slot],previous[slot])
  previous=changed
  await slide('voice-3','move',70-previous['voice-3'].start)
  changed=await geometry();close(changed['voice-3'].start,70)
  for(const slot of Object.keys(previous))if(slot!=='voice-3')assert.deepEqual(changed[slot],previous[slot])
  previous=changed
  assert.ok(previous['voice-3'].end>90,'Actual generated test speech must last over 20s')
  await slide('voice-3','end',90-previous['voice-3'].end)
  changed=await geometry();close(changed['voice-3'].start,70);close(changed['voice-3'].end,90)
  for(const slot of Object.keys(previous))if(slot!=='voice-3')assert.deepEqual(changed[slot],previous[slot])
  const sceneWidths=await page.locator('.pm-clip').evaluateAll(items=>items.map(x=>x.style.width))
  const captions=await page.locator('.pm-caption-lane button').evaluateAll(items=>items.map(x=>[x.textContent,x.style.left,x.style.width]))
  await snap('06-independent-audio-positions')
  const ruler=page.locator('.pm-ruler'),r=await ruler.boundingBox()
  await page.locator('.pm-controls').getByRole('button',{name:'Select range',exact:true}).click()
  for(const second of [75,80])await ruler.click({position:{x:r.width*second/180,y:8}})
  assert.equal(await page.locator('.pm-cut-target').innerText(),'Selected audio only')
  await snap('07-selected-audio-two-marks')
  await page.locator('.pm-controls').getByRole('button',{name:'Cut out',exact:true}).click()
  await page.waitForFunction(end=>Math.abs(Number(document.querySelector('.pm-sound[data-slot="voice-3"] .pm-audio-clip').dataset.end)-end)<.25,85)
  previous=changed;changed=await geometry()
  close(changed['voice-3'].start,70);close(changed['voice-3'].end,85)
  for(const slot of Object.keys(previous))if(slot!=='voice-3')assert.deepEqual(changed[slot],previous[slot])
  assert.deepEqual(await page.locator('.pm-clip').evaluateAll(items=>items.map(x=>x.style.width)),sceneWidths)
  assert.deepEqual(await page.locator('.pm-caption-lane button').evaluateAll(items=>items.map(x=>[x.textContent,x.style.left,x.style.width])),captions)
  await snap('08-selected-audio-cut')
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await page.waitForFunction(end=>Math.abs(Number(document.querySelector('.pm-sound[data-slot="voice-3"] .pm-audio-clip').dataset.end)-end)<.25,90)
  assert.deepEqual(await geometry(),previous)
  console.log('Independent actual Music 2 and Voice 3 timing, cut, sibling state and undo passed')
  await reveal(11);await lanes.last().click({position:{x:60,y:10}})
  // Keep the live orange scrubber outside the first-third pinned screenshot
  // comparison. Only the scrubber arrow can legitimately change on scroll.
  const pinRuler=await page.locator('.pm-ruler').boundingBox()
  await page.locator('.pm-ruler').click({position:{x:pinRuler.width*.75,y:8}})
  await settle()

  await snap('01-twelve-tracks')
  await grip.waitFor()
  await thinGrip(grip)
  const initial = await heights()
  assert.ok(initial['.pm-timeline'] >= 232, 'Dense real mixes retain their automatic timeline space')
  const tall = await drag(-160)
  grew(initial, tall)
  await reveal(0)
  await snap('02-expanded-first')
  // A translucent disabled button lets scrolled track names bleed through.
  // Include all three pinned rows and the spaces between them. The
  // old assertion covered only Add audio, missing overlapping captions.
  const labelStack=await page.locator('.pm-names').evaluate(el=>{
    const first=el.firstElementChild.getBoundingClientRect(), scene=el.querySelector('.pm-scenes-name').getBoundingClientRect()
    return {x:first.x,y:first.y,width:first.width,height:scene.bottom-first.y}
  })
  const rowStack=await page.locator('.pm-rows').evaluate(el=>{
    const ruler=el.querySelector('.pm-ruler').getBoundingClientRect(), scene=el.querySelector('.pm-line').getBoundingClientRect()
    // Avoid the scrubber arrow at the current time, which can legitimately
    // move vertically when the content scrolls. First third of ruler is fixed.
    return {x:ruler.x,y:ruler.y,width:ruler.width/3,height:scene.bottom-ruler.y}
  })
  const labelHeader=await page.screenshot({clip:labelStack})
  const rowHeader=await page.screenshot({clip:rowStack})
  await reveal(11)
  await snap('03-expanded-last')
  assert.ok(labelHeader.equals(await page.screenshot({clip:labelStack})), 'Pinned Add audio, Captions and Scenes labels stay clear when tracks scroll behind them')
  assert.ok(rowHeader.equals(await page.screenshot({clip:rowStack})), 'Pinned ruler, captions and scenes remain opaque when tracks scroll behind them')
  const compact = await drag(250)
  grew(compact, tall)
  await reveal(0)
  await reveal(11)
  await snap('04-compact-last')
  await grip.dblclick()
  assert.deepEqual(await heights(), initial)
  await grip.press('ArrowUp')
  grew(initial, await heights())
  await grip.press('ArrowDown')
  assert.deepEqual(await heights(), initial)
  await grip.press('End')
  await settle()
  assert.equal(await grip.getAttribute('aria-valuenow'), await grip.getAttribute('aria-valuemax'))
  // Extreme expansion must never overlap the actual scene list and Layers
  // header. The left panel can scroll, but the two groups remain separate.
  const outlineFits=async()=>page.locator('.pm-bin').evaluate(bin=>{
    const pages=bin.querySelector('.ss-pages'),list=pages.querySelector('.ss-page-list'),layers=bin.querySelector('.ss-structure')
    const p=pages.getBoundingClientRect(),l=list.getBoundingClientRect(),g=layers.getBoundingClientRect()
    return {fits:l.bottom<=p.bottom+1&&p.bottom<=g.top+1&&l.height>=43,sceneList:l.height,sceneEnd:p.bottom,layerStart:g.top}
  })
  assert.ok((await outlineFits()).fits,'Maximum timeline has non-overlapping real outline '+JSON.stringify(await outlineFits()))

  for (let i = 0; i < labels.size; i++) await checkVisible(i)
  const compactDock=async()=>page.locator('.pe-work').evaluate(work=>{
    return ['outline','inspector'].map(role=>{
      const panel=work.querySelector(role==='outline'?'.pm-bin':'.pm-options')
      const handle=work.querySelector('button.sv-panel-handle[data-dock-role="'+role+'"]')
      const r=panel.getBoundingClientRect(),h=handle.getBoundingClientRect(),w=work.getBoundingClientRect()
      const nav=panel.querySelector(role==='outline'?'.pm-bin-nav':'.pm-tabs')
      const boxes=[...nav.querySelectorAll('button')].map(b=>b.getBoundingClientRect())
      return {role,compact:h.width<=26&&Math.abs(r.top-w.top)<=1&&(role==='outline'?Math.abs(h.right-r.right)<=1:Math.abs(h.left-r.left)<=1),reachable:handle.contains(document.elementFromPoint(h.x+h.width/2,h.y+h.height/2)),noOverlap:boxes.every(b=>b.bottom<=h.top||b.top>=h.bottom||b.left>=h.right-1||b.right<=h.left)}
    })
  })
  assert.ok((await compactDock()).every(x=>x.compact&&x.reachable&&x.noOverlap),'Dock controls share the header row without covering the tabs '+JSON.stringify(await compactDock()))
  await snap('05-expanded-all')
  await page.emulateMedia({colorScheme:'light'})
  await page.locator('html[data-theme=light]').waitFor()
  await settle()
  assert.ok((await outlineFits()).fits,'Light theme maximum timeline outline remains separate')
  for(let i=0;i<labels.size;i++)await checkVisible(i)
  assert.ok((await compactDock()).every(x=>x.compact&&x.reachable&&x.noOverlap),'Light compact headers stay reachable and separate')
  await snap('05-expanded-all-light')
  console.log('Actual max-stack sources',JSON.stringify([...sourceNames]))
  assert.deepEqual(errors, [])
  console.log('All twelve independent tracks, capacity, scrolling, pointer resize, reset and keyboard sizing passed.')
} catch (error) {
  await snap('failure')
  throw error
} finally {
  await browser.close()
}
