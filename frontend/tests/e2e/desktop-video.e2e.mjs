// Bundled renderer and simulated Wails transport. Native encoding has separate tests.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { addAudio } from '../helpers/audio-tracks.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
const mock = `
export const Window = {IsMaximised:async()=>false}
export const Events = {On:()=>()=>{}}
export const Call = {ByName: async (name,...args)=>{
  if(name==='github.com/elcomware/verso/internal/adapters/host.Bridge.SetCloseGuard') return
  if(name!=='github.com/elcomware/verso/internal/adapters/host.Bridge.Request') return window.video(name.slice('github.com/elcomware/verso/internal/adapters/host.Bridge.'.length), ...args)
  const [method,path,body]=args
  const project=JSON.parse(localStorage.getItem('doc') || 'null')
  if(method==='PUT') localStorage.setItem('doc',body)
  const value=path==='/api/kits'?{brand:null,packs:[]}:path==='/api/billing'?
    {tier:'max',configured:true,activated:true,sandbox:true}:
    method==='PUT'?{revision:1}:path==='/api/projects' && project?[{id:project.id}]:
    path.startsWith('/api/projects/')?project:[]
  return {status:200,headers:{},body:JSON.stringify(value)}
}}
`
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
try {
  const page = await browser.newPage({viewport:{width:1280,height:800}})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error') console.error(msg.text().slice(0,200))})
  await page.route('**/*',route=>{
    const {hostname,pathname} = new URL(route.request().url())
    if(hostname!=='wails.localhost') return route.abort()
    if(/^\/assets\/dist-[\w-]+\.js$/.test(pathname))
      return route.fulfill({contentType:'text/javascript', body:mock})
    return route.fulfill({path:'dist'+(pathname==='/'?'/index.html':pathname)})
  })
  await page.addInitScript(()=>{
    Object.defineProperty(navigator, 'platform', { value:'Linux x86_64' })
    if (location.hash === '#motion') return
    for (const key of ['VideoEncoder','AudioEncoder']) Object.defineProperty(window,key,{value:undefined})
  })
  let pcm = Buffer.alloc(0), frames = 3, size = [1080,1350]
  const destinations=[]
  let mode = 'cancel-picker', index=0, buffers=[], begins=0, aborts=0, finishes=0
  await page.exposeFunction('video',async(method,...args)=>{
    switch(method) {
      case 'DesktopVideoAvailable':
        return mode !== 'absent'
      case 'BeginVideo':
        assert.match(args[0],/\.mp4$/)
        assert.deepEqual(args.slice(1),[...size,frames,30])
        begins++
        index=0
        buffers=[]
        if(mode==='absent') throw Error('local FFmpeg is unavailable')
        return mode!=='cancel-picker'
      case 'BeginVideoWithAudio':
        assert.equal(mode,'mix')
        assert.deepEqual(args.slice(1),[...size,frames,30,2])
        index=0
        return true
      case 'AppendVideoAudio':
        assert.equal(index,0)
        assert.equal(args[0],pcm.length)
        assert.ok(args[1].length<=512*1024)
        pcm=Buffer.concat([pcm,Buffer.from(args[1],'base64')])
        return
      case 'AppendVideo':
        if(mode==='mix') assert.equal(pcm.length,48000*4)
        assert.equal(args[0],index)
        assert.equal(args[1],Buffer.concat(buffers).length)
        assert.ok(args[2].length<=512*1024)
        buffers.push(Buffer.from(args[2],'base64'))
        if(mode==='cancel-render') await new Promise(resolve=>setTimeout(resolve,300))
        return
      case 'CommitFrame': {
        assert.equal(args[0],index++)
        const png=Buffer.concat(buffers)
        assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],size)
        buffers=[]
        return
      }
      case 'TakeVideoReceipt':
        assert.ok(finishes)
        if(mode==='missing') throw Error('No receipt')
        if(mode==='invalid') return {id:'/private/file',name:'../bad.mp4',size:0}
        return {id:'picker-'+finishes,name:'Selected output.mp4',size:4711}
      case 'OpenSavedVideo':
        if(mode==='moved') throw Error('Moved')
        destinations.push(args)
        return
      case 'FinishVideo':
        assert.equal(index,frames)
        finishes++
        return
      case 'AbortVideo':
        aborts++
        return
      default: throw Error(method)
    }
  })
  await page.goto('https://wails.localhost/?host=desktop&start=post')
  await page.waitForFunction(()=>localStorage.getItem('doc'))
  await page.evaluate(()=>{
    const doc=JSON.parse(localStorage.getItem('doc'))
    doc.revision=1
    doc.pages=doc.pages.slice(0,1)
    doc.pages[0].duration=0.1
    localStorage.setItem('doc',JSON.stringify(doc))
  })
  await page.reload()
  const dialog=page.locator('.export-design')
  const click=name=>dialog.getByRole('button',{name,exact:true}).click()
  await page.getByTitle('Export',{exact:true}).click()
  await dialog.getByRole('button',{name:/^MP4/}).click()
  const alert=dialog.getByRole('alert')
  await click('Save MP4')
  await alert.filter({hasText:'Export cancelled'}).waitFor()
  assert.equal(begins,1)
  assert.equal(aborts,0)
  mode='absent'
  await click('Save MP4')
  await alert.filter({hasText:'FFmpeg'}).waitFor()
  mode='cancel-render'
  await click('Save MP4')
  await click('Cancel video export')
  await alert.filter({hasText:'Export cancelled'}).waitFor()
  assert.equal(aborts,1)
  assert.equal(finishes,0)
  for (mode of ['missing','invalid']) {
    await click('Save MP4')
    await alert.filter({hasText:'Could not confirm the saved video'}).waitFor()
    assert.equal(await page.getByRole('dialog',{name:'Video exported'}).count(),0)
  }
  assert.equal(finishes,2)
  mode='save'
  await click('Save MP4')
  await dialog.waitFor({state:'hidden'})
  const ready=page.getByRole('dialog',{name:'Video exported'})
  await ready.getByText('Selected output.mp4').waitFor()
  await ready.getByRole('button',{name:'Play video'}).click()
  await ready.getByRole('button',{name:'Open folder'}).click()
  await ready.getByText('4,711 bytes').waitFor()
  mode='moved'
  await ready.getByRole('button',{name:'Play video'}).click()
  await ready.getByRole('alert').filter({hasText:/Cannot open/}).waitFor()
  mode='save'
  await ready.getByRole('button',{name:'Done'}).click()
  assert.deepEqual(destinations,[['picker-3',false],['picker-3',true]])
  assert.equal(finishes,3)
  assert.equal(aborts,1)
  // No browser codec. Require approval for each source before opening
  // the native picker, then inspect the same interleaved PCM sent to Go.
  size=[320,400]
  frames=30
  await page.evaluate(({size,frames})=>{
    const doc=JSON.parse(localStorage.getItem('doc'))
    doc.pages[0].duration=frames/30
    doc.format='custom-'+size.join('x')
    localStorage.setItem('doc',JSON.stringify(doc))
  },{size,frames})
  await page.goto('https://wails.localhost/?host=desktop#motion')
  const button=name=>page.getByRole('button',{name,exact:true}).first()
  const field=name=>page.getByLabel(name,{exact:true})
  const openVideo=async()=>{
    await page.getByTitle('Export',{exact:true}).first().click()
    assert.equal(await dialog.getByRole('button',{name:/^MP4/}).getAttribute('aria-pressed'),'true')
  }
  await button('Audio settings').click()
  for (const [i,title] of ['Music','Voiceover'].entries()) {
    await addAudio(page, title)
    const pan=i?'c0=0*c0|c1=c0':'c0=c0|c1=0*c0'
    const buffer=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',
      'anoisesrc=amplitude=0.5:sample_rate=48000:duration=1.5:seed=61,pan=stereo|'+pan,'-f','wav','-'])
    await field('Import audio file').setInputFiles({name:'fixture.wav',mimeType:'audio/wav',buffer})
    const rights=page.getByRole('checkbox',{name:/I own this recording/})
    await rights.waitFor()
    await openVideo()
    await alert.filter({hasText:'Confirm permission in Audio → '+title}).waitFor()
    assert.ok(await dialog.getByRole('button',{name:'Save MP4'}).isDisabled())
    const include=dialog.getByLabel('Include audio')
    await include.uncheck()
    await dialog.getByText(/H.264 · 30 fps · No audio/).waitFor()
    assert.equal(await dialog.getByLabel('Quality').inputValue(),'native')
    assert.ok(await dialog.getByLabel('Quality').isDisabled())
    await include.check()
    await alert.filter({hasText:'Confirm permission in Audio → '+title}).waitFor()
    await page.getByTitle('Close export').click()
    assert.equal(pcm.length,0)
    await rights.check()
    await openVideoGroups(page, 'Volume & playback', 'Track timing')
    await field('Volume').fill(i?'40':'80')
    await field('Trim from start').fill('0.5')
    await field('Trim from end').fill('0.2')
    await field('Fade in').fill('0.2')
    await field('Fade out').fill('0.2')
    if (i) await field('Start at').fill('0.2')
  }
  mode='silent'
  await openVideo()
  await dialog.getByLabel('Include audio').uncheck()
  await dialog.getByText(/H.264 · 30 fps · No audio/).waitFor()
  await click('Save MP4')
  await ready.waitFor()
  assert.equal(pcm.length,0)
  await ready.getByRole('button',{name:'Dismiss'}).click()
  mode='mix'
  await openVideo()
  assert.ok(await dialog.getByLabel('Include audio').isChecked())
  await click('Save MP4')
  await dialog.waitFor({state:'hidden'})
  assert.equal(finishes,5)
  // Identical seeded recordings, panned apart and separated by 200 ms.
  // Voice gain is half the soundtrack gain throughout the same fade.
  let peak=0
  for(let k=0;k<48000;k++) {
    const left=pcm.readInt16LE(k*4)
    peak=Math.max(peak,Math.abs(left))
    if(k<9600) assert.equal(pcm.readInt16LE(k*4+2),0)
    if(k>=38400) assert.equal(left,0)
    else assert.ok(Math.abs(left-2*pcm.readInt16LE((k+9600)*4+2))<=1)
  }
  assert.ok(peak>1000)
  assert.deepEqual(errors,[])
  console.log('Desktop renderer with and without WebCodecs passed cancellation, missing encoder, retry, track permissions and stereo PCM checks.')
} finally {await browser.close()}
