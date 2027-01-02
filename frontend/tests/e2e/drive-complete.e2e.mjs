// Two real project stores and two separate Chromium profiles share only a
// simulated Drive. No account media service or sender files on the receiver.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { blankPage, createProject } from '../../src/features/projects/model.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { profileKeys } from '../../src/adapters/profileKeys.ts'
import { slots, slotLabel } from '../../src/features/video/audioMix.ts'
import { addAudio } from '../helpers/audio-tracks.mjs'
import { noiseTrack } from '../helpers/local-motion.mjs'
import { openVideoGroups } from '../helpers/video-folds.mjs'

const out = process.env.STUDIO_RESULTS || 'test-results/drive-complete'
await mkdir(out, { recursive: true })
const home = await mkdtemp(join(tmpdir(), 'verso-drive-'))
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const sender = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const errors = []
let host, active, rejectWrite
async function secondHost() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = String(socket.address().port)
  await new Promise(resolve => socket.close(resolve))
  host = spawn('../bin/verso-server', ['-port', port, '-data', home], {
    env: { HOME: home, PATH: process.env.PATH }, stdio: 'inherit',
  })
  const url = 'http://127.0.0.1:' + port
  for (let n = 0; n < 100 && host.exitCode === null; n++) {
    if (await fetch(url + '/').catch(() => null)) return url
    await pause(50)
  }
  throw Error('Second loopback installation failed to start.')
}

const accountId = '3'.repeat(32)
const root = { id: 'root', parentId: 'app', name: 'Workshop', folder: true }
const records = new Map([[root.id, root]])
const files = new Map()
const media = () => [...records.values()].filter(v => v.mime === 'application/vnd.verso.media')
const versions = () => [...records.values()].filter(v => v.mime === 'application/vnd.verso.project+json')
const digest = data => createHash('sha256').update(data).digest('hex')
async function device(origin) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, acceptDownloads: true })
  page.setDefaultTimeout(12000)
  page.on('pageerror', e => errors.push(e.message))
  const generation = origin === sender ? 'sender' : 'receiver'
  await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
  await page.route(origin + '/api/**', async route => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    const json = data => route.fulfill({ json: data })
    if (pathname === '/api/billing') return route.fulfill({
      headers: { 'X-Studio-Workspace': generation },
      json: {
        configured: true, tier: 'ultimate', accountEnabled: true, signedIn: true, accountId,
        email: 'artist@example.test',
        workspace: { id: accountId, role: 'owner', actions: ['projects.read','projects.write','projects.delete'] },
      },
    })
    if (request.headers()['x-studio-workspace'] !== generation) return route.fulfill({ status: 400 })
    if (/^\/api\/(projects|kits)(\/|$)/.test(pathname)) {
      if (request.method() === 'PUT' && request.url() === rejectWrite) {
        rejectWrite = undefined
        return route.fulfill({ status: 409, json: { error: 'Concurrent project save.' } })
      }
      const response = await page.request.fetch(request.url(), {
        method: request.method(), data: request.postDataBuffer() ?? undefined,
        headers: { 'Content-Type': 'application/json' },
      })
      return route.fulfill({ response })
    }
    if (pathname === '/api/account/google/status') return json({ enabled: true, linked: true, drive: true })
    const parent = searchParams.get('parent') || root.id
    if (pathname === '/api/drive') return json({
      folder: records.get(parent), entries: [...records.values()].filter(v => v.parentId === parent),
    })
    if (pathname === '/api/drive/download') {
      const id = searchParams.get('id')
      if (!files.has(id)) return route.fulfill({ status: 404 })
      return route.fulfill({ body: files.get(id), contentType: records.get(id).mime })
    }
    if (pathname === '/api/drive/folder' || pathname === '/api/drive/upload') {
      const folder = pathname.endsWith('folder')
      const row = { id: 'file' + records.size, folder, name: folder ? request.postDataJSON().name : searchParams.get('name'),
        parentId: folder ? request.postDataJSON().parent : parent }
      if (!folder) {
        const data = request.postDataBuffer()
        Object.assign(row, { size: data.length, digest: digest(data), mime: request.headers()['content-type'] })
        files.set(row.id, data)
      }
      records.set(row.id, row)
      return json(row)
    }
    return route.fulfill({ status: 404, json: {} })
  })
  return page
}

