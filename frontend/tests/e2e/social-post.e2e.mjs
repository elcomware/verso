// Real project, real local media, zero external requests or delivery writes.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {measure,url,waitFrames} from '../helpers/bench-profile.mjs'
import {saveLocal} from '../helpers/save-local.mjs'
import {blankPage,createProject} from '../../src/features/projects/model.ts'
const out=process.env.STUDIO_RESULTS||'test-results/social-post'
await mkdir(out,{recursive:true})
await measure(async page=>{
  page.setDefaultTimeout(9000)
  const field=name=>page.getByLabel(name,{exact:true})
  const click=(name,root=page)=>root.getByRole('button',{name,exact:true}).first().click()
  const at=s=>page.locator(s)
  const network=field('Preview network')
  const format=field('Post format')
  const caption=field('Post caption')
  const post=at('.sv-publish .sv-social')
  const api=async path=>(await page.request.get(url+'/api/'+path)).json()
  const shot=async id=>{
    if(!id.startsWith('planner')&&id!=='post-movie') {
      await post.locator('canvas[data-painted=true]').waitFor()
      await page.waitForFunction(()=> {
        const canvas=document.querySelector('.sv-publish .sv-proof canvas')
        return !!canvas && canvas.width>0 && canvas.getContext('2d').getImageData(51,51,1,1).data[3]===255
      })
    }
    await page.evaluate(()=>document.fonts.ready)
    await waitFrames(page)
    await page.screenshot({path:out+'/'+id+'.png',animations:'disabled',caret:'hide'})
  }
  const names='instagram facebook linkedin tiktok youtube x pinterest threads whatsapp bluesky mastodon snapchat'.split(' ')
  const sample='An afternoon on the coast. Join our field trip this Saturday in Lomé.\n\n#CoastalForms #Design'
  // A new installation has no example projects. Build this regression fixture
  // explicitly instead of depending on an old template or a user's project.
  assert.deepEqual(await api('projects'), [], 'Use a disposable host')
  const project=createProject()
  project.name='Coastal field notes'
  project.pages=Array.from({length:5},(_,index)=>{
    const slide=blankPage()
    slide.en.title=['A day by the sea','Meet the guides','What to bring','Where to meet','Join us'][index]
    slide.layers=[{id:'title',kind:'text',field:'title',x:.1,y:.15,w:.8,size:56}]
    return slide
  })
  assert.ok((await page.request.put(url+'/api/projects/'+project.id,{data:project})).ok())
  await page.goto(url+'/#projects')
  await page.locator('.ws-project .ws-open').first().click()
  await at('.pe-board canvas').first().waitFor()
  await saveLocal(page,false)
  await at('.sv-modes button[data-stage=publish]').click()
  await network.waitFor()
  await post.locator('canvas[width]').first().waitFor()
  const pending=await api('deliveries')
  assert.deepEqual(pending,[])
  await page.locator('.toast').waitFor({state:'hidden'})
  await page.locator('.sv-inspector summary[aria-label="Caption"]').click()
  await caption.fill('Shared page introduction')
  for(const name of names) {
    await network.selectOption(name)
    assert.equal(await post.getAttribute('data-network'),name)
    const msg=name==='linkedin'?sample:'See our coastal guide on '+name+'! #Lomé'
    await caption.fill(msg)
    assert.ok((await post.locator('.sv-social-copy').textContent()).includes(msg))
    await post.locator('.svp-link').first().waitFor()
    if(name==='linkedin'||name==='instagram'){
      const top=await post.locator('.sv-social-copy').evaluate(n=>n.getBoundingClientRect().top)
      const photo=await post.locator('.svp-media').evaluate(n=>n.getBoundingClientRect().top)
      assert.equal(top<photo,name==='linkedin')
    }
    if(name==='snapchat')assert.equal(await page.getByRole('button',{name:'Publish or queue'}).count(),0)
    await shot('post-'+name)
  }
  await network.selectOption('linkedin')
  assert.equal(await caption.inputValue(),sample)
  await caption.fill('First line\nSecond\nThird\nFourth\nFifth\n'+'É'.repeat(350))
  await click('…more',post)
  assert.equal(await post.locator('.sv-social-copy').getAttribute('data-expanded'),'true')
  await click('Show less',post)
  await caption.fill(sample)
  await saveLocal(page,false)
  const beforeDevices=await api('projects/'+project.id)
  const profiles=[['desktop','Desktop preview',540],['laptop','Laptop preview',480],['tablet','Tablet preview',415],['mobile','Mobile preview',350]]
  const deviceGroup=page.getByRole('group',{name:'Preview device'})
  assert.equal(await deviceGroup.getByRole('button').count(),4)
  const fitButton=page.getByRole('button',{name:'Fit post to window',exact:true})
  assert.equal(await deviceGroup.locator('.svp-fit').count(),0,'Fit is separate from four devices')
  await fitButton.click()
  assert.equal(await fitButton.getAttribute('aria-pressed'),'false')
  for(const theme of ['light','dark']){
    await page.emulateMedia({colorScheme:theme})
    const widths=[]
    for(const [key,label,width] of profiles){
      const b=deviceGroup.getByRole('button',{name:label,exact:true})
      await b.focus()
      await b.press('Space')
      await waitFrames(page)
      assert.equal(await b.getAttribute('title'),label)
      assert.equal(await b.getAttribute('aria-pressed'),'true')
      assert.equal(await deviceGroup.locator('[aria-pressed=true]').count(),1)
      assert.equal(await post.getAttribute('data-preview-device'),key)
      const rect=await post.boundingBox()
      assert.ok(Math.abs(rect.width-width)<=2,label+' actual width '+rect.width)
      widths.push(rect.width)
      assert.equal(await caption.inputValue(),sample)
      await shot('publish-device-'+key+'-'+theme)
    }
    assert.equal(new Set(widths).size,4)
    console.log(theme,'actual post device widths',widths)
    await network.selectOption('tiktok')
    for(const [index,[key,label]] of profiles.entries()){
      await click(label,deviceGroup)
      await waitFrames(page)
      const width=(await post.boundingBox()).width
      assert.ok(Math.abs(width-[385,350,310,265][index])<=2,key+' vertical card width '+width)
    }
    await network.selectOption('linkedin')
    for(const width of [320,390]){
      await page.setViewportSize({width,height:844})
      for(const [key,label] of profiles){
        const b=deviceGroup.getByRole('button',{name:label,exact:true})
        await b.scrollIntoViewIfNeeded()
        await b.click()
        await waitFrames(page)
        assert.equal(await post.getAttribute('data-preview-device'),key)
        assert.ok(await b.evaluate(el=>{
          const r=el.getBoundingClientRect()
          return r.width>=36&&r.height>=36&&r.left>=0&&r.right<=innerWidth+1&&
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        }))
        assert.ok(await post.evaluate(el=>el.getBoundingClientRect().width<=innerWidth&&el.scrollWidth<=el.clientWidth+2))
      }
    }
    await page.setViewportSize({width:1440,height:950})
  }
  await page.emulateMedia({colorScheme:'light'})
  await click('Desktop preview',deviceGroup)
  await fitButton.click()
  assert.equal(await fitButton.getAttribute('aria-pressed'),'true')
  assert.deepEqual(await api('projects/'+project.id),beforeDevices,'Preview device is not a document edit')
  assert.deepEqual(await api('deliveries'),pending)
  await format.selectOption('album')
  await click('Next slide',post)
  await post.locator('canvas[width]').waitFor()
  assert.equal(await post.locator('.svp-paging span').textContent(),'2 / 5')
  assert.equal(await caption.inputValue(),sample)
  await shot('carousel')
  await click('Previous slide',post)
  await format.selectOption('page')
  await click('Publish or queue')
  const planner=at('dialog.ew-planner')
  const shared=planner.locator('.sv-social')
  await planner.locator('.ep-poster img').waitFor()
  assert.equal(await shared.getAttribute('data-network'),'linkedin')
  assert.equal(await shared.locator('.svp-user').innerText(),await post.locator('.svp-user').innerText())
  assert.equal(await shared.locator('.sv-social-copy').textContent(),sample)
  assert.equal(await planner.locator('.ep-channels [aria-pressed=true]').count(),0)
  await shot('planner-linkedin')
  await page.keyboard.press('Escape')
  await planner.waitFor({state:'hidden'})
  await page.waitForFunction(async()=>{
    const [row]=await (await fetch('/api/projects')).json()
    return (await (await fetch('/api/projects/'+row.id)).json()).pages[0].channelCaptions?.en?.linkedin?.includes('Saturday')
  })
  const [row]=await api('projects')
  const stored=(await api('projects/'+row.id)).pages[0]
  assert.equal(stored.en.caption,'Shared page introduction')
  assert.equal(stored.channelCaptions.en.linkedin,sample)
  assert.equal(stored.channelCaptions.en.facebook,'See our coastal guide on facebook! #Lomé')
  for(const [width,height] of [[320,568],[390,844],[768,1024],[910,414],[1101,740],[1440,950]]){
    await page.setViewportSize({width,height})
    await page.emulateMedia({colorScheme:width===390||width===1440?'dark':'light'})
    for(const name of names){
      await network.selectOption(name)
      await waitFrames(page)
      const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll('.sv-papers,.sv-delivery,.svp-tools,.sv-social,.svp-post,.svp-actions,.svp-media')).filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className))
      assert.deepEqual(overflow,[],name+' at '+width+' '+overflow.join(','))
      if(['linkedin','instagram','tiktok'].includes(name)&&(width===390||width===1440))await shot(name+'-'+width)
    }
  }
  await network.selectOption('tiktok')
  await format.selectOption('movie')
  await click('Play preview',post)
  await page.waitForFunction(()=>Number(document.querySelector('.sv-publish-movie canvas')?.dataset.frame)>5)
  await click('Pause preview',post)
  await shot('post-movie')
  await click('Rewind preview',post)
  await post.locator('canvas[data-frame="0"]').waitFor()
  await page.setViewportSize({width:320,height:640})
  await click('Edit post text')
  await caption.waitFor()
  await waitFrames(page)
  assert.ok(await caption.evaluate(node=>node===document.activeElement))
  await click('Back to post',at('.sv-ribbon'))
  await at('.wr-caption-studio').waitFor({state:'hidden'})
  await click('Play preview',post)
  await click('Pause preview',post)
  assert.deepEqual(await api('deliveries'),[])
  console.log('12 network previews in 72 layouts, persisted variants, caption order, folding, carousel, motion and unselected Planner handoff verified.')
})
