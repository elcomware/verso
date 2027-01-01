import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
const base='http://127.0.0.1:'+process.env.STUDIO_PORT,out=process.env.STUDIO_RESULTS
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined,args:['--enable-unsafe-swiftshader']})
try{for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width:1480,height:960},deviceScaleFactor:2,colorScheme:theme,serviceWorkers:'block'})
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000)
  await page.route('**/*',r=>{const req=r.request();if(new URL(req.url()).origin!==base||/\/api\/(media\/generation|media\/search|jobs$)/.test(req.url())&&req.method()==='POST'){errors.push(req.url());return r.abort()}if(/\/api\/draft-sets(?:\/mixed)?$/.test(req.url())&&req.method()==='POST')requests.push(JSON.parse(req.postData()));return r.continue()})
  const modal=page.locator('.cw-shell'),field=name=>modal.locator('.cw-content').getByLabel(name,{exact:true}),button=(name,scope=modal)=>scope.getByRole('button',{name,exact:true}).first(),click=(name,scope)=>button(name,scope).click()
  await page.goto(base+'/#create');await click('Content wizard',page);await field('Topic or idea').fill('School admissions');await click('Choose formats')
  for(const name of ['Post','Carousel','Infographic','Diagram','Video','Article','Book']){
    const control=field(name);if(await control.count()){if(['Post','Video'].includes(name))await control.check();else await control.uncheck()}
  }
  const choice=field('Video presentation');assert.equal(await choice.inputValue(),'storyboard');await choice.selectOption('whiteboard')
  await page.screenshot({path:out+'/wizard-whiteboard-format-'+theme+'.png',animations:'disabled'})
  await page.setViewportSize({width:390,height:844});await choice.scrollIntoViewIfNeeded();assert.ok(await modal.locator('.cw-content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await page.setViewportSize({width:1480,height:960})
  await click('Find a headline');await field('Headline').fill('A school admissions checklist for parents');await click('Create drafts');await click('Review',modal.locator('.cw-bottom'))
  const section=modal.getByRole('region',{name:'Selected draft set'});await click('Prepare selected drafts',section);await section.getByText('Ready for review: 2 / 2',{exact:true}).waitFor()
  await section.locator('[data-slot="video"] button').first().click();await section.locator('.cw-draft-set-preview canvas[data-rendered]').waitFor()
  await page.screenshot({path:out+'/wizard-whiteboard-review-'+theme+'.png',animations:'disabled'});await click('Save selected drafts',section)
  await section.getByText('Saved drafts: 2',{exact:true}).waitFor();assert.equal(requests.length,1)
  const request=requests[0],output=request.outputs.find(x=>x.kind==='video');assert.equal(request.source.brief.videoMode,'whiteboard');assert.equal(output.project.creativeMode,'whiteboard')
  const stored=await(await page.request.get(base+'/api/projects/'+output.id)).json()
  assert.equal(stored.revision,1);assert.deepEqual(stored.pages,output.project.pages);assert.equal(stored.narrationScript,undefined)
  await click('Open saved Video',section);await page.locator('.pm-screen canvas[data-project]').waitFor()
  assert.equal(await page.locator('.sv-modes [data-stage="video"]').getAttribute('aria-pressed'),'true')
  await page.locator('.vm-modes [data-mode="doodle"][aria-pressed="true"]').waitFor()
  const monitor=page.locator('.pm-screen canvas[data-project]'),ruler=page.getByRole('slider',{name:'Timeline playhead'})
  await ruler.press('Home');await page.evaluate(()=>document.fonts.ready)
  const sample=()=>monitor.evaluate(canvas=>{const c=document.createElement('canvas');c.width=72;c.height=48;const ctx=c.getContext('2d');ctx.drawImage(canvas,0,0,72,48);return [...ctx.getImageData(0,12,72,24).data]})
  // Compare a completed source frame with opening frame. Wait for the actual
  // monitor renderer, not only the playhead label, and use the same exported film.
  await page.waitForFunction(()=>document.querySelector('.pm-screen canvas')?.width>16)
  await page.waitForTimeout(300);const first=await sample()
  const sec=stored.pages[0].duration;for(let n=0;n<Math.floor(sec)-1;n++)await ruler.press('PageUp')
  await page.waitForFunction(()=>Number(document.querySelector('.pm-ruler')?.getAttribute('aria-valuenow'))>30)
  await page.waitForTimeout(350);const final=await sample();assert.notDeepEqual(first,final,'Actual renderer reveals editable lettering over time')
  const focus=await ruler.evaluate(el=>({visible:el.matches(':focus-visible'),colour:getComputedStyle(el).outlineColor,width:parseFloat(getComputedStyle(el).outlineWidth)}))
  assert.ok(focus.visible&&focus.width>=2,'Keyboard-operated timeline retains prominent focus')
  assert.equal(focus.colour,theme==='dark'?'rgb(146, 223, 189)':'rgb(16, 94, 74)','Timeline uses the shared semantic focus accent')
  await page.screenshot({path:out+'/wizard-whiteboard-editor-'+theme+'.png',animations:'disabled'})
  await page.getByTitle('Export',{exact:true}).first().click();const dialog=page.locator('dialog.export-design')
  await dialog.getByLabel('Resolution',{exact:true}).selectOption('0.25');await dialog.getByLabel('Frame rate',{exact:true}).selectOption('24');await dialog.getByLabel('File name',{exact:true}).fill('whiteboard-'+theme)
  const pending=page.waitForEvent('download',{timeout:120000});pending.catch(()=>{});await button('Save MP4',dialog).click();const download=await pending,path=out+'/'+download.suggestedFilename();await download.saveAs(path)
  const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,nb_frames','-of','json',path])).streams[0]
  assert.equal(stream.codec_name,'h264');assert.equal(Number(stream.nb_frames),stored.pages.reduce((sum,p)=>sum+p.duration*24,0))
  const pixels=at=>execFileSync('ffmpeg',['-v','error','-ss',String(at),'-i',path,'-frames:v','1','-vf','format=rgb24,scale=72:48,crop=72:24:0:12','-f','rawvideo','pipe:1'])
  const opening=pixels(.05),settled=pixels(sec-.2);let changed=0;for(let n=0;n<opening.length;n+=3)if(Math.abs(opening[n]-settled[n])+Math.abs(opening[n+1]-settled[n+1])+Math.abs(opening[n+2]-settled[n+2])>50)changed++
  assert.ok(changed>20,'Actual encoded frame reveals drawing pixels: '+changed)
  assert.deepEqual(errors,[]);await page.close()
}}finally{await browser.close()}
