import { execFileSync } from 'node:child_process'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const file = out + '/trim.webm'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x240:r=30:d=4',
  // Real source-time marker: red before 1s, green at/after 1s, centered
  // so the existing portrait canvas crop cannot obscure the pixel proof.
  '-vf',"drawbox=x=120:y=90:w=80:h=60:color=0xE02020:t=fill:enable='lt(t,1)',drawbox=x=120:y=90:w=80:h=60:color=0x20C040:t=fill:enable='gte(t,1)'",
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  file,
])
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
    const clips = page.locator('.pm-clip')
    await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(file)
    await openVideoGroups(page, 'Clip timing')
    const start = page.getByLabel('Trim start', { exact: true })
    await start.waitFor()
    assert.equal(await button('Slip source',page.locator('.pm-options')).count(),0,'A full source interval has no available slip')
    const open = button('Open clip trimmer',page.locator('.pm-options'))
    const dialog = page.getByRole('dialog', { name: 'Trim clip' })
    const inspector=page.locator('.pm-options')
    await button('Crop video',inspector).click()
    await inspector.getByLabel('Zoom',{exact:true}).first().waitFor()
    await button('Cut video',inspector).click()
    await openVideoGroups(page,'Clip timing')
    await button('Open clip trimmer',inspector).click()
    const first = dialog.getByLabel('In point', { exact: true })
    const last = dialog.getByLabel('Out point', { exact: true })
    const handle = dialog.getByLabel('Start handle')
    const box = await handle.boundingBox()
    await page.mouse.move(box.x + 7, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 8 })
    await page.mouse.up()
    assert.ok(+(await first.inputValue()) >= 0.8)
    await dialog.getByLabel('End handle').press('ArrowLeft')
    assert.equal(+(await last.inputValue()), 3.9)
    await button('Reset', dialog).click()
    assert.equal(+(await first.inputValue()), 0)
    await first.fill('1')
    await button('Cancel', dialog).click()
    assert.equal(+(await start.inputValue()), 0)
    await open.click()
    await first.fill('0.5')
    await last.fill('1')
    assert.ok(await button('Apply trim', dialog).isDisabled())
    await last.fill('3.5')
    await dialog.locator('video').waitFor()
    await dialog.locator('canvas[data-ready=true]').waitFor()
    await button('Play selection', dialog).click()
    await page.waitForFunction(() => document.querySelector('.vm-screen video')?.currentTime > 0.6)
    await button('Pause', dialog).click()
    assert.deepEqual(await dialog.locator('.vm-range time').allTextContents(),['00:00.50','00:03.50'])
    assert.equal(await dialog.locator('.vm-range output').innerText(),'3.00 s selected')
    await shot('video-trim')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1))
    await page.setViewportSize({width:1480,height:960})
    await button('Apply trim', dialog).click()
    assert.equal(+(await start.inputValue()), 0.5)
    assert.equal(+(await page.getByLabel('Clip length', { exact: true }).inputValue()), 3)
    assert.equal(await clips.count(), 1)
    await saveLocal(page, false)
    const projects = await (await page.request.get(base + '/api/projects')).json()
    const saved = await (await page.request.get(base + '/api/projects/' + projects[0].id)).json()
    assert.equal(saved.pages[0].timing.source.seconds, 4)
    assert.equal(saved.pages[0].timing.start, 0.5)
    assert.equal(saved.pages[0].duration, 3)
    const original=saved.pages[0],identity=createHash('sha256').update(await readFile(file)).digest('hex')
    assert.equal(original.timing.source.sha256,identity)
    const slipOpen=button('Slip source',inspector)
    const ruler=page.getByRole('slider',{name:'Timeline playhead'})
    await ruler.press('PageUp')
    const frame=await ruler.getAttribute('aria-valuenow')
    await slipOpen.click()
    const slip=page.getByRole('dialog',{name:'Slip source',exact:true})
    const inPoint=slip.getByLabel('In point',{exact:true}),outPoint=slip.getByLabel('Out point',{exact:true})
    const position=slip.getByRole('slider',{name:'Source position',exact:true}),apply=button('Apply slip',slip)
    await slip.locator('canvas[data-ready=true]').waitFor()
    assert.equal(await apply.isDisabled(),true)
    assert.equal(await outPoint.evaluate(el=>el.readOnly),true)
    await inPoint.fill('1.5')
    assert.equal(await apply.isDisabled(),true,'No silent shortening when slipping beyond source bounds')
    await inPoint.fill('0.5')
    await button('+1 output frame',slip).click()
    assert.ok(Math.abs(Number(await inPoint.inputValue())-(.5+1/30))<1e-6)
    await button('−1 output frame',slip).click()
    assert.ok(Math.abs(Number(await inPoint.inputValue())-.5)<1e-6)
    await position.fill('1')
    assert.equal(Number(await outPoint.inputValue()),4)
    await button('Cancel',slip).click()
    assert.equal(Number(await start.inputValue()),.5)
    await slipOpen.click()
    await slip.locator('canvas[data-ready=true]').waitFor()
    await inPoint.fill('1')
    assert.equal(await slip.locator('.vm-transport output').innerText(),'3.00 s fixed')
    await shot('video-slip')
    for(const size of [{width:390,height:844},{width:320,height:640}]){
      await page.setViewportSize(size)
      assert.ok(await slip.evaluate(d=>d.scrollWidth<=d.clientWidth+1))
      assert.ok(await apply.isEnabled())
      await apply.scrollIntoViewIfNeeded()
      assert.ok(await apply.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'Actual slip action remains reachable')
    }
    await page.setViewportSize({width:1480,height:960})
    await apply.click()
    assert.equal(await ruler.getAttribute('aria-valuenow'),frame,'Source slip preserves timeline playhead')
    assert.equal(Number(await start.inputValue()),1)
    assert.equal(Number(await page.getByLabel('Clip length',{exact:true}).inputValue()),3)
    await button('Undo').click()
    assert.equal(Number(await start.inputValue()),.5)
    assert.equal(Number(await page.getByLabel('Clip length',{exact:true}).inputValue()),3)
    await button('Redo').click()
    assert.equal(Number(await start.inputValue()),1)
    await saveLocal(page,false)
    const slipped=await (await page.request.get(base+'/api/projects/'+saved.id)).json()
    assert.deepEqual(slipped.pages[0],{...original,timing:{...original.timing,start:1}},'Only the selected source in-point changes')
    assert.equal(slipped.pages[0].timing.source.sha256,identity)
    await page.getByTitle('Export',{exact:true}).first().click()
    const output=page.locator('dialog.export-design')
    await output.getByLabel('Resolution',{exact:true}).selectOption('0.25')
    await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
    await output.getByLabel('File name',{exact:true}).fill('slip-'+theme)
    await output.locator('[data-output-resolution="270x480"]').waitFor()
    const pending=page.waitForEvent('download',{timeout:90000});pending.catch(()=>{})
    await button('Save MP4',output).click()
    const download=await pending,path=out+'/'+download.suggestedFilename()
    await download.saveAs(path)
    const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name,nb_frames','-of','json',path])).streams[0]
    assert.deepEqual([stream.width,stream.height,stream.codec_name,stream.nb_frames],[270,480,'h264','72'])
    const pixels=execFileSync('ffmpeg',['-v','error','-ss','0.1','-i',path,'-frames:v','1','-vf','format=rgb24,crop=8:8:131:236','-f','rawvideo','pipe:1'])
    let green=0
    for(let n=0;n<pixels.length;n+=3)if(pixels[n+1]>pixels[n]+60&&pixels[n+1]>pixels[n+2]+40)green++
    assert.ok(green>=60,'Actual output begins at the shifted green source interval: '+green)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
