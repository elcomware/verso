import { removeTestOriginals } from '../helpers/missing-originals.mjs'
import { chromium } from 'playwright'
import { mkdir,readFile } from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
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
    // A genuine GLB editor in the same landscape aspect as the approved
    // 3D reference. Software WebGL browser rendering is not a native GPU claim.
    await page.locator('.pm-monitor .platform-trigger').click()
    await page.getByLabel('Design platform').selectOption('Other')
    await page.locator('.platform-settings [data-size="landscape"]').click()
    await page.locator('.platform-settings footer button').last().click()
    await page.locator('.pm-monitor .platform-size').filter({hasText:/1920 × 1080/}).waitFor()
    await page.locator('.vm-modes [data-mode="3d"]').click()
    const input = page.locator('input[accept=".glb,.gltf"]')
    const dialog = page.getByRole('dialog', { name: 'Import a 3D model' })
    const object = page.locator('.model-controls small').filter({ hasText: 'Object · no skin' })
    const character = page.locator('.model-controls small').filter({ hasText: 'Skinned mesh' })
    await input.setInputFiles('tests/fixtures/growth.glb')
    await button('Add model', dialog).click({ timeout: 7000 })
    await object.waitFor()
    await input.setInputFiles('tests/fixtures/greeter.glb')
    await dialog.locator('img').waitFor()
    await dialog.getByLabel('View', { exact: true }).selectOption('45')
    await dialog.locator('img').waitFor()
    if(theme==='dark'){
      assert.equal(await dialog.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(35, 39, 39)')
      assert.equal(await dialog.getByLabel('View',{exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(48, 53, 52)')
    }
    const proof=dialog.locator('.vm-model-proof')
    assert.match(await proof.evaluate(el=>getComputedStyle(el).backgroundImage),/rgb\(136, 137, 134\).*rgb\(237, 237, 235\)/)
    assert.ok(await proof.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0&&getComputedStyle(img).filter==='none'}))
    await shot('video-model')
    await button('Cancel', dialog).click()
    await object.waitFor()
    await input.setInputFiles({
      name: 'broken.glb',
      mimeType: 'model/gltf-binary',
      buffer: Buffer.from('bad'),
    })
    await page.locator('.model-controls [role=alert]').waitFor()
    assert.equal(await dialog.count(), 0)
    await object.waitFor()
    await input.setInputFiles('tests/fixtures/greeter.glb')
    const candidateSpeed=dialog.getByLabel('Animation speed',{exact:true})
    await candidateSpeed.selectOption('1.5')
    await dialog.locator('img').waitFor()
    await button('Replace model', dialog).click()
    await character.waitFor()
    const speed=page.locator('.model-controls').getByLabel('Animation speed',{exact:true})
    assert.equal(await speed.inputValue(),'1.5')
    await button('Undo').click()
    await object.waitFor()
    await button('Redo').click()
    await character.waitFor()
    assert.equal(await speed.inputValue(),'1.5')
    await speed.fill('0.75')
    assert.equal(await speed.inputValue(),'0.75')
    const clock=page.getByRole('slider',{name:'Timeline playhead'})
    await clock.press('PageUp')
    await page.locator('.pm-screen canvas[data-project]').waitFor()
    await page.waitForFunction(()=>{
      const source=document.querySelector('.pm-screen canvas[data-project]')
      if(!source||source.width<2)return false
      const probe=document.createElement('canvas');probe.width=64;probe.height=64
      const ctx=probe.getContext('2d');ctx.drawImage(source,0,0,64,64)
      const pixels=ctx.getImageData(0,0,64,64).data
      let colour=0
      for(let n=0;n<pixels.length;n+=4)if(pixels[n+1]>pixels[n]+20&&pixels[n+2]>pixels[n]+15)colour++
      return colour>=4
    },null,{timeout:18000})
    const modelPanel=page.locator('.model-controls')
    await modelPanel.locator('.vm-model-identity').getByText('greeter.glb',{exact:true}).waitFor()
    const view=modelPanel.getByLabel('View',{exact:true})
    await view.selectOption('45')
    const orbit=modelPanel.getByLabel('Orbit (°)',{exact:true}),cameraDistance=modelPanel.getByLabel('Camera distance',{exact:true})
    assert.equal(await orbit.inputValue(),'45')
    assert.equal(await cameraDistance.inputValue(),'3.3')
    const canvas=page.locator('.pm-screen canvas[data-project]')
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const footprint=()=>canvas.evaluate(source=>{
      const probe=document.createElement('canvas');probe.width=128;probe.height=72
      const ctx=probe.getContext('2d');ctx.drawImage(source,0,0,128,72)
      const data=ctx.getImageData(0,0,128,72).data
      let colour=0;for(let i=0;i<data.length;i+=4)if(data[i+1]>data[i]+20&&data[i+2]>data[i]+15)colour++
      return colour
    })
    const nearPixels=await footprint()
    assert.ok(nearPixels>=12,'Actual rendered model occupies the frame: '+nearPixels)
    const pngCopy=async name=>{
      const summary=modelPanel.getByText('Create PNG copy',{exact:true})
      if(!await summary.evaluate(el=>el.parentElement.open))await summary.click()
      const download=page.waitForEvent('download',{timeout:30000});download.catch(()=>{})
      await button('Still',modelPanel).click()
      const file=await download,path=out+'/'+name+'-'+theme+'.png'
      await file.saveAs(path)
      const png=execFileSync('ffmpeg',['-v','error','-i',path,'-f','rawvideo','-pix_fmt','rgba','-frames:v','1','-'],{maxBuffer:8*1024*1024})
      assert.equal(png.length,1024*1024*4)
      let area=0;for(let i=3;i<png.length;i+=4)if(png[i]>200)area++
      return area
    }
    const nearPNG=await pngCopy('model-near-copy')
    await cameraDistance.fill('5')
    assert.equal(await cameraDistance.inputValue(),'5')
    await page.waitForFunction(previous=>{
      const source=document.querySelector('.pm-screen canvas[data-project]')
      if(!source)return false
      const probe=document.createElement('canvas');probe.width=128;probe.height=72
      const ctx=probe.getContext('2d');ctx.drawImage(source,0,0,128,72)
      const data=ctx.getImageData(0,0,128,72).data;let count=0
      for(let i=0;i<data.length;i+=4)if(data[i+1]>data[i]+20&&data[i+2]>data[i]+15)count++
      return count<previous*.85&&count>=4
    },nearPixels)
    const farPixels=await footprint(),farPNG=await pngCopy('model-far-copy')
    assert.ok(farPNG>0&&farPNG<nearPNG*.85,JSON.stringify({nearPNG,farPNG}))
    await button('Undo').click()
    assert.equal(await cameraDistance.inputValue(),'3.3')
    await button('Redo').click()
    assert.equal(await cameraDistance.inputValue(),'5')
    const copySummary=modelPanel.getByText('Create PNG copy',{exact:true})
    if(await copySummary.evaluate(el=>el.parentElement.open))await copySummary.click()
    await modelPanel.evaluate(el=>el.closest('.pm-options').scrollTop=0)
    await shot('video-3d-model-editor')
    await saveLocal(page, false)
    const id=await page.locator('.pm-screen canvas[data-project]').getAttribute('data-project')
    const doc=await (await page.request.get(base+'/api/projects/'+id)).json()
    assert.equal(doc.format,'landscape')
    assert.equal(doc.pages[0].timing.model.clipSpeed,.75)
    assert.equal(doc.pages[0].timing.model.name,'greeter.glb')
    assert.equal(doc.pages[0].timing.model.cameraDistance,5)
    assert.equal(doc.pages[0].timing.model.yaw,45)
    assert.equal(doc.pages[0].timing.model.asset,createHash('sha256').update(await readFile('tests/fixtures/greeter.glb')).digest('hex'))
    await page.getByTitle('Export',{exact:true}).first().click()
    const output=page.locator('dialog.export-design')
    await output.getByLabel('Resolution',{exact:true}).selectOption('0.25')
    await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
    await output.getByLabel('File name',{exact:true}).fill('model-camera-'+theme)
    const download=page.waitForEvent('download',{timeout:90000});download.catch(()=>{})
    await button('Save MP4',output).click()
    const file=await download,path=out+'/'+file.suggestedFilename()
    await file.saveAs(path)
    const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-of','json',path])).streams[0]
    assert.equal(stream.codec_name,'h264')
    assert.equal(stream.nb_frames,'120')
    const decoded=execFileSync('ffmpeg',['-v','error','-ss','1','-i',path,'-frames:v','1','-vf','scale=128:72','-pix_fmt','rgb24','-f','rawvideo','-'])
    assert.equal(decoded.length,128*72*3)
    let rendered=0;for(let i=0;i<decoded.length;i+=3)if(decoded[i+1]>decoded[i]+20&&decoded[i+2]>decoded[i]+15)rendered++
    assert.ok(rendered>=4&&rendered/farPixels>.6&&rendered/farPixels<1.4,JSON.stringify({nearPixels,farPixels,rendered,nearPNG,farPNG}))
    console.log(theme,'Actual GLB preview/PNG/H264 footprints',JSON.stringify({nearPixels,farPixels,rendered,nearPNG,farPNG}))
    await page.getByRole('dialog',{name:'Video exported'}).getByRole('button',{name:'Done',exact:true}).click()
    await removeTestOriginals(page)
    await page.reload()
    await page.locator('.pm-root').waitFor()
    await page.getByTitle('Export', { exact: true }).first().click()
    const missing = page.getByRole('dialog', { name: 'Missing media' })
    const locate = async (name) => {
      const picker = page.waitForEvent('filechooser')
      await button('Locate file', missing).click()
      await (await picker).setFiles('tests/fixtures/' + name + '.glb')
    }
    await missing.getByText('greeter.glb',{exact:true}).waitFor()
    await locate('growth')
    await missing.getByRole('alert').filter({ hasText: 'exact original' }).waitFor()
    await locate('greeter')
    const match = page.getByRole('dialog', { name: 'Locate missing media' })
    await match.locator('img').waitFor()
    await button('Relink file', match).click()
    await page.locator('dialog.export-design').getByTitle('Close export').click()
    await page.locator('.vm-modes [data-mode="3d"]').click()
    await character.waitFor()
    assert.equal(await speed.inputValue(),'0.75')
    assert.equal(await cameraDistance.inputValue(),'5')
    await modelPanel.locator('.vm-model-identity').getByText('greeter.glb',{exact:true}).waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
