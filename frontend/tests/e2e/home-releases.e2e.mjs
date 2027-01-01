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
  // The bundled sample schedule is retired. An empty workspace stays empty.
  assert.equal(await home.getByRole('button',{name:'View sample schedule'}).count(), 0)
  assert.equal(await home.locator('.ag-sample').count(), 0)
  assert.deepEqual(await queue(), [])

  const photo = async file => 'data:image/jpeg;base64,' + (await readFile('../assets/builtin/images/studio/' + file + '.jpg')).toString('base64')
  const images = await Promise.all(['hero','audio','veil'].map(photo))
  const titles = ['Coastal Forms', 'Sound in focus', 'Summer collection']
  const year = new Date().getUTCFullYear() + 2
  for(let i = 1; i <= 15; i++) {
    const title = titles[(i - 1) % 3]
    const body = {
      id:'release-' + i, project:title + ' · ' + i, channel:i % 2 ? 'linkedin' : 'instagram', auto:false,
      scheduledAt:new Date(Date.UTC(year,2,i,10,30)).toISOString(),
      caption:'Explore the new collection in our spring issue.', alt:title,
      image:images[(i - 1) % 3], timeZone:'Africa/Lome',
    }
    const response = await page.request.post(url + '/api/deliveries',{data:body})
    assert.ok(response.ok(), 'Unable to queue manual release ' + i)
  }
  await page.reload()
  await button('Actions for Coastal Forms · 1').waitFor()
  assert.equal(await jobs.count(), 12)
  assert.equal(await home.locator('.ag-sample').count(), 0)
  const lead = home.locator('.ag-preview img')
  await lead.waitFor()
  const tile = jobs.first().locator('.ag-thumb img')
  await tile.evaluate(img => img.decode())
  const dims = await tile.evaluate(img => [img.naturalWidth, img.naturalHeight])
  assert.deepEqual(dims, [44,54], 'A release row retained the full-size photograph')
  assert.equal(await lead.getAttribute('src'), images[0], 'Social preview must retain the original')
  console.log('List thumbnail', dims.join('x'), 'and unmodified preview verified.')
  const checkOrder=async (network, captionFirst) => {
    const post=home.locator('.ag-preview .sv-social[data-network="'+network+'"]')
    const image=post.locator('.svp-media img')
    await image.evaluate(img=>img.decode())
    const caption=post.locator('.sv-social-copy')
    assert.match(await caption.innerText(),/spring issue/)
    const [a,b]=await Promise.all([image.boundingBox(),caption.boundingBox()])
    assert.ok(captionFirst?b.y+b.height<=a.y:a.y+a.height<=b.y,network+' reading order')
  }
  await checkOrder('linkedin',true)
  await shot('releases')
  await jobs.nth(1).locator('.ag-pick').click()
  await checkOrder('instagram',false)
  await page.emulateMedia({colorScheme:'dark'})
  await page.locator('html[data-theme=dark]').waitFor()
  await shot('instagram-dark')
  await page.emulateMedia({colorScheme:'light'})
  await button('Later posts').click()
  assert.equal(await jobs.count(), 3)
  await button('Actions for Summer collection · 15').click()
  await button('Reschedule',dialog).click()
  const newTime = year + '-04-07T11:30'
  await dialog.getByLabel('Date',{exact:true}).fill(newTime.split('T')[0])
  await dialog.getByLabel('Time',{exact:true}).fill(newTime.split('T')[1])
  await button('Save time',dialog).click()
  await home.getByText('New delivery time saved.').waitFor()
  const moved = await queue()
  const replacement = moved.find(d => d.id === 'release-15').replacedBy
  assert.equal(moved.find(d => d.id === replacement).localTime, newTime)
  await button('Filters').click()
  await select('Delivery status','scheduled')
  await select('Channel','linkedin')
  await button('Apply filters',dialog).click()
  assert.equal(await jobs.count(), 8)
  await page.setViewportSize({width:320,height:680})
  await page.evaluate(() => document.querySelector('.ss-body').scrollTo(0,0))
  await page.locator('.ws-dock').waitFor()
  await shot('filtered-mobile')
  assert.ok(await home.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await button('Actions for Summer collection · 15').tap()
  await button('Cancel delivery',dialog).tap()
  await button('Confirm cancellation',dialog).tap()
  await home.getByText('Delivery cancelled.').waitFor()
  assert.equal((await queue()).find(d => d.id === replacement).status, 'cancelled')
  await button('Filters (1)').click()
  await select('Delivery status','cancelled')
  await button('Apply filters',dialog).click()
  await page.waitForFunction(() => document.querySelectorAll('.ag-job').length === 2)
  await button('Calendar').tap()
  await home.getByLabel('Go to date',{exact:true}).fill(year + '-04-07')
  await button('Agenda').tap()
  assert.equal(await jobs.count(), 1)
  await home.locator('.ag-pick').tap()
  await dialog.waitFor()
  await button('Close',dialog).tap()
  await button('My projects',page.locator('.ws-dock')).tap()
  await page.locator('.ws-project').waitFor()
  assert.equal(await page.locator('.agenda').count(), 0)
  assert.equal(await page.locator('.ws-project .sv-shortcuts button').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Home lists real manual releases across pages. Filters, rescheduling, cancellation, mobile preview and library separation passed.')
} finally {
  await browser.close()
}
