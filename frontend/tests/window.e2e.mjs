// Verify the release UI against a deterministic window port. Real OS tests
// remain separate. No requests leave the browser in this suite.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const work = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(work, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const mock = `
let large = false
window.calls = []
window.queue=[{id:'one',auto:true,status:'queued'}]
window.queueWrites=0
export const Events = {On:(name,cb)=>{ window.onSystemClose=cb;return ()=>{} }}
export const Window = {
 Minimise:async()=>window.calls.push('minimise'),
 IsMaximised:async()=>large,
 ToggleMaximise:async()=>{large=!large;window.calls.push(large?'maximise':'restore')},
 Close:async()=>window.calls.push('close')
}
export const Call = {ByName:async(name,method,path)=>{
 if(name==='main.Bridge.SetCloseGuard') {window.calls.push('guard-'+method);return}
 if(method==='PUT') window.calls.push('saved')
 if(path.startsWith('/api/deliveries') && method!=='GET')window.queueWrites++
 const rows = path==='/api/kits'?{brand:null,packs:[]}:path==='/api/billing'?{tier:'free',configured:false,preview:true}:path==='/api/deliveries' ? window.queue : method==='GET' ? [] : {revision:1}
 return {status:200,headers:{},body:JSON.stringify(rows)}
}}
`
try {
  const page = await browser.newPage({ viewport: { width: 1380, height: 900 } })
  page.setDefaultTimeout(14000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (route) => {
    const { pathname: path, hostname } = new URL(route.request().url())
    if (hostname !== 'wails.localhost') return route.abort()
    if (/^\/assets\/dist-[\w-]+\.js$/.test(path))
      return route.fulfill({ contentType: 'text/javascript', body: mock })
    await route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) })
  })
  await page.goto('https://wails.localhost/?host=desktop#advanced')
  await page.getByRole('button', { name: 'Announcement', exact: true }).click()
  await page.getByRole('button', { name: 'Use template', exact: true }).click()
  const button = (title) => page.getByTitle(title, { exact: true })
  await button('Saved locally · Ctrl+S').waitFor()
  await page.locator('canvas[width="1080"]').first().waitFor()
  await page.screenshot({ path: work + '/window.png' })
  await button('Minimise window').click()
  await button('Maximise window').click()
  await button('Restore window').click()
  await page.setViewportSize({ width: 820, height: 530 })
  await page.screenshot({ path: work + '/compact.png' })
  assert.equal(await page.locator('.top').evaluate((el) => el.scrollWidth === el.clientWidth), true)
  assert.equal(
    await page
      .locator('.top .grow')
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--wails-draggable').trim()),
    'drag',
  )
  await page.getByLabel('Project name').fill('December')
  await button('Close window').click()
  await page.getByText('Keep open', { exact: true }).click()
  assert.equal(await page.getByLabel('Project name').inputValue(),'December')
  assert.equal(await page.evaluate(()=>window.queueWrites),0)
  assert.deepEqual(await page.evaluate(()=>window.queue),[{id:'one',auto:true,status:'queued'}])
  assert.equal(await page.evaluate(()=>window.calls.includes('close')),false)
  await page.evaluate(() => window.onSystemClose())
  await page.getByText('Close anyway', { exact: true }).click()
  await page.waitForFunction(() => window.calls.at(-1) === 'close')
  assert.deepEqual(await page.evaluate(() => window.calls), [
    'guard-true',
    'saved',
    'minimise',
    'maximise',
    'restore',
    'saved',
    'guard-false',
    'close',
  ])
  await page.goto('https://wails.localhost/#advanced')
  await page.locator('.top').waitFor()
  assert.equal(await page.locator('.win-controls').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Custom title bar, save-before-close, native close request, queue warning and mobile exclusion passed with a mock host.',
  )
} finally {
  await browser.close()
}
