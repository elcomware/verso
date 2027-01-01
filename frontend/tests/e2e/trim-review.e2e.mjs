import { execFileSync } from 'node:child_process'
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { saveLocal } from '../helpers/save-local.mjs'
const out = process.env.STUDIO_RESULTS
const base = 'http://127.0.0.1:' + process.env.STUDIO_PORT
await mkdir(out, { recursive: true })
const file = out + '/trim.webm'
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=s=320x240:r=30:d=4',
  '-c:v',
  'libvpx',
  '-threads',
  '2',
  '-deadline',
  'realtime',
  file,
])
const browser = await chromium.launch({
  executablePath: process.env.STUDIO_BROWSER || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      colorScheme: theme,
      viewport: { width: 1480, height: 960 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(base + '/')
        ? r.continue()
        : r.abort(),
    )
    const button = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
    const shot = async (id) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: out + '/' + id + '-' + theme + '.png', animations: 'disabled' })
      console.log(theme, id)
    }
    await page.goto(base + '/#videos')
    await button('Blank video', page.locator('.new-title')).click()
    await page.locator('.sv-modes [data-stage="video"]').click()
    const clips = page.locator('.pm-clip')
    await page.locator('input[type=file][aria-label="Import clip"]').setInputFiles(file)
    await openVideoGroups(page, 'Clip timing')
    const start = page.getByLabel('Trim start', { exact: true })
    await start.waitFor()
    const open = button('Open clip trimmer',page.locator('.pm-options'))
    const dialog = page.getByRole('dialog', { name: 'Trim clip' })
    const inspector=page.locator('.pm-options')
    await button('Crop video',inspector).click()
    await inspector.getByLabel('Zoom',{exact:true}).first().waitFor()
    await button('Cut video',inspector).click()
    await openVideoGroups(page,'Clip timing')
    await button('Open clip trimmer',inspector).click()
    const first = dialog.getByLabel('In point', { exact: true })
    const last = dialog.getByLabel('Out point', { exact: true })
    const handle = dialog.getByLabel('Start handle')
    const box = await handle.boundingBox()
    await page.mouse.move(box.x + 7, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2, { steps: 8 })
    await page.mouse.up()
    assert.ok(+(await first.inputValue()) >= 0.8)
    await dialog.getByLabel('End handle').press('ArrowLeft')
    assert.equal(+(await last.inputValue()), 3.9)
    await button('Reset', dialog).click()
    assert.equal(+(await first.inputValue()), 0)
    await first.fill('1')
    await button('Cancel', dialog).click()
    assert.equal(+(await start.inputValue()), 0)
    await open.click()
    await first.fill('0.5')
    await last.fill('1')
    assert.ok(await button('Apply trim', dialog).isDisabled())
    await last.fill('3.5')
    await dialog.locator('video').waitFor()
    await dialog.locator('canvas[data-ready=true]').waitFor()
    await button('Play selection', dialog).click()
    await page.waitForFunction(() => document.querySelector('.vm-screen video')?.currentTime > 0.6)
    await button('Pause', dialog).click()
    assert.deepEqual(await dialog.locator('.vm-range time').allTextContents(),['00:00.50','00:03.50'])
    assert.equal(await dialog.locator('.vm-range output').innerText(),'3.00 s selected')
    await shot('video-trim')
    await page.setViewportSize({width:390,height:844})
    assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1))
    await page.setViewportSize({width:1480,height:960})
    await button('Apply trim', dialog).click()
    assert.equal(+(await start.inputValue()), 0.5)
    assert.equal(+(await page.getByLabel('Clip length', { exact: true }).inputValue()), 3)
    assert.equal(await clips.count(), 1)
    await saveLocal(page, false)
    const projects = await (await page.request.get(base + '/api/projects')).json()
    const saved = await (await page.request.get(base + '/api/projects/' + projects[0].id)).json()
    assert.equal(saved.pages[0].timing.source.seconds, 4)
    assert.equal(saved.pages[0].timing.start, 0.5)
    assert.equal(saved.pages[0].duration, 3)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