const button = (root, name) => root.getByRole('button', { name, exact: true })
const click = (root, name) => button(root, name).click()
const lane = (page, slot) => page.locator('.pm-sound[data-slot="' + slot + '"]')
const mixer = page => page.locator('.pm-mixer')
const volume = page => mixer(page).getByLabel('Volume', { exact: true })
const project = {
  ...createProject(), name: 'Lomé · Moving colours', videoProject: true, contentType: 'video',
  captions: { burn: true, cues: [{ start: 500, end: 1300, text: 'Ocean' }] },
  captionsFr: { burn: false, cues: [{ start: 500, end: 1300, text: 'Océan' }] },
  pages: ['blue', 'red', 'blue'].map((asset, index) => ({
    ...blankPage(), duration: 2,
    timing: {
      ...defaults, source: { asset, seconds: 4 }, start: index * 0.5, speed: 1.25, fps: 60,
      crop: { x: 0.35, y: 0.65, zoom: 1.1 }, overlay: { start: 0.1, end: 1.9 },
      brightness: 95, saturation: 90, dissolve: index ? 0.25 : 0, clipGain: 0.35,
      effect: 'Zoom', keys: [{ time: 0, scale: 100 }, { time: 1.5, scale: 115 }],
    },
    layers: [{
      id: 'shape' + index, kind: 'box', name: 'Badge', x: 0.2, y: 0.3, w: 0.3, h: 0.25, ink: '#006688',
      motion: { interactionType: 'draw_trace', startTime: 180, drawDuration: 800, presenterEnabled: true,
        handAssetId: 'stylus', handSize: 90, exitEffect: 'fade_out', exitDuration: 150 },
    }],
  })),
}
const endpoint = origin => origin + '/api/projects/' + project.id
const local = async (page, origin) => (await page.request.get(endpoint(origin))).json()
const originals = new Map(), tracks = []
async function prepare(page) {
  const result = await page.request.put(endpoint(sender), { data: project })
  assert.ok(result.ok(), await result.text())
  await page.goto(sender + '/#settings')
  // The input clips are local to this device. Two different cuts use blue.
  for (const color of ['blue', 'red']) {
    const path = join(out, color + '.webm')
    execFileSync('ffmpeg', [
      '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=' + color + ':s=320x240:r=25:d=4',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=4', '-c:v', 'libvpx', '-c:a', 'libopus', '-threads', '2', path,
    ])
    const bytes = await readFile(path)
    originals.set('media/video-' + color, bytes)
    await page.evaluate(({ key, name, encoded, database }) => new Promise((resolve, reject) => {
      const request = indexedDB.open(database, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('clips')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('clips', 'readwrite')
        tx.objectStore('clips').add(new File([Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0))], name,
          { type: 'video/webm' }), key)
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onabort = () => reject(tx.error)
      }
    }), {
      database: profileKeys.clips, key: profileKeys.accountPrefix + accountId + ':video:' + project.id + ':' + color,
      name: color + '.webm', encoded: bytes.toString('base64'),
    })
  }
  await page.goto(sender + '/#motion')
  await click(page, 'Audio settings')
  for (const [i, slot] of slots.entries()) {
    const name = 'École ' + slot + '.wav'
    const buffer = noiseTrack(i)
    const path = 'media/' + (slot === 'soundtrack' ? 'audio' : slot)
    originals.set(path, buffer)
    await addAudio(page, slotLabel(slot, false).replace(/ \d$/, ''))
    await page.getByLabel('Import audio file', { exact: true }).setInputFiles({ name, mimeType: 'audio/wav', buffer })
    await lane(page, slot).locator('svg').waitFor()
    await openVideoGroups(page, 'Audio source', 'Volume & playback', 'Track timing')
    if (i !== 11) await mixer(page).getByLabel(/I own this recording/).check()
    const settings = {
      Volume: 30 + i, 'Start at': i / 10, 'Trim from start': i % 3 / 10, 'Trim from end': (i % 4 + 1) / 10,
      'Fade in': (i % 5 + 1) / 10, 'Fade out': (i % 6 + 1) / 10,
    }
    for (const [key, value] of Object.entries(settings))
      await mixer(page).getByLabel(key, { exact: true }).fill(String(value))
    const muted = i % 2 === 1
    if (muted) await click(mixer(page), 'Mute for preview & export')
    const polarityInverted=i===10
    if(polarityInverted){
      await openVideoGroups(page,'Audio processing')
      const polarity=mixer(page).getByLabel('Invert track polarity',{exact:true})
      await polarity.click()
      await page.waitForFunction(()=>{const el=document.querySelector('input[aria-label="Invert track polarity"]');return el?.checked&&!el.disabled})
    }
    tracks.push({ slot, name, path, mix: {
      approved: true, muted, gain: settings.Volume / 100, start: settings['Start at'],
      trimStart: settings['Trim from start'], trimEnd: settings['Trim from end'],
      fadeIn: settings['Fade in'], fadeOut: settings['Fade out'],...(polarityInverted?{polarityInverted:true}:{}),
    } })
  }
}

