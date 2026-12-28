// Local free catalogue only. No external media or provider credentials.
import { mkdir, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/pack-media'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: {width: 1440, height: 930} })
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', e => errors.push(e.message))
const btn = name => page.getByRole('button',{name,exact:true}).first()
const tap = async name => btn(name).click()
const get = async path => (await page.request.get(app + '/api/' + path)).json()
const list = async () => (await get('pack-media')).packs[0].items
const validate = async (id) => {
  const result = await page.locator('.pack-store,.pd,.pd-layout,.pd-main,.pd-summary,.pd-nav,.pd-row,.pd-item,.pd-between,.pd-tile,.pd-list,.pd-select,.pd-grid').evaluateAll(nodes =>
    nodes.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.scrollWidth,n.clientWidth]))
  assert.deepEqual(result,[],id)
  await page.screenshot({path: out+'/'+id+'.png'})
}
try {
  await page.goto(app+'/#packs')
  await tap('Media packs')
  await page.locator('.pd-tile img').nth(5).waitFor()
  assert.equal((await list()).length,8)
  assert.ok((await list()).every(a=>a.received===0&&!a.installed))
  await page.evaluate(()=>document.fonts.ready)
  await validate('browse')
  const searchItems = page.getByRole('searchbox', {name:'Search items'})
  await searchItems.fill('textures geometrique vagues')
  assert.equal(await page.locator('.pd-tile').count(), 1)
  await page.locator('.pd-tile').getByText('Lagoon').waitFor()
  await page.locator('.pd-summary').getByText(/Paper textures.*Geometric art/).waitFor()
  await searchItems.fill('fonds architecture')
  assert.equal(await page.locator('.pd-tile').count(), 2)
  await tap('Open full preview')
  await page.getByRole('dialog',{name:'Arcade'}).waitFor()
  await tap('Next item')
  await page.getByRole('dialog',{name:'Steps in sunlight'}).waitFor()
  assert.equal(await btn('Next item').isDisabled(),true)
  await tap('Close')
  await searchItems.fill('video')
  assert.equal(await page.locator('.pd-tile').count(), 0)
  await searchItems.fill('jpg')
  assert.equal(await page.locator('.pd-tile').count(), 6)
  await searchItems.fill('')
  await tap('Next items')
  assert.equal(await page.locator('.pd-tile').count(),2)
  await tap('Lagoon')
  await tap('Open full preview')
  await page.locator('dialog .pd-zoom img').waitFor()
  assert.ok((await page.locator('dialog .pd-dialog').innerText()).includes('8 / 8'))
  await tap('Previous item')
  await page.getByRole('dialog',{name:'Still forms'}).waitFor()
  await tap('Previous item')
  await page.getByRole('dialog',{name:'Apricot halo'}).waitFor()
  await tap('Next item')
  await page.getByRole('dialog',{name:'Still forms'}).waitFor()
  await tap('Close')
  await tap('View licence & renewal')
  await page.getByText(/No payment or renewal/).waitFor()
  await tap('Back to previews')
  await tap('Previous items')
  await tap('Ochre horizon')
  for(const width of [320,360,768,1280]){
    await page.setViewportSize({width,height:850})
    await validate('browse-'+width)
  }
  await tap('Choose items')
  const check = name => page.getByRole('checkbox',{ name,exact:true })
  assert.ok(await check('Ochre horizon').isChecked())
  await check('Arcade').check()
  for(const width of [320,360,768,1280]){
    await page.setViewportSize({width,height:850})
    await validate('install-'+width)
  }
  let release
  let started
  const wait = new Promise(resolve=>{release=resolve})
  const first = new Promise(resolve=>{started=resolve})
  await page.route('**/api/pack-media/step',async route=>{
    started()
    await wait
    await route.continue()
  },{times:1})
  await tap(/^Install · /)
  await first
  await tap('Pause')
  release()
  await page.getByText(/Paused. Your progress/).waitFor()
  assert.equal((await list())[0].received,256*1024)
  assert.ok((await list()).every(a=>!a.installed))
  await page.reload()
  await page.locator('.pd-nav').getByRole('button',{name:'My purchases'}).click()
  await tap(/^Select paused items/)
  assert.ok(await check('Ochre horizon').isChecked())
  assert.ok(await check('Arcade').isChecked(), 'A paused selection must retain files that have not started')
  await tap(/^Resume · /)
  await page.getByText(/Selection installed/).waitFor()
  assert.deepEqual((await list()).filter(a=>a.installed).map(a=>a.id),['horizon','arches'])
  await tap('Use in post')
  await page.locator('.pe-board').waitFor()
  await saveLocal(page)
  const doc = await get('projects/'+(await get('projects'))[0].id)
  assert.match(doc.pages[0].layers[0].photo,/^data:image\/jpeg;base64,/)
  await page.goto(app+'/#packs')
  await tap('Storage')
  await page.getByText(/Pinned to/).waitFor()
  assert.ok(await check('Ochre horizon').isDisabled())
  await check('Arcade').check()
  for(const width of [320,360,768,1280]){
    await page.setViewportSize({width,height:850})
    await validate('storage-'+width)
  }
  await tap(/^Review removal/)
  await tap('Cancel')
  assert.equal((await list()).filter(a=>a.installed).length,2)
  await tap(/^Review removal/)
  await tap('Remove copies')
  await page.getByText(/freed. Your licence/).waitFor()
  assert.equal((await list()).filter(a=>a.installed).length,1)
  assert.deepEqual(await get('projects/'+doc.id),doc)
  await tap('Restore purchases')
  await page.getByText(/Sign in online to verify/).waitFor()
  // Exercise the same media policy as the real installation using only
  // synthetic, silent previews. No optional catalogue or entitlement needed.
  const make = async (name, source, ...encoder) => {
    const path = out + '/' + name
    execFileSync('ffmpeg', ['-v','error','-y','-f','lavfi','-i',source,'-t','1',...encoder,path])
    return (await readFile(path)).toString('base64')
  }
  const samples = {
    audio: await make('silent.wav','anullsrc=r=8000:cl=mono','-c:a','pcm_s16le'),
    video: await make('color.mp4','color=blue:size=120x160:rate=15','-c:v','libx264','-threads','1','-pix_fmt','yuv420p'),
  }
  const catalogue = await get('pack-media')
  const pack = catalogue.packs[0]
  pack.items = ['audio','video'].map((id,i) => ({
    ...pack.items[i], id, name:'Sample '+id, mime:i?'video/mp4':'audio/wav', installed:false, received:0,
  }))
  await page.route('**/api/pack-media', route => route.fulfill({json:catalogue}))
  await page.route('**/api/pack-media/preview?*', route => {
    const id = new URL(route.request().url()).searchParams.get('item')
    return route.fulfill({json:{bytes:samples[id]}})
  })
  await page.evaluate(() => {
    window.released = []
    window.videoSources = []
    // Even a single render of the previous audio URL as video can abort play().
    new MutationObserver(entries => {
      for (const entry of entries) {
        for (const element of entry.addedNodes) {
          if (element instanceof HTMLVideoElement) window.videoSources.push(element.src)
        }
      }
    }).observe(document.body, { subtree:true, childList:true })
    const revoke = URL.revokeObjectURL.bind(URL)
    URL.revokeObjectURL = url => { window.released.push(url); revoke(url) }
  })
  const play = selector => page.locator(selector).evaluate(async player => {
    player.muted = true
    await player.play()
    player.pause()
    if (!(player.duration > 0)) throw Error('Missing preview duration')
    return player.src
  })
  await tap('Built-in styles')
  await tap('Media packs')
  const audio = await play('.pd-hero audio')
  assert.match(audio,/^blob:/)
  await tap('Sample video')
  await page.locator('.pd-hero video').waitFor()
  assert.equal(await page.evaluate(src => window.videoSources.includes(src), audio), false,
    'A new video preview must never use the previous audio URL')
  const video = await play('.pd-hero video')
  assert.match(video,/^blob:/)
  await tap('Open full preview')
  const enlarged = await play('.pd-zoom video')
  await tap('Close')
  await tap('Built-in styles')
  await page.waitForFunction(urls => urls.every(url=>window.released.includes(url)), [audio, video, enlarged])
  assert.deepEqual(errors,[])
  console.log('Eight previews, terms, selection, atomic pause/resume, local project, pin protection, removal, sign-in gate, media playback and URL cleanup passed.')
} catch(e) {
  console.error(errors,(await page.locator('body').innerText()).slice(-1200))
  await page.screenshot({path:out+'/failed.png'})
  throw e
} finally { await browser.close() }
