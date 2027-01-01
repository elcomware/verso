// Private synthetic stereo noise, never music. The AAC bridge is test-only.
// WebCodecs in Linux Chromium often exposes Opus encoding but no AAC encoder.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { addAudio, editAudio } from '../helpers/audio-tracks.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/audio-mix'
await mkdir(out, { recursive: true })
const ffmpeg = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input })
const recordings = ['Shoreline.wav', 'voice.wav'].map((name, i) => {
  const file = out + '/' + name
  // Deliberately louder leading half-second must disappear after trimming.
  const pan = i ? 'c0=0*c0|c1=c0' : 'c0=c0|c1=0*c0'
  ffmpeg([
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=amplitude=0.7:duration=3:seed=' +
      (81 + i) +
      ":sample_rate=48000,volume=0.25:enable='gte(t,0.45)',pan=stereo|" +
      pan,
    file,
  ])
  return file
})
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1366, height: 800 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(15000)
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const field = (name) => page.getByLabel(name, { exact: true })
const adjust = (name, n) => field(name).fill(String(n))
const permission = page.getByRole('checkbox', { name: /I own this recording/ })
const chooseFormat = async (name) => {
  await page.getByTitle('Export', { exact: true }).first().click()
  const mp4 = page.getByRole('button', { name: 'MP4 motion · Format', exact: true })
  await mp4.waitFor()
  assert.equal(await mp4.getAttribute('aria-pressed'), 'true')
  if (name === 'MP4 motion') return
  await mp4.click()
  await page.getByRole('group', { name: 'Export format' }).getByRole('button', { name }).click()
}
const checkReceiptClearance = async (controls) => {
  const receipt = page.locator('button.vm-job-chip')
  await receipt.waitFor()
  const [bounds, chip] = await Promise.all([controls.boundingBox(), receipt.boundingBox()])
  assert.ok(
    bounds.y + bounds.height <= chip.y + 1 && chip.y + chip.height <= page.viewportSize().height,
    'Export receipt must clear ' + controls,
  )
}
const download = async (name, path) => {
  const event = page.waitForEvent('download', { timeout: 90000 })
  await click(name)
  await (await event).saveAs(path)
  if (name === 'Save MP4') {
    const result = page.getByRole('dialog', { name: 'Video exported' })
    await result.getByRole('button', { name: 'Done', exact: true }).click()
    await result.waitFor({ state: 'hidden' })
    await checkReceiptClearance(page.locator('.pm-timeline'))
  }
}
async function exerciseCodec() {
  // Prefer the actual platform codec. Otherwise only replace the encoder backend,
  // feeding the application's real PCM blocks to FFmpeg and its raw AAC payloads
  // into the real EncodedAudioChunk API, muxer and download path.
  const supported = await page.evaluate(
    async () =>
      (
        await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          sampleRate: 48000,
          numberOfChannels: 2,
          bitrate: 128000,
        })
      ).supported,
  )
  if (supported) return 'device WebCodecs'
  await page.exposeFunction('testAAC', (input) => {
    const stream = ffmpeg(
      [
        '-f',
        'f32le',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-i',
        '-',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-f',
        'adts',
        '-',
      ],
      Buffer.from(input, 'base64'),
    )
    const units = []
    for (let i = 0; i < stream.length;) {
      assert.equal(stream[i], 255)
      const n = ((stream[i + 3] & 3) << 11) | (stream[i + 4] << 3) | (stream[i + 5] >> 5)
      assert.ok(n > 7 && i + n <= stream.length)
      units.push(stream.subarray(i + 7, i + n).toString('base64'))
      i += n
    }
    return units.slice(1) // drop FFmpeg encoder priming
  })
  await page.evaluate(() => {
    window.AudioEncoder = class {
      static async isConfigSupported(config) {
        return {
          supported:
            config.codec === 'mp4a.40.2' && config.numberOfChannels === 2 && config.sampleRate === 48000,
        }
      }
      constructor({ output }) {
        this.output = output
        this.blocks = []
      }
      configure(config) {
        this.config = config
      }
      encode(data) {
        const block = new Float32Array(data.numberOfFrames * 2)
        data.copyTo(block, { format: 'f32', planeIndex: 0 })
        this.blocks.push(btoa(String.fromCharCode(...new Uint8Array(block.buffer))))
      }
      async flush() {
        const packets = await window.testAAC(btoa(this.blocks.map((x) => atob(x)).join('')))
        const frame = (i) => Math.round((i * 1024e6) / 48000)
        packets.forEach((p, i) =>
          this.output(
            new EncodedAudioChunk({
              type: 'key',
              timestamp: frame(i),
              duration: frame(i + 1) - frame(i),
              data: Uint8Array.from(atob(p), (s) => s.charCodeAt(0)),
            }),
            i ? {} : { decoderConfig: { ...this.config, description: new Uint8Array([0x11, 0x90]) } },
          ),
        )
      }
      close() {}
    }
  })
  return 'test-only FFmpeg encoder via WebCodecs fixture'
}
try {
  await page.goto(url + '/#motion')
  await click('Video settings')
  await openVideoGroups(page, 'Clip timing')
  await adjust('Clip length', 3)
  await click('Audio settings')
  for (let i = 0; i < 2; i++) {
    const title = i ? 'Voiceover' : 'Music'
    await addAudio(page, title)
    await field('Import audio file').setInputFiles(recordings[i])
    await permission.waitFor()
    assert.equal(await permission.isChecked(), false)
    await chooseFormat('MP4 motion')
    await page
      .getByRole('alert')
      .filter({ hasText: 'Confirm permission in Audio → ' + title })
      .waitFor()
    assert.ok(await page.locator('.export-design').getByRole('button', { name: 'Save MP4' }).isDisabled())
    await page.getByTitle('Close export').click()
    await openVideoGroups(page, 'Volume & playback')
    await click('Mute for preview & export')
    await chooseFormat(/Portable backup/)
    await click('Save backup')
    await page
      .getByRole('alert')
      .filter({ hasText: 'Confirm permission in Audio → ' + title })
      .waitFor()
    await page.getByTitle('Close export').click()
    await click('Unmute track')
    await permission.check()
    await adjust('Volume', i ? 40 : 80)
    await openVideoGroups(page, 'Track timing')
    await adjust('Trim from start', 0.5)
    await adjust('Trim from end', 0.5)
    await adjust('Fade in', 0.5)
    await adjust('Fade out', 0.5)
    if (i) await adjust('Start at', 0.5)
  }
  // Balance the voice away from its only active channel. Its original
  // right-channel signal should now be halved in both MP4 encoders.
  await click('Mixer')
  await adjust('Pan · Voiceover',-50)
  await click('Close mixer')
  await saveLocal(page, false)
  await page.reload()
  await click('Audio settings')
  await editAudio(page, 'Music')
  await openVideoGroups(page, 'Audio source', 'Volume & playback')
  await permission.waitFor()
  assert.equal(await field('Volume').inputValue(), '80')
  await editAudio(page, 'Voiceover')
  await openVideoGroups(page, 'Volume & playback', 'Track timing')
  assert.equal(await field('Volume').inputValue(), '40')
  assert.equal(await field('Start at').inputValue(), '0.5')
  await click('Mixer')
  assert.equal(await field('Pan · Voiceover').inputValue(),'-50')
  await click('Close mixer')
  await click('Play')
  await click('Pause')
  await chooseFormat(/Portable backup/)
  const archive = out + '/pair.verso'
  await download('Save backup', archive)
  const files = unzipSync(new Uint8Array(await readFile(archive)))
  const info = JSON.parse(Buffer.from(files['manifest.json']))
  for (const [i, slot] of ['mix', 'voice'].entries()) {
    assert.deepEqual(info[slot], {
      gain: i ? 0.4 : 0.8,
      ...(i ? {pan:-.5} : {}),
      muted: false,
      approved: true,
      start: i ? 0.5 : 0,
      trimStart: 0.5,
      trimEnd: 0.5,
      fadeIn: 0.5,
      fadeOut: 0.5,
    })
    assert.deepEqual(Buffer.from(files[i ? 'media/voice' : 'media/audio']), await readFile(recordings[i]))
  }
  await page.reload()
  await page.locator('.pm-screen canvas').waitFor()
  const codec = await exerciseCodec()
  await chooseFormat('MP4 motion')
  const file = out + '/pair.mp4'
  await download('Save MP4', file)
  const [audio] = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_streams', '-of', 'json', file]),
  ).streams
  assert.equal(audio.codec_name, 'aac')
  assert.equal(audio.channels, 2)
  assert.ok(Math.abs(Number(audio.duration) - 3) < 0.05)
  const pcm = ffmpeg(['-i', file, '-vn', '-f', 's16le', '-'])
  function energy(channel, start, data=pcm) {
    let sum = 0
    for (let j = 0; j < 2400; j++)
      sum += Math.abs(data.readInt16LE((Math.floor(start * 48000) + j) * 4 + 2 * channel))
    return sum / 2400
  }
  const both = [energy(0, 1.2), energy(1, 1.2)]
  assert.ok(both[0] > both[1] * 3.2 && both[0] < both[1] * 5.2, JSON.stringify(both))
  for (let ch = 0; ch < 2; ch++) {
    const start = ch * 0.5
    const full = both[ch]
    assert.ok(full > 100)
    for (const t of [0.1, 1.85]) {
      const faded = energy(ch, start + t)
      assert.ok(faded > full * 0.05 && faded < full * 0.6, JSON.stringify({ ch, t, full, faded }))
    }
    assert.ok(energy(ch, start + 2.2) < 5)
  }
  assert.ok(energy(1, 0.2) < 5)
  // Master operates on the actual sum and is persisted; re-export at 50%.
  await click('Mixer')
  await page.getByLabel('Master gain',{exact:true}).fill('50')
  await click('Close mixer')
  await saveLocal(page,false)
  await chooseFormat('MP4 motion')
  await page.getByText('Master gain · 50%',{exact:true}).waitFor()
  const halfFile=out+'/half-master.mp4'
  await download('Save MP4',halfFile)
  const halfPCM=ffmpeg(['-i',halfFile,'-vn','-f','s16le','-'])
  for(const ch of [0,1]){
    const ratio=energy(ch,1.2,halfPCM)/both[ch]
    assert.ok(ratio>.39&&ratio<.61,JSON.stringify({ch,ratio}))
  }
  await page.reload()
  await page.locator('.pm-screen canvas').waitFor()
  await click('Mixer')
  assert.equal(await page.getByLabel('Master gain',{exact:true}).inputValue(),'50')
  await page.getByLabel('Master gain',{exact:true}).fill('100')
  await click('Close mixer')
  await saveLocal(page,false)
  // Exercise the installed codec path separately, without the fixture.
  await page.reload()
  await click('Audio settings')
  await editAudio(page, 'Music')
  await openVideoGroups(page, 'Audio source')
  await permission.waitFor()
  await editAudio(page, 'Voiceover')
  await openVideoGroups(page, 'Volume & playback')
  await click('Mute for preview & export')
  await chooseFormat('MP4 motion')
  const muted = out + '/muted-voice.mp4'
  await download('Save MP4', muted)
  const samples = ffmpeg(['-i', muted, '-vn', '-f', 's16le', '-'])
  let left = 0,
    right = 0
  for (let n = 48000; n < 72000; n++) {
    left += Math.abs(samples.readInt16LE(4 * n))
    right += Math.abs(samples.readInt16LE(4 * n + 2))
  }
  assert.ok(left > 100 * 24000 && right < left * 0.05, JSON.stringify({ left, right }))
  await page.setViewportSize({ width: 360, height: 806 })
  await click('Audio settings')
  await editAudio(page, 'Voiceover')
  await openVideoGroups(page, 'Track timing')
  await field('Fade out').scrollIntoViewIfNeeded()
  const panel = page.locator('.pm-options')
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await checkReceiptClearance(panel)
  await page.screenshot({ path: out + '/phone.png' })
  assert.deepEqual(errors, [])
  console.log(
    'Two isolated tracks, rights gates, gain, mute, trim, timing, fades, backup and decoded AAC passed using ' +
      codec +
      '.',
  )
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-1100), errors)
  await page.screenshot({ path: out + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
