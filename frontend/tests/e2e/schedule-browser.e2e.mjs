// Run with bash packaging/checks/acceptance.sh home-releases on a fresh local profile.
// Exercise the real service's manual queue. No credentials or public posting.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const out = process.env.STUDIO_RESULTS || 'test-results/home-releases'
await mkdir(out, {recursive:true})
const browser = await chromium.launch({ executablePath:process.env.STUDIO_BROWSER || undefined })
try {
  const page = await browser.newPage({viewport:{width:1440,height:950},timezoneId:'Africa/Lome',hasTouch:true})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const queue = async () => (await page.request.get(url + '/api/deliveries')).json()
  const home = page.locator('.sh-home')
  const button = (name, root = home) => root.getByRole('button',{name,exact:true})
  const jobs = home.locator('.ag-job')
  const dialog = page.getByRole('dialog')
  const select = (name, value) => home.getByLabel(name,{exact:true}).selectOption(value)
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path:out + '/' + name + '.png', animations:'disabled'})
  }
  assert.deepEqual(await queue(), [])
  await page.goto(url + '/#home')
  await home.getByText('No releases scheduled').waitFor()
  assert.equal(await home.locator('.sv-shortcuts,.sv-write,.ws-open,.ag-job,canvas').count(), 0)
  await shot('empty')
  await button('Publishing settings').click()
  await dialog.waitFor()
  assert.equal(await dialog.getByRole('button',{name:/examples when empty/}).count(),0)
  await button('Close',dialog).click()
  // The bundled sample schedule is retired. An empty workspace stays empty.
  assert.equal(await home.getByRole('button',{name:'View sample schedule'}).count(), 0)
  assert.equal(await home.locator('.ag-sample').count(), 0)
  assert.deepEqual(await queue(), [])

  const photo = async file => 'data:image/jpeg;base64,' + (await readFile('../assets/builtin/images/studio/' + file + '.jpg')).toString('base64')
  const images = await Promise.all(['hero','audio','veil'].map(photo))
  const titles = ['Coastal Forms', 'Sound in focus', 'Summer collection']
  const year = new Date().getUTCFullYear() + 2
  for(let i = 1; i <= 38; i++) {
    const title = titles[(i - 1) % 3]
    const body = {
      id:'release-' + i, project:title + ' · ' + i, channel:i % 2 ? 'linkedin' : 'instagram', auto:false,
      scheduledAt:new Date(Date.UTC(year,2,4,9,i)).toISOString(),
      caption:'Explore the new collection in our spring issue from Lomé.', alt:title,
      image:images[(i - 1) % 3], timeZone:'Africa/Lome',
    }
    const response = await page.request.post(url + '/api/deliveries',{data:body})
    assert.ok(response.ok(), 'Unable to queue manual release ' + i)
  }
  for (const route of ['home','planner']){
    await page.goto(url+'/#'+route)
    await page.reload()
    const agenda=page.locator('.agenda')
    const rows=agenda.locator('.ag-job')
    const field=name=>agenda.getByLabel(name,{exact:true})
    const tap=name=>agenda.getByRole('button',{name,exact:true}).click()
    if(route==='planner')await tap('Queue')
    await rows.first().waitFor()
    assert.equal(await rows.count(),12)
    await field('Releases per page').selectOption('6')
    assert.equal(await rows.count(),6)
    await tap('Page 2')
    assert.match(await rows.first().innerText(),/Coastal Forms · 7/)
    await field('Go to page').fill('7')
    await field('Go to page').press('Enter')
    assert.equal(await rows.count(),2)
    const filters=async change=>{
      if(route==='home')await agenda.getByRole('button',{name:/^Filters/}).click()
      await change()
      if(route==='home')await tap('Apply filters')
    }
    await filters(()=>field('Sort releases').selectOption('latest'))
    assert.match(await rows.first().innerText(),/Sound in focus · 38/)
    await shot(route+'-sorted')
    await filters(()=>field('Search releases').fill('lome'))
    assert.equal(await rows.count(),6)
    await filters(async()=>{
      await field('Search releases').fill('coastal')
      await field('Channel').selectOption('linkedin')
    })
    await agenda.getByText('1–6 of 7').waitFor()
    await shot(route+'-filtered')
    await filters(()=>field('Search releases').fill('not found'))
    assert.equal(await rows.count(),0)
    await filters(async()=>{
      await field('Search releases').fill('')
      await field('Channel').selectOption('')
    })
    await page.setViewportSize({width:320,height:690})
    await shot(route+'-mobile')
    assert.ok(await agenda.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
    await page.setViewportSize({width:1440,height:950})
  }
  assert.deepEqual(errors,[])
  console.log('Home and Planner verified on 38 manual posts on one date, narrow screens, search, combination filters, direct page jumps and date sorting.')
}finally{await browser.close()}
