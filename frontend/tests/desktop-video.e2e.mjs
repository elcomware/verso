// Bundled renderer and simulated Wails transport. Native encoding has separate tests.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const mock = `
export const Window = {IsMaximised:async()=>false}
export const Events = {On:()=>()=>{}}
export const Call = {ByName: async (name,...args)=>{
  if(name==='main.Bridge.SetCloseGuard') return
  if(name!=='main.Bridge.Request') return window.video(name.slice('main.Bridge.'.length), ...args)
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
  await page.addInitScript(()=>Object.defineProperty(window,'VideoEncoder',{value:undefined}))
  let mode = 'cancel-picker', index=0, buffers=[], begins=0, aborts=0, finishes=0
  await page.exposeFunction('video',async(method,...args)=>{
    switch(method) {
      case 'BeginVideo':
        assert.match(args[0],/\.mp4$/)
        assert.deepEqual(args.slice(1),[1080,1350,3,30])
        begins++
        index=0
        buffers=[]
        if(mode==='absent') throw Error('local FFmpeg is unavailable')
        return mode!=='cancel-picker'
      case 'AppendVideo':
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
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1080,1350])
        buffers=[]
        return
      }
      case 'FinishVideo':
        assert.equal(index,3)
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
  mode='save'
  await click('Save MP4')
  await dialog.waitFor({state:'hidden'})
  assert.equal(finishes,1)
  assert.equal(aborts,1)
  assert.deepEqual(errors,[])
  console.log('Desktop renderer without WebCodecs preserved picker cancellation, missing encoder, abort and frame order on retry.')
} finally {await browser.close()}
