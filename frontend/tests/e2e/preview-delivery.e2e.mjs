// Full preview-to-queue comparison. Isolated loopback server, zero connectors.
import assert from 'node:assert/strict'
import { measure, url, waitFrames } from '../helpers/bench-profile.mjs'

await measure(async page => {
  const api = async path => (await page.request.get(url+'/api/'+path)).json()
  const networks = await api('channels')
  assert.equal(networks.length,11)
  assert.ok(networks.every(item=>!item.connected&&!item.accounts?.length))
  assert.deepEqual(await api('deliveries'),[])
  const planner = page.locator('dialog.ew-planner')
  const preview = planner.locator('.sv-social')
  const button = (name,root=page) => root.getByRole('button',{name,exact:true})
  const text = id => 'Light and colour in Lomé · '+id+'\n#OpenStudio'
  const alt = 'The first page of a design guide'
  await page.goto(url+'/?start=post#canvas')
  await page.locator('.sv-modes button[data-stage=publish]').click()
  const select=page.getByLabel('Preview network',{exact:true})
  await page.locator('.sv-inspector summary[aria-label="Caption"]').click()
  const edit=page.getByRole('textbox',{name:'Post caption',exact:true})
  const visible=page.locator('.sv-publish .sv-social')
  for (const {id} of networks){
    await select.selectOption(id)
    await edit.fill(text(id))
    await waitFrames(page)
    assert.equal(await visible.getAttribute('data-network'),id)
    assert.ok((await visible.locator('.sv-social-copy').textContent()).endsWith(text(id)))
  }
  await page.locator('.sv-inspector summary[aria-label="Image description"]').click()
  await page.getByRole('textbox',{name:'Alternative text',exact:true}).fill(alt)
  await select.selectOption('linkedin')
  await button('Publish or queue').click()
  const img=preview.locator('.ep-poster img')
  await img.waitFor()
  assert.equal(await preview.getAttribute('data-network'),'linkedin')
  const choose=planner.getByLabel('Preview destination',{exact:true})
  const posts = new Map()
  const more=planner.getByRole('button',{name:/^More networks/})
  if(await more.isVisible())await more.click()
  for (const {id,name} of networks){
    await button(name,planner.locator('.ep-channels')).click()
    if(await choose.count())await choose.selectOption(id)
    else await planner.getByText('Preview: '+name,{exact:true}).waitFor()
    await waitFrames(page)
    assert.equal(await preview.getAttribute('data-network'),id)
    assert.ok((await preview.locator('.sv-social-copy').textContent()).endsWith(text(id)))
    assert.equal(await img.getAttribute('alt'),alt)
    posts.set(id, await img.getAttribute('src'))
  }
  assert.equal(await planner.locator('.ep-channels [aria-pressed=true]').count(),11)
  assert.deepEqual(await api('deliveries'),[])
  await button('Add to queue',planner).click()
  await planner.getByText(/Added to the queue/).waitFor()
  const jobs = await api('deliveries')
  assert.equal(jobs.length,11)
  assert.equal(new Set(jobs.map(j=>j.channel)).size,11)
  for (const job of jobs){
    assert.equal(job.status,'manual')
    assert.ok(!job.auto && !job.receipt)
    assert.equal(job.caption,text(job.channel))
    assert.equal(job.alt,alt)
    const image=(await api('deliveries/'+job.id+'/media')).image
    assert.ok(image===posts.get(job.channel),'Attachment differs from the preview for '+job.channel)
  }
  for (const {id} of networks){
    const row=planner.getByRole('article').filter({hasText:text(id).split('\n')[0]})
    await button('Cancel delivery',row).click()
    await button('Confirm cancellation',row).click()
    await row.getByText('Cancelled',{exact:true}).waitFor()
  }
  const closed=await api('deliveries')
  assert.equal(closed.length,11)
  assert.ok(closed.every(item=>item.status==='cancelled'&&!item.auto&&!item.receipt))
  assert.equal((await api('deliveries/due')).due,0)
  console.log('11 unique captions matched their previews. All JPEG bytes and alternative descriptions matched exactly. No sends. All manual jobs cancelled.')
})