async function compare(page, origin) {
  active = page
  await page.goto(origin + '/#settings')
  await click(page.locator('.ws-settings'), 'Account')
  const sync = page.locator('.drive-sync')
  await click(sync, 'Sync now')
  await sync.getByLabel('Compare a draft').selectOption(project.id)
  return sync
}
async function transmit(page) {
  const sync = await compare(page, sender)
  await click(sync, 'Send to Drive')
  await sync.getByText('Version saved in Drive.').waitFor()
}
async function openMix(page, origin) {
  active = page
  await page.goto(origin + '/#motion')
  await lane(page, 'effects-4').locator('svg').waitFor()
  assert.equal(await page.locator('.pm-sound').count(), 12)
  await lane(page, 'effects-4').click()
  await openVideoGroups(page, 'Audio source', 'Volume & playback')
}
async function verify(page, origin, source, id = project.id) {
  const saved = await (await page.request.get(origin + '/api/projects/' + id)).json()
  assert.equal(saved.id, id)
  assert.equal(saved.name, id === project.id ? source.name : source.name + ' (copy)')
  for (const field of ['videoProject', 'contentType', 'pages', 'captions', 'captionsFr'])
    assert.deepEqual(saved[field], source[field], field)
  await page.goto(origin + '/#projects')
  await page.locator('.ws-open').filter({has:page.getByText(saved.name,{exact:true})}).click()
  await page.waitForFunction(id=>document.querySelector('canvas[data-project]')?.dataset.project===id,id)
  await page.reload()
  await openMix(page, origin)
  assert.equal(await page.locator('canvas[data-project]').getAttribute('data-project'),id)
  assert.equal(await volume(page).inputValue(), String(Math.round(tracks[11].mix.gain * 100)))
  await button(mixer(page), 'Unmute track').waitFor()
  // Seek between both video sources after a fresh load. The fixture has no
  // embedded posters, so these colours can only come from decoded frames.
  const ruler = page.locator('.pm-ruler')
  const frame = channel => page.waitForFunction(channel => {
    const canvas = document.querySelector('.pm-screen canvas')
    if (!canvas?.width) return false
    const [r, g, b] = canvas.getContext('2d').getImageData(8, 8, 1, 1).data
    return g < 65 && (channel === 'blue' ? b > 170 && r < 65 : r > 170 && b < 65)
  }, channel)
  await ruler.press('Home')
  await frame('blue')
  for (let i = 0; i < 3; i++) await ruler.press('PageUp')
  await frame('red')
  await ruler.press('Home')
  await frame('blue')
  await click(page, 'Play')
  await click(page, 'Pause')
  await page.screenshot({ path: join(out, 'receiver.png') })
  // Re-export on the receiver. Check actual original bytes, names, settings
  // and rights flags independently from the remote manifest and timeline.
  await page.getByTitle('Export', { exact: true }).first().click()
  await page.getByRole('button', { name: 'MP4 motion · Format' }).click()
  await page.getByRole('button', { name: /^Portable backup/ }).click()
  const event = page.waitForEvent('download')
  await click(page, 'Save backup')
  const download = await event
  const archive = unzipSync(new Uint8Array(await readFile(await download.path())))
  const info = JSON.parse(Buffer.from(archive['manifest.json']))
  assert.equal(info.files.length, 15)
  for (const [path, bytes] of originals) assert.equal(digest(archive[path]), digest(bytes), path)
  for (const { slot, path, mix, name } of tracks) {
    assert.equal(info.files.find(row => row.path === path).name, name)
    assert.deepEqual(slot === 'soundtrack' ? info.mix : slot === 'voice' ? info.voice : info.tracks[slot], mix, slot)
  }
  await page.reload()
}

