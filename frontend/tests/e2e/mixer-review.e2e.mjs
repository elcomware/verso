import { addAudio } from '../helpers/audio-tracks.mjs'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    await button('Audio settings').click()
    const file = out + '/' + theme + '.wav'
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'anoisesrc=amplitude=0.8:duration=3:seed=348:sample_rate=48000',
      file,
    ])
    for (const label of ['Voiceover', 'Music']) {
      await addAudio(page, label)
      await page.getByLabel('Import audio file', { exact: true }).setInputFiles(file)
      await page.getByRole('checkbox', { name: /I own this recording/ }).check()
    }
    await button('Mixer').click()
    const panel = page.locator('.vm-mixer')
    const field = (name) => panel.getByLabel(name, { exact: true })
    const music = await panel.getByLabel('Music', {exact:true}).boundingBox()
    const voice = await panel.getByLabel('Voiceover', {exact:true}).boundingBox()
    assert.ok(music && voice && Math.abs(music.y-voice.y)<2 && Math.abs(music.x-voice.x)>40,'Two tracks should be visible side by side in the mixer rail')
    const colours=await panel.evaluate(mixer=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1
      const ctx=canvas.getContext('2d')
      const rgb=colour=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=colour;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)}
      const lum=c=>c.reduce((a,v,i)=>a+(v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4)*[.2126,.7152,.0722][i],0)
      const contrast=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
      return [...mixer.querySelectorAll('section[data-kind]')].map(strip=>{
        const wave=strip.querySelector('.vm-wave'),track=document.querySelector('.pm-sound[data-kind='+strip.dataset.kind+']')
        const w=getComputedStyle(wave),t=getComputedStyle(track),label=getComputedStyle(strip.querySelector('.vm-channel-select')),clip=getComputedStyle(track.querySelector('.pm-audio-clip'))
        const ink=rgb(w.color),bed=rgb(w.backgroundColor),trackInk=rgb(t.color),trackBed=rgb(t.backgroundColor)
        return {kind:strip.dataset.kind,ink,trackInk,label:rgb(label.color),contrast:contrast(ink,bed),trackContrast:contrast(trackInk,trackBed),clipContrast:contrast(trackInk,rgb(clip.backgroundColor)),clipBed:rgb(clip.backgroundColor),emptyBed:trackBed}
      })
    })
    assert.deepEqual(colours.map(c=>c.kind).sort(),['soundtrack','voice'])
    assert.notDeepEqual(colours[0].ink,colours[1].ink,'Music and narration have distinct real track accents')
    for(const c of colours){
      assert.deepEqual(c.ink,c.trackInk,'Same track hue in waveform and timeline')
      assert.deepEqual(c.ink,c.label,'Same track hue in selector')
      assert.ok(c.contrast>=4.5&&c.trackContrast>=4.5&&c.clipContrast>=4.5,'Actual track colour contrast: '+JSON.stringify(c))
      assert.ok(Math.max(...c.clipBed.map((channel,i)=>Math.abs(channel-c.emptyBed[i])))>=20,'Occupied clip is visibly distinct from unused lane: '+JSON.stringify(c))
    }
    console.log(theme,'Measured semantic track contrast',JSON.stringify(colours))

    const inspector=page.getByRole('region',{name:'Video inspector'})
    const channel=name=>button('Inspect track · '+name,panel)
    assert.equal(await channel('Voiceover').getAttribute('aria-pressed'),'true')
    assert.match(await inspector.locator('.sv-property-caption').innerText(),/Voiceover/)
    await channel('Music').click()
    assert.equal(await channel('Music').getAttribute('aria-pressed'),'true')
    assert.match(await inspector.locator('.pm-track-name b').innerText(),/Music/)
    await channel('Voiceover').click()
    assert.match(await inspector.locator('.pm-track-name b').innerText(),/Voiceover/)
    await inspector.locator('.pm-audio-level input').first().waitFor({state:'visible'})
    // The selected real channel's mix settings belong ahead of its source,
    // not behind the audio file editor. Both routes edit the same values.
    const settings=inspector.locator('.pm-audio-level')
    // One continuous slider and one compact editable number/stepper, with
    // equal alignment in all four track rows, not three competing columns.
    const adjustmentRows=await settings.locator('.pm-slider[data-numeric]').evaluateAll(rows=>rows.map(row=>{
      const r=row.getBoundingClientRect(),slider=row.querySelector('input[type=range]').getBoundingClientRect()
      const number=row.querySelector('input[type=number]').getBoundingClientRect(),step=row.querySelector('.numeric-step-stack').getBoundingClientRect()
      const field=row.querySelector('.pe-num').getBoundingClientRect()
      const [up,down]=[...row.querySelectorAll('.numeric-step-button')].map(el=>el.getBoundingClientRect())
      return {sliderWidth:slider.width,numericX:field.x,numericWidth:number.width,stepWidth:step.width,
        fits:slider.right<=field.left+1&&field.right<=r.right+1&&number.right<=step.left+1&&Math.abs(up.x-down.x)<1&&up.bottom<=down.top+1}
    }))
    assert.equal(adjustmentRows.length,4)
    assert.ok(adjustmentRows.every(r=>r.sliderWidth>=42&&r.numericWidth>=24&&r.stepWidth>=20&&r.fits),'Actual slider and precision field share room: '+JSON.stringify(adjustmentRows))
    assert.ok(adjustmentRows.every(r=>Math.abs(r.numericX-adjustmentRows[0].numericX)<1))
    const gainValue=settings.getByRole('spinbutton',{name:'Gain value',exact:true})
    await gainValue.fill('62');await gainValue.press('Enter')
    assert.equal(await settings.getByRole('slider',{name:'Gain',exact:true}).inputValue(),'62')
    await settings.getByRole('button',{name:'Increase gain',exact:true}).click()
    assert.equal(await gainValue.inputValue(),'63')
    assert.equal(await field('Gain · Voiceover').inputValue(),'63')
    // Measure the actual video monitor, not the viewport or screen midpoint.
    const centred=await page.evaluate(()=>{
      const bar=document.querySelector('.pm-transport').getBoundingClientRect(),monitor=document.querySelector('.pm-monitor').getBoundingClientRect()
      const play=document.querySelector('.pm-transport button.black').getBoundingClientRect()
      const elapsed=document.querySelector('.pm-elapsed').getBoundingClientRect(),total=document.querySelector('.pm-total').getBoundingClientRect()
      return {offset:Math.abs(bar.x+bar.width/2-monitor.x-monitor.width/2),playOffset:Math.abs(play.x+play.width/2-monitor.x-monitor.width/2),bookends:elapsed.right<play.x&&total.x>play.right,centred:document.querySelector('.pm-controls').hasAttribute('data-center-transport')}
    })
    assert.ok(centred.centred&&centred.offset<=2&&centred.playOffset<=2&&centred.bookends,'Playback group centred on actual video monitor: '+JSON.stringify(centred))
    const cardHeights=await inspector.locator('.pm-track-row').evaluateAll(rows=>rows.map(row=>row.getBoundingClientRect().height))
    assert.ok(cardHeights.every(h=>h>=29&&h<=40),'Audio track cards compact but readable: '+cardHeights)

    assert.ok((await settings.boundingBox()).y<(await inspector.locator('.pm-audio-source').boundingBox()).y)
    await panel.getByText('Preview peaks · read-only',{exact:true}).waitFor()
    // Two actual in-phase noise recordings at full gain exceed full scale.
    // The preview meter warns; it must not pretend to normalize or limit.
    await field('Gain · Music').fill('100')
    await field('Gain · Voiceover').fill('100')
    assert.equal(await field('Gain · Voiceover').getAttribute('aria-valuetext'),'100% (0 dB)')
    await button('Play mix',panel).click()
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Master peak"]')?.getAttribute('aria-valuetext')?.includes('Clipping risk'))
    assert.equal(await field('Master peak').evaluate(el=>el.value),1)
    assert.ok(await panel.locator('.vm-monitor-bus[data-over=true] output').first().innerText().then(v=>v.endsWith('!')))
    await button('Pause',panel).click()
    await button('Fit peak headroom',panel).click()
    await panel.getByText(/Master reduced to/).waitFor()
    const measured=await panel.getByText(/Master reduced to/).innerText()
    assert.match(measured,/[-−]?[0-9]+\.[0-9] LUFS · [-−][0-9]+\.[0-9] dBFS · [-−][0-9]+\.[0-9] dBTP/,'Real integrated loudness and sample/true peaks from the fitted mix')
    assert.ok(Number(measured.match(/(-[0-9]+\.[0-9]+) dBTP/)[1])<=-1)
    const fitted=Number(await field('Master gain').inputValue())
    assert.ok(fitted>0&&fitted<=60,'Real full-scale overlap has one-time peak headroom: '+fitted)
    await button('Undo').click()
    await page.waitForFunction(()=>document.querySelector('.vm-mixer input[aria-label="Master gain"]')?.value==='100')
    await panel.getByText(/Master reduced to/).waitFor({state:'hidden'})
    await button('Redo').click()
    await page.waitForFunction(g=>document.querySelector('.vm-mixer input[aria-label="Master gain"]')?.value===String(g),fitted)
    assert.equal(await panel.getByText(/Master reduced to/).count(),0,'Undo invalidates a prior peak report; redo restores only the exact gain')

    assert.equal(await field('Gain · Music').inputValue(),'100')
    assert.equal(await field('Gain · Voiceover').inputValue(),'100')
    await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
    await button('Play mix',panel).click()
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Master peak"]')?.value>0)
    assert.ok(!(await field('Master peak').getAttribute('aria-valuetext')).includes('Clipping risk'))
    await button('Pause',panel).click()
    await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
    await field('Master gain').fill('25')
    await button('Play mix',panel).click()
    await page.waitForFunction(()=>{
      const meter=document.querySelector('.vm-mixer meter[aria-label="Master peak"]')
      const db=Number(meter?.getAttribute('aria-valuetext')?.split(' ')[0])
      return meter?.value>0&&Number.isFinite(db)&&db<=-4&&db>=-30
    })
    console.log(theme,'Actual quarter master peak',await field('Master peak').getAttribute('aria-valuetext'))
    assert.equal(await field('Gain · Music').inputValue(),'100')
    assert.equal(await field('Gain · Voiceover').inputValue(),'100')
    await field('Master gain').fill('0')
    await page.waitForFunction(()=>{
      const mixer=document.querySelector('.vm-mixer')
      const master=mixer?.querySelector('meter[aria-label="Master peak"]')?.value
      const track=mixer?.querySelector('meter[aria-label="Level · Music"]')?.value
      return master===0&&track>0
    })
    await button('Pause',panel).click()
    await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
    await field('Master gain').fill('100')
    await button('Play mix',panel).click()
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Master peak"]')?.getAttribute('aria-valuetext')?.includes('Clipping risk'))
    await button('Pause',panel).click()
    await channel('Voiceover').click()
    assert.equal(await field('Master peak').evaluate(el=>el.value),0)
    assert.ok(!(await field('Master peak').getAttribute('aria-valuetext')).includes('Clipping risk'))
    await page.getByRole('slider',{name:'Timeline playhead'}).press('Home')
    await field('Gain · Music').fill('70')
    await settings.getByRole('slider',{name:'Pan',exact:true}).fill('-50')
    assert.equal(await field('Pan · Voiceover').inputValue(),'-50')
    assert.equal(await field('Pan · Voiceover').getAttribute('aria-valuetext'),'Left 50%')
    await panel.locator('section[aria-label=Voiceover] label[data-control=pan] output').filter({hasText:'L 50'}).waitFor()
    await field('Gain · Voiceover').fill('65')
    assert.equal(await field('Gain · Voiceover').getAttribute('aria-valuetext'),'65% (−3.7 dB)')
    assert.equal(await settings.getByRole('slider',{name:'Gain',exact:true}).inputValue(),'65')
    await settings.getByRole('slider',{name:'Fade in',exact:true}).fill('0.2')
    await settings.getByRole('slider',{name:'Fade out',exact:true}).fill('0.5')
    for(const name of ['Music','Voiceover']){
      const rail=await panel.boundingBox()
      for(const control of [field('Pan · '+name),button('Mute · '+name,panel),button('Solo · '+name,panel)]){
        const box=await control.boundingBox()
        assert.ok(rail&&box&&box.y>=rail.y-1&&box.y+box.height<=rail.y+rail.height+1,'All real mixer controls fit above the timeline: '+name)
      }
    }
    await button('Mute · Music', panel).click()
    await button('Solo · Voiceover', panel).click()
    const master=field('Master peak')
    const clip=field('Clip peak')
    assert.equal(await master.evaluate(el=>el.value),0)
    assert.equal(await clip.evaluate(el=>el.value),0)
    await button('Play mix', panel).click()
    await page.waitForFunction(()=>document.querySelector('.vm-mixer meter[aria-label="Master peak"]')?.value>0)
    assert.equal(await clip.evaluate(el=>el.value),0,'No source clip means measured silence')
    await page.waitForFunction(
      () => document.querySelector('.vm-mixer meter[aria-label="Level · Voiceover"]')?.value > 0,
    )
    assert.equal(await field('Level · Music').evaluate((el) => el.value), 0)
    await shot('video-mix')
    await button('Pause',panel).click()
    assert.equal(await master.evaluate(el=>el.value),0,'Stopped preview clears measured output')
    await button('Close mixer', panel).click()
    await button('Mixer').click()
    assert.equal(await button('Solo · Voiceover', panel).getAttribute('aria-pressed'), 'false')
    assert.equal(await field('Pan · Voiceover').inputValue(), '-50')
    await button('Close mixer', panel).click()
    await saveLocal(page, false)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
