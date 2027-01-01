// Original deterministic test noise only. No source download or fake codec.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {unzipSync} from 'fflate'
import {addAudio,editAudio} from '../helpers/audio-tracks.mjs'
import {openVideoGroups} from '../helpers/video-folds.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT
const out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const source=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anoisesrc=amplitude=0.35:duration=2:seed=413:sample_rate=48000','-f','wav','-'])
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{
  for(const theme of ['light','dark']){
    const page=await browser.newPage({viewport:{width:1480,height:960},colorScheme:theme,deviceScaleFactor:2,serviceWorkers:'block',acceptDownloads:true})
    const errors=[];page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(20000)
    await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort())
    const button=(label,where=page)=>where.getByRole('button',{name:label,exact:true}).first()
    const tap=(label,where)=>button(label,where).click()
    const field=(label)=>page.getByLabel(label,{exact:true})
    const inspector=page.locator('.pm-options')
    const polarity=inspector.getByRole('checkbox',{name:'Invert track polarity',exact:true})
    const mixer=page.locator('.vm-mixer')
    const ruler=page.getByRole('slider',{name:'Timeline playhead'})
    const ready=async expected=>page.waitForFunction(expected=>{const el=document.querySelector('input[aria-label="Invert track polarity"]');return el&&el.checked===expected&&!el.disabled},expected)
    const voiceInspector=async()=>{await tap('Audio settings');await editAudio(page,'Voiceover');await openVideoGroups(page,'Audio processing')}
    const inspectPreview=async inverted=>{
      await ruler.press('Home')
      await tap('Play mix',mixer)
      await page.waitForFunction(inverted=>{
        const master=document.querySelector('.vm-mixer meter[aria-label="Master peak"]')
        const source=document.querySelector('.vm-mixer meter[aria-label="Level · Voiceover"]')
        return source?.value>.05&&master?.getAttribute('aria-valuetext')!=='Unavailable'&&
          (inverted?master?.value<=.001:master?.value>.2)
      },inverted)
      // A second measured analyser window prevents counting the stopped
      // meter's initial zero as actual cancellation during playback.
      if(inverted){await page.waitForTimeout(140);assert.ok(await mixer.getByLabel('Master peak',{exact:true}).evaluate(el=>el.value)<=.001)}
      console.log(theme,inverted?'inverted preview':'normal preview',await mixer.getByLabel('Master peak',{exact:true}).getAttribute('aria-valuetext'))
      await tap('Pause',mixer)
    }
    const exportAudio=async name=>{
      await page.getByTitle('Export',{exact:true}).first().click()
      const output=page.locator('dialog.export-design')
      await output.getByLabel('Resolution',{exact:true}).selectOption('0.25')
      await output.getByLabel('Frame rate',{exact:true}).selectOption('24')
      await output.getByLabel('File name',{exact:true}).fill(name+'-'+theme)
      await output.locator('[data-output-resolution="270x480"]').waitFor()
      const downloaded=page.waitForEvent('download',{timeout:90000});downloaded.catch(()=>{})
      await tap('Save MP4',output)
      const file=await downloaded,path=out+'/'+file.suggestedFilename()
      await file.saveAs(path)
      const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path])).streams
      assert.ok(info.some(stream=>stream.codec_type==='video'&&stream.codec_name==='h264'&&stream.nb_frames==='48'))
      assert.ok(info.some(stream=>stream.codec_type==='audio'&&['aac','opus'].includes(stream.codec_name)))
      const pcm=execFileSync('ffmpeg',['-v','error','-ss','0.2','-i',path,'-t','1.4','-vn','-ac','1','-ar','48000','-f','f32le','-'])
      assert.ok(pcm.length>48000*4)
      let energy=0
      for(let i=0;i<pcm.length;i+=4)energy+=pcm.readFloatLE(i)**2
      await tap('Done',page.getByRole('dialog',{name:'Video exported'}))
      return Math.sqrt(energy/(pcm.length/4))
    }
    await page.goto(base+'/#videos')
    await tap('Blank video',page.locator('.new-title'))
    await page.locator('.sv-modes [data-stage="video"]').click()
    await tap('Video settings')
    await openVideoGroups(page,'Clip timing')
    await field('Clip length').fill('2')
    await tap('Audio settings')
    for(const kind of ['Music','Voiceover']){
      await addAudio(page,kind)
      await field('Import audio file').setInputFiles({name:'Original synthetic noise.wav',mimeType:'audio/wav',buffer:source})
      await page.getByRole('checkbox',{name:/I own this recording/}).check()
    }
    await tap('Mixer')
    await inspectPreview(false)
    await tap('Close mixer',mixer)
    await voiceInspector()
    assert.equal(await polarity.isChecked(),false)
    await polarity.click();await ready(true)
    await page.getByTitle('Undo',{exact:true}).first().click();await ready(false)
    await page.getByTitle('Redo',{exact:true}).first().click();await ready(true)
    await tap('Mixer')
    await inspectPreview(true)
    await tap('Close mixer',mixer)
    await voiceInspector()
    await page.screenshot({path:out+'/audio-polarity-'+theme+'.png',animations:'disabled'})
    await saveLocal(page,false)
    await page.getByTitle('Export',{exact:true}).first().click()
    await button('MP4 motion · Format').click()
    await page.getByRole('button',{name:/^Portable backup/}).click()
    const backed=page.waitForEvent('download',{timeout:30000});backed.catch(()=>{})
    await tap('Save backup')
    const archive=unzipSync(new Uint8Array(await readFile(await (await backed).path())))
    const manifest=JSON.parse(Buffer.from(archive['manifest.json']))
    assert.equal(manifest.mix.polarityInverted,undefined)
    assert.equal(manifest.voice.polarityInverted,true)
    assert.deepEqual(Buffer.from(archive['media/voice']),source)
    assert.deepEqual(Buffer.from(archive['media/audio']),source)
    await page.reload()
    await voiceInspector();await ready(true)
    const canceled=await exportAudio('inverted')
    await voiceInspector();await polarity.click();await ready(false)
    const normal=await exportAudio('normal')
    console.log(theme,'decoded actual PCM RMS',JSON.stringify({canceled,normal}))
    assert.ok(normal>.05&&canceled<normal*.01,'Real preview/export cancellation changes only polarity')
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
