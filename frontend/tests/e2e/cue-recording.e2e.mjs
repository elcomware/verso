// Synthetic, local WAV fixtures. The gallery copy must start without audio.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { addAudio } from '../helpers/audio-tracks.mjs'

const url='http://127.0.0.1:'+(process.env.STUDIO_PORT||7891)
const buffer=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',
  'anoisesrc=duration=0.12:sample_rate=24000:amplitude=0.1:seed=17','-f','wav','pipe:1'])
const takes=Array.from({length:54},(_,i)=>({name:'Take '+(i+1)+'.wav',mimeType:'audio/wav',buffer}))
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER||undefined})
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'})
page.setDefaultTimeout(30000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
try{
  await page.goto(url+'/#videos')
  await page.locator('.cg-card[data-template="wheel"]').click()
  await page.locator('.cg-selected').getByRole('button',{name:'Open a copy'}).click()
  await page.locator('.pm-root').waitFor()
  await page.getByRole('button',{name:'Audio settings',exact:true}).click()
  await addAudio(page,'Voiceover')
  const source=page.locator('.pm-audio-source')
  const input=source.locator('input[data-cue-recordings]')
  await source.getByRole('button',{name:'Match recordings to captions'}).waitFor()
  await input.setInputFiles(takes.slice(0,-1))
  await page.getByText('Choose exactly 54 audio files.',{exact:true}).waitFor()
  assert.equal(await page.locator('.pm-sound').count(),0)
  await input.setInputFiles(takes)
  await page.locator('.pm-sound[data-slot="voice"] svg').waitFor()
  assert.equal(await page.locator('.pm-sound').count(),1)
  await source.getByText('Narration.wav',{exact:true}).first().waitFor({state:'attached'})
  const permission=source.getByRole('checkbox',{name:/I own this recording/})
  await permission.waitFor()
  assert.equal(await permission.isChecked(),false)
  assert.deepEqual(errors,[])
  console.log('Rejected missing take and added one unapproved voiceover from 54 caption recordings.')
}finally{await browser.close()}
