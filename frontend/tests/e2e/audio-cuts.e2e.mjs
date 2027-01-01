// Test the inspector workflow independently from the timeline's drag edits.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
const out = process.env.STUDIO_RESULTS || 'test-results/audio-cuts'
await mkdir(out, { recursive:true })
const testNames = ['First','Second','Third'].map((name, i) => {
  const path = out + '/' + name + '.wav'
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','anoisesrc=duration=2:amplitude=0.04:sample_rate=48000:seed='+(i+3),'-y',path])
  return path
})
const browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
const page = await browser.newPage({viewport:{width:1366,height:824}})
page.setDefaultTimeout(15000)
const errors=[]
page.on('pageerror', e=>errors.push(e.message))
const mixer = page.locator('.pm-mixer')
const control = name => mixer.getByRole('button',{name,exact:true})
const lanes = n => page.waitForFunction(n=>document.querySelectorAll('.pm-sound').length===n,n)
const label = name => mixer.getByLabel(name,{exact:true})
const shot = file => page.screenshot({path:out+'/'+file+'.png',animations:'disabled'})
try {
  await page.goto('http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)+'/#motion')
  const upload = page.waitForEvent('filechooser')
  await page.locator('.sv-ribbon').getByRole('button',{name:'Import media',exact:true}).click()
  await page.getByRole('dialog',{name:'Import media',exact:true}).getByRole('button',{name:'Upload audio',exact:true}).click()
  await (await upload).setFiles(testNames.slice(0,2))
  await lanes(2)
  await page.locator('.pm-ruler').press('PageUp')
  assert.equal(await control('Split audio at playhead').count(),0)
  assert.equal(await control('Undo audio edit').count(),0)
  await page.locator('.pm-controls').getByRole('button',{name:'Split audio here',exact:true}).click()
  await lanes(3)
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await lanes(2)
  await control('Enter exact audio cut points').click()
  await label('From (s)').fill('0.25')
  await label('To (s)').fill('1.25')
  await shot('cut')
  await control('Remove 1 s').click()
  await mixer.getByText(/Second · Cut\.wav/).first().waitFor({state:'attached'})
  await control('Join audio').click()
  await shot('join')
  await control('Join into one track').click()
  await lanes(1)
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await lanes(2)
  await control('Join audio').click()
  await label('File to append').setInputFiles(testNames[2])
  const approve = label('I have permission to use this file.')
  await approve.waitFor()
  assert.equal(await control('Join into one track').isEnabled(), false)
  await approve.check()
  await control('Join into one track').click()
  await mixer.getByText(/Second · Cut · Joined\.wav/).first().waitFor({state:'attached'})
  await lanes(2)
  await page.getByRole('button',{name:'Undo',exact:true}).first().click()
  await mixer.getByText(/Second · Cut\.wav/).first().waitFor({state:'attached'})
  assert.deepEqual(errors,[])
  console.log('Multiple audio imports, split, ripple cut, two join modes, upload permission and undo passed.')
} catch(e) {
  await shot('failure')
  console.error(errors,(await page.locator('body').innerText()).slice(-1100))
  throw e
} finally {
  await browser.close()
}