try {
  const receiver = await secondHost()
  const a = active = await device(sender)
  const b = await device(receiver)
  await prepare(a)
  // The muted twelfth track still needs approval before any upload.
  const blocked = await compare(a, sender)
  await blocked.getByRole('alert').waitFor()
  assert.equal(files.size, 0)
  await openMix(a, sender)
  await mixer(a).getByLabel(/I own this recording/).check()
  await transmit(a)
  assert.equal(media().length, 14, 'Two unique clip sources and twelve distinct originals')
  assert.equal(versions().length, 1)
  const [first] = versions()
  const initial = await local(a, sender)
  // A second browser visiting the same server sees the document but has
  // empty IndexedDB. Filling it must not change the server save counter.
  const third = await device(sender)
  const shared = await compare(third, sender)
  await click(shared, 'Get project media')
  await shared.getByText(/Local draft updated/).waitFor()
  await verify(third, sender, initial)
  assert.deepEqual(await local(a, sender), initial)
  await third.close()
  const part = media().at(-1)
  const original = files.get(part.id)
  files.delete(part.id)
  let sync = await compare(b, receiver)
  await click(sync, 'Get this draft')
  await sync.getByRole('alert').waitFor()
  assert.deepEqual(await (await b.request.get(receiver + '/api/projects')).json(), [])
  files.set(part.id, original)
  sync = await compare(b, receiver)
  await click(sync, 'Get this draft')
  await sync.getByText(/Local draft updated/).waitFor()
  await verify(b, receiver, initial)
  await (await compare(b, receiver)).getByText('Up to date.').waitFor()
  // Change a single muted lane without touching the project revision.
  await openMix(a, sender)
  await volume(a).fill('87')
  await transmit(a)
  assert.equal((await local(a, sender)).revision, initial.revision)
  assert.equal(media().length, 14)
  assert.equal(versions().length, 2)
  assert.equal(digest(files.get(first.id)), first.digest, 'Old version was preserved')
  const prior = await local(b, receiver)
  const damaged = Buffer.from(original)
  damaged[damaged.length - 1] ^= 1
  files.set(part.id, damaged)
  sync = await compare(b, receiver)
  await click(sync, 'Use Drive version')
  await sync.getByRole('alert').waitFor()
  assert.deepEqual(await local(b, receiver), prior)
  await verify(b, receiver, initial)
  files.set(part.id, original)
  // A real conflict can also arrive after media installation, at the final
  // optimistic project save. Reopening must still give the previous mix.
  sync = await compare(b, receiver)
  rejectWrite = endpoint(receiver)
  await click(sync, 'Use Drive version')
  await sync.getByRole('alert').waitFor()
  assert.equal(rejectWrite, undefined)
  assert.deepEqual(await local(b, receiver), prior)
  await verify(b, receiver, initial)
  sync = await compare(b, receiver)
  await click(sync, 'Use Drive version')
  await sync.getByText(/Local draft updated/).waitFor()
  tracks[11].mix.gain = 0.87
  await verify(b, receiver, initial)
  // Recover the previous version through Drive files. It must acquire new
  // local media keys and leave the current project untouched.
  const current = await local(b, receiver)
  await b.goto(receiver + '/#settings')
  await click(b.locator('.ws-settings'), 'Account')
  await click(b, 'Open Google Drive')
  const drive = b.locator('dialog.studio-drive')
  await drive.locator('.df-open').filter({ hasText: 'Synced drafts' }).click()
  await click(drive, 'Restore ' + first.name)
  const form = drive.locator('form')
  await form.getByRole('checkbox').check()
  await click(form, 'Restore a copy')
  await drive.getByText(/New copy in My projects/).waitFor()
  const rows = await (await b.request.get(receiver + '/api/projects')).json()
  assert.equal(rows.length, 2)
  assert.deepEqual(await local(b, receiver), current)
  tracks[11].mix.gain = 0.41
  await verify(b, receiver, initial, rows.find(row => row.id !== project.id).id)
  // A draft-only selection from an older app cannot authorise originals.
  await a.goto(sender + '/#settings')
  await a.evaluate(({ key, id }) => {
    localStorage.setItem(key, JSON.stringify([{ id }]))
  }, { key: profileKeys.accountPrefix + accountId + '.drive-backup.v1', id: project.id })
  await a.reload()
  await click(a.locator('.ws-settings'), 'Account')
  const backups = a.locator('.drive-backups')
  await backups.getByRole('button', { name: /Automatic draft backups/ }).click()
  await click(backups, 'Back up now')
  await backups.getByText('Paused until you include media').waitFor()
  assert.equal(versions().length, 2)
  await click(backups, 'Include media')
  await backups.getByText(/Last backup/).waitFor()
  assert.equal(versions().length, 3)
  assert.equal(media().length, 14)
  const backedUp = JSON.parse(files.get(versions()[2].id))
  assert.deepEqual(backedUp.media, JSON.parse(files.get(versions()[1].id)).media)
  assert.deepEqual(errors, [])
  console.log('Drive passed on two isolated hosts. 12 lanes, two videos, three cuts, animation and caption settings, playback, byte-exact re-export, missing and corrupt media, approval, save rollback, mix-only sync and older-version copy.')
} catch (e) {
  if (active) {
    await active.screenshot({ path: join(out, 'failure.png') })
    console.error(errors, (await active.locator('body').innerText()).slice(-1600))
  }
  throw e
} finally {
  await browser.close()
  if (host && host.exitCode === null) {
    host.kill()
    await once(host, 'exit')
  }
  await rm(home, { force: true, recursive: true })
}
