import { reviewDesktop } from '../helpers/review-viewport.mjs'
import {brandCatalog} from '../helpers/native.mjs'
// Run after the frontend build. This launches two isolated Studio installations
// and one real account service. The Google exchange stays on loopback.
import { openVideoGroups } from '../helpers/video-folds.mjs'
import { addAudio, editAudio } from '../helpers/audio-tracks.mjs'
import { googleHost, registerInstallation, googleLogin, signInButton } from '../fixtures/google-fixture.mjs'
import assert from 'node:assert/strict'
import { noiseTrack } from '../helpers/local-motion.mjs'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const home = await mkdtemp(join(tmpdir(), 'studio-accounts-'))
const address = 'creator@example.test'
const children = []
const errors = []
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('STUDIO_')))
const header = 'x-studio-workspace'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const route = async (page, name) => {
  if (new URL(page.url()).hash !== '#' + name) await page.evaluate((key) => (location.hash = key), name)
}
async function plan(page) {
  await route(page, 'settings')
  const settings = page.locator('.ws-settings')
  const account = button(settings, 'Account')
  const manage = settings.getByRole('button', { name: /^(Sign in|Manage account)$/ })
  const back = button(settings, 'Back to settings')
  await account.or(manage).or(back).first().waitFor()
  if (!await manage.isVisible()) {
    if (await back.isVisible()) await back.click()
    await account.click()
  }
  await manage.click()
  await page.getByRole('dialog', { name: 'Verso plan' }).waitFor()
}
// Personalisation belongs to the current local profile. A workspace name is
// a label, not an account switch or a signal to transfer private projects.
async function checkIdentity(page, workspace, profile, rename = false) {
  await page.getByTitle('Close plan').click()
  const settings = page.locator('.ws-settings')
  const back = button(settings, 'Back to settings')
  if (await back.isVisible()) await back.click()
  await button(settings, 'Workspace').click()
  if (rename) {
    await button(settings, 'Rename workspace').click()
    await page.getByLabel('Workspace name', { exact: true }).fill(workspace)
    await button(page, 'Save changes').click()
  }
  await settings.locator('.ws-identity').getByText(workspace, { exact: true }).waitFor()
  // The profile menu sits in the title bar, outside the settings panel.
  await button(page, 'Account menu').click()
  await button(page, 'Account settings').click()
  if (rename) {
    await button(settings, 'Edit profile').click()
    await page.getByLabel('Display name', { exact: true }).fill(profile)
    await button(page, 'Save changes').click()
  }
  await settings.locator('.ws-identity').getByText(profile, { exact: true }).waitFor()
  await plan(page)
}

async function existingGuest(page) {
  // Enabling sign-in on a previously offline installation should leave the
  // device's original guest preferences intact, even after a failed startup.
  await page.evaluate(() => {
    localStorage.setItem('social-studio.device.team', JSON.stringify('Original workspace'))
    localStorage.setItem('social-studio.device.profile', JSON.stringify('Original editor'))
  })
  await page.route('**/api/billing', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.reload()
  const settings = page.locator('.ws-settings')
  await button(settings, 'Workspace').click()
  await settings.locator('.ws-identity').getByText('My workspace', { exact: true }).waitFor()
  assert.equal(await page.getByText('Original workspace', { exact: true }).count(), 0)
  assert.equal(await page.getByText('Original editor', { exact: true }).count(), 0)
  await page.reload()
  await plan(page)
  await checkIdentity(page, 'Original workspace', 'Original editor')
}

async function newBrandedDesign(page) {
  await page.getByTitle('Close plan').click()
  await route(page, 'create')
  await button(page, 'Blank post').click()
  await page.locator('.sv-modes [data-stage=design]').click()
  await button(page, 'Save project').click()
  await page.getByText('Saved locally', { exact: true }).waitFor()
  // Phones keep Brand in More, with the same tools and data as desktop.
  if (page.viewportSize().width <= 550) await button(page, 'More').click()
  await button(page, 'Brand').click()
  await page.getByRole('dialog', { name: 'Brand settings' }).waitFor()
}
const planEmail = (page, email) =>
  page.locator('.billing .account-identity').getByText(email, { exact: true }).waitFor()

function build(name, ...args) {
  if (process.env.STUDIO_WORKSPACE_BINS)
    return join(process.env.STUDIO_WORKSPACE_BINS, name === 'studio' ? 'verso-server' : name)
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', [...(name === 'accounts' ? ['test', '-c'] : ['build']), '-o', bin, ...args], { cwd: root, env: clean })
  return bin
}

async function launch(bin, name, origin, ownerID = '', reuse = '') {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = reuse || String(socket.address().port)
  await new Promise((resolve) => socket.close(resolve))
  const host = '127.0.0.1:' + port
  const url = 'http://' + host
  registerInstallation(url, origin)
  const env = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : {
        ...googleHost,
        STUDIO_ACCOUNTS_PLAN_OWNER_ID: ownerID,
        STUDIO_ACCOUNTS_OFFER_DRAFTS: ownerID ? join(root, 'docs/freemius-drafts.json') : '',
        STUDIO_ACCOUNTS_PRIVATE_ARCHIVE: process.env.STUDIO_TEST_PRIVATE_ARCHIVE || '',
      }
  const listener = origin
    ? ['-port', port]
    : ['-listen', host, ...(name === 'central' ? ['-project-sync'] : [])]
  const server = spawn(bin, ['-data', join(home, name), ...listener], {
    env: { ...clean, ...env },
    stdio: 'inherit',
  })
  children.push(server)
  for (let n = 0; n < 100 && server.exitCode === null; n++) {
    const response = await fetch(url + '/').catch(() => null)
    if (response) return url
    await pause(50)
  }
  throw Error('Could not start the ' + name + ' process.')
}

async function open(url, context = { viewport: { width: 1360, height: 850 } }) {
  const page = await browser.newPage(context)
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  const requests = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.startsWith('/api/')) requests.push([path, req.headers()[header]])
  })
  await page.goto(url + '/#settings')
  await plan(page)
  await signInButton(page).waitFor()
  assert.deepEqual(requests[0], ['/api/billing', undefined])
  const generation = requests[1]?.[1]
  assert.ok(generation)
  assert.ok(requests.slice(1).every(([, id]) => id === generation))
  return page
}

async function signIn(page, addressOverride = address) {
  await googleLogin(page, addressOverride)
  await plan(page)
  await planEmail(page, addressOverride)
  assert.equal(await page.locator('.billing input[type=password]').count(), 0)
  const response = await page.request.get(new URL('/api/billing', page.url()).href)
  const status = await response.json()
  assert.equal(status.signedIn, true)
  assert.ok(status.accountId)
  assert.equal(status.tier, 'free')
  assert.equal(status.token, undefined)
  return status.accountId
}

async function snapshot(page, path) {
  const base = new URL('/api/', page.url())
  const plan = await page.request.get(new URL('billing', base).href)
  const response = await page.request.get(new URL(path, base).href, {
    headers: { [header]: plan.headers()[header] },
  })
  assert.ok(response.ok())
  return response.json()
}

async function testKitTransfer(desktop, other) {
  await newBrandedDesign(desktop)
  const logo = await desktop.evaluate(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    ctx.fillRect(20, 20, 50, 50)
    return canvas.toDataURL().split(',')[1]
  })
  const image = { name: 'mark.png', mimeType: 'image/png', buffer: Buffer.from(logo, 'base64') }
  await desktop.getByLabel('Brand name', { exact: true }).fill('Creator private')
  await desktop.getByLabel('Upload brand logo').setInputFiles(image)
  await desktop.locator('.brand-proof img').waitFor()
  await button(desktop, 'Save as default').click()
  await desktop.locator('.toast').filter({ hasText: /Your default is saved/ }).waitFor()
  const next = desktop.waitForEvent('download')
  await button(desktop, 'Export kit').click()
  const buffer = await readFile(await (await next).path())
  const brand = brandCatalog(buffer).brand
  assert.ok(brand.logo)
  await desktop.reload()
  await desktop.locator('.pe-board').waitFor()
  assert.deepEqual((await snapshot(desktop, 'kits')).brand, brand)
  assert.equal((await snapshot(desktop, 'projects')).length, 1)
  await plan(desktop)
  // A shared plan never silently copies a private default.
  assert.deepEqual(await snapshot(other, 'kits'), { brand: null, packs: [] })
  await newBrandedDesign(other)
  await other
    .getByLabel('Import brand kit')
    .setInputFiles({ name: 'kit.versopack', mimeType: 'application/vnd.verso.pack+zip', buffer })
  await other
    .locator('.tool-sheet')
    .getByText(/Preview loaded/)
    .waitFor()
  assert.equal((await snapshot(other, 'kits')).brand, null)
  await button(other, 'Save as default').click()
  await other
    .locator('.tool-sheet')
    .getByText(/Your default is saved/)
    .waitFor()
  await other.reload()
  await other.locator('.pe-board').waitFor()
  assert.deepEqual((await snapshot(other, 'kits')).brand, brand)
  await plan(other)
}

async function testProjectHandoff(desktop, phone) {
  const editName = async (page, name) => {
    await page.getByTitle('Project options').click()
    await page.getByLabel('Project name', { exact: true }).fill(name)
    await button(page, 'Rename').click()
  }
  const openConsent = async (page) => {
    await page.getByTitle('Project options').click()
    await button(page, 'Sync project').click()
    return page.getByRole('region', { name: 'Project storage' })
  }
  const name = 'Made on mobile · Lomé'
  const continued = 'Finished on desktop'
  await phone.getByTitle('Close plan').click()
  await route(phone, 'canvas')
  const switchTo = async (client, network) => {
    await client.locator('.pe-board').waitFor()
    const publish = !await client.locator('.platform-trigger').isVisible()
    if (publish) {
      await client.locator('.sv-modes [data-stage=publish]').click()
      await button(client, 'Platform & size').click()
    } else await client.locator('.platform-trigger').click()
    await client.getByLabel('Design platform').selectOption(network)
    await client.locator('.platform-settings [data-size=story]').click()
    await client.locator('.platform-settings footer button').click()
    if (publish) await client.locator('.sv-modes [data-stage=design]').click()
    await client.locator('.pe-board canvas[height="1920"]').first().waitFor()
  }
  await switchTo(phone, 'TikTok')
  await editName(phone, name)
  const media = process.env.STUDIO_TEST_SOURCES === '1'
  const audioRequests = []
  const controls = [
    { Volume: '60', 'Start at': '0', 'Trim from start': '0.4', 'Trim from end': '0.2', 'Fade in': '0.3', 'Fade out': '0.5' },
    { Volume: '40', 'Start at': '0.3', 'Trim from start': '0.1', 'Trim from end': '0.4', 'Fade in': '0.2', 'Fade out': '0.6' },
  ]
  const permission = page => page.getByRole('checkbox', { name: /I own this recording/ })
  const mixer = page => page.locator('.pm-mixer')
  if (media) {
    phone.on('request', request => {
      const path = new URL(request.url()).pathname
      if (/\/project-sources\/[^/]+\/(audio|voice)\//.test(path)) audioRequests.push(path)
    })
    const clip = join(home, 'sample.webm'),
      audio = join(home, 'sample.wav'),
      voice = join(home, 'voice.wav')
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=480x360:r=30:d=4',
      '-c:v',
      'libvpx',
      '-b:v',
      '1M',
      '-threads',
      '2',
      '-deadline',
      'realtime',
      clip,
    ])
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'anoisesrc=amplitude=0.1:duration=4:seed=72:sample_rate=48000',
      audio,
    ])
    execFileSync('ffmpeg', [
      '-loglevel', 'error', '-f', 'lavfi', '-i',
      'anoisesrc=amplitude=0.12:duration=4:seed=97:sample_rate=48000', voice,
    ])
    await route(phone, 'motion')
    // A clip now fills an empty scene. Add the lead-in deliberately.
    await button(phone.locator('.pm-timeline'), 'New scene').click()
    await phone.locator('input[type=file][aria-label="Import clip"]').setInputFiles(clip)
    await phone.locator('.pm-clip').nth(1).filter({ hasText: '4 s' }).waitFor({ state: 'attached' })
    await button(phone, 'Audio settings').click()
    for (const [i, file] of [audio, voice].entries()) {
      await addAudio(phone, i ? 'Voiceover' : 'Music')
      await phone.getByLabel('Import audio file', { exact: true }).setInputFiles(file)
      await openVideoGroups(phone, 'Audio source', 'Volume & playback', 'Track timing')
      await permission(phone).waitFor()
      if (!i) await permission(phone).check()
      for (const [name, value] of Object.entries(controls[i]))
        await mixer(phone).getByLabel(name, { exact: true }).fill(value)
      if (i) await button(mixer(phone), 'Mute for preview & export').click()
    }
    await button(phone, 'Done').first().click()
  }
  const move = async (page, direction) => {
    const panel = await openConsent(page)
    await panel.locator('.source-tools summary').click()
    for (const kind of ['video', 'audio', 'voice']) {
      const action = button(panel, direction + ' ' + kind)
      const before = audioRequests.length
      await action.click()
      if (direction === 'Upload' && kind !== 'video') {
        await panel.getByText(/including trimmed sections/).waitFor()
        await button(panel, 'Cancel upload').click()
        assert.equal(audioRequests.length, before)
        await action.click()
        await button(panel, 'Confirm upload').click()
      }
      await panel.getByText(new RegExp(direction + ' complete')).or(panel.getByRole('alert')).first().waitFor()
      assert.equal(await panel.getByRole('alert').count(), 0, await panel.innerText())
      assert.match(await panel.innerText(), new RegExp(direction + ' complete'))
    }
    await button(panel, 'Close sync settings').click()
  }
  const panel = await openConsent(phone)
  await panel.getByText(/This project is local/).waitFor()
  await button(panel, 'Cancel').click()
  const local = (await snapshot(phone, 'projects')).find((row) => row.name === name)
  assert.ok(local)
  assert.equal(
    (await snapshot(desktop, 'projects')).some((row) => row.id === local.id),
    false,
  )
  await openConsent(phone)
  await button(panel, 'Enable sync').click()
  await phone.getByText('Saved and synced', { exact: true }).waitFor()
  if (media) {
    // Neither project sync nor the mute switch authorises a recording upload.
    await openConsent(phone)
    await panel.locator('.source-tools summary').click()
    await button(panel, 'Upload voice').click()
    await panel.getByText(/Confirm permission in Audio → Voiceover/).waitFor()
    assert.equal(audioRequests.length, 0)
    await button(panel, 'Close sync settings').click()
    await button(phone, 'Audio settings').click()
    await editAudio(phone, 'Voiceover')
    await openVideoGroups(phone, 'Audio source')
    await permission(phone).check()
    await button(phone, 'Done').first().click()
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(join(home, 'central', 'accounts.db'))
    try {
      // Reserve the test quota in metadata without writing a gigabyte of data.
      const reserved = db.prepare(`INSERT INTO source_pieces SELECT account,id,'reserved',0,
        '{"size":1073741824}',X'11',X'' FROM account_projects WHERE id=?`).run(local.id)
      assert.equal(reserved.changes, 1)
      await openConsent(phone)
      await panel.locator('.source-tools summary').click()
      await button(panel,'Upload video').click()
      await panel.getByText(/Account storage is full/).waitFor()
      assert.equal(db.prepare("SELECT count(*) AS n FROM source_pieces WHERE slot<>'reserved'").get().n,0)
    } finally {
      db.exec("DELETE FROM source_pieces WHERE slot='reserved'")
      db.close()
    }
    const pattern = '**/api/project-sources/*/video-*/*'
    const uploads = []
    await phone.route(pattern, async (intercept) => {
      const index = Number(new URL(intercept.request().url()).pathname.split('/').at(-1))
      uploads.push(index)
      if (index === 1 && uploads.length === 3) return intercept.fulfill({status:503})
      return intercept.continue()
    })
    await button(panel,'Upload video').click()
    await panel.getByText(/Upload interrupted/).waitFor()
    await button(panel,'Close sync settings').click()
    await move(phone, 'Upload')
    await phone.unroute(pattern)
    assert.deepEqual(uploads.slice(0,5),[-1,0,1,-1,1])
    assert.equal(uploads.filter(n => n === 0).length,1)
    console.log('Full storage refused the upload. Interrupted upload resumed at the second piece.')
  }
  await Promise.all([desktop.waitForEvent('load'), button(desktop, 'Sync now').click()])
  await desktop.locator('.ss-projects').waitFor()
  const recipient = (await snapshot(desktop, 'projects')).find((row) => row.id === local.id)
  assert.equal(recipient.name, name)
  await desktop.getByText(name, { exact: true }).first().click()
  await desktop.locator('.pe-board').waitFor()
  assert.match(await desktop.locator('.platform-trigger').getAttribute('aria-label'), /TikTok/)
  if (media) {
    await route(desktop, 'motion')
    await desktop.locator('.pm-clip').nth(1).waitFor()
    // Interrupt the second piece, reload the receiving workspace and count
    // real requests. A silent whole-file retry must fail this test.
    const downloads = []
    const pattern = '**/api/project-sources/*/video-*/*'
    await desktop.route(pattern, async (route) => {
      const index = Number(new URL(route.request().url()).pathname.split('/').at(-1))
      downloads.push(index)
      if (index === 1 && downloads.length === 3) return route.fulfill({ status: 503 })
      return route.continue()
    })
    const settings = await openConsent(desktop)
    await settings.locator('.source-tools summary').click()
    await button(settings, 'Restore video').click()
    await settings.getByText(/Download interrupted/).waitFor()
    assert.deepEqual(downloads, [-1, 0, 1])
    await button(settings, 'Close sync settings').click()
    await route(desktop, 'projects')
    await desktop.locator('.ss-projects').waitFor()
    await desktop.reload()
    await desktop.getByText(name, { exact: true }).first().click()
    await desktop.locator('.pe-board').waitFor()
    await route(desktop, 'motion')
    await desktop.locator('.pm-clip').nth(1).waitFor()
    await move(desktop, 'Restore')
    await desktop.unroute(pattern)
    assert.deepEqual(downloads.slice(0, 5), [-1, 0, 1, -1, 1])
    assert.equal(downloads.filter((n) => n === 0).length, 1)
    console.log(
      'Interrupted download resumed after reload with fresh metadata and no repeated first piece.',
    )
    for (const name of ['sample.wav', 'voice.wav'])
      await desktop.locator('.pm-sound').filter({ hasText: name }).waitFor({ state: 'attached' })
    await button(desktop, 'Audio settings').click()
    for (const [i, slot] of ['Music', 'Voiceover'].entries()) {
      await editAudio(desktop, slot)
      await openVideoGroups(desktop, 'Audio source', 'Volume & playback', 'Track timing')
      assert.ok(await permission(desktop).isChecked())
      for (const [name, value] of Object.entries(controls[i]))
        assert.equal(await mixer(desktop).getByLabel(name, { exact: true }).inputValue(), value)
      await button(mixer(desktop), i ? 'Unmute track' : 'Mute for preview & export').waitFor()
    }
    console.log('Soundtrack and voice restored with independent gain, mute, trim, start and fades. Unapproved and cancelled sends made zero source requests.')
    await desktop.locator('.pm-clip').nth(1).click()
    await desktop.getByRole('button', { name: 'Play', exact: true }).first().click()
    await desktop.getByRole('button', { name: 'Pause', exact: true }).first().click()
    const original = await snapshot(phone, 'projects/' + local.id)
    const restored = await snapshot(desktop, 'projects/' + local.id)
    assert.deepEqual(restored.pages, original.pages)
    await route(desktop, 'canvas')
    console.log(
      'WebM, WAV, poster, editable cuts and playback restored in a second isolated browser profile.',
    )
  }
  await switchTo(desktop, 'YouTube')
  await editName(desktop, continued)
  await button(desktop, 'Save project').click()
  await desktop.getByText('Saved and synced', { exact: true }).waitFor()
  await plan(phone)
  await Promise.all([phone.waitForEvent('load'), button(phone, 'Sync now').click()])
  await phone.locator('.ss-projects').waitFor()
  await phone.getByText(continued, { exact: true }).first().waitFor()
  const returned = await snapshot(phone, 'projects/' + local.id)
  assert.equal(returned.name, continued)
  assert.equal(returned.platform, 'YouTube')
  assert.equal(returned.format, 'story')
  assert.equal((await snapshot(phone, 'projects')).length, 1)
  await phone.getByText(continued, { exact: true }).first().click()
  await phone.locator('.pe-board').waitFor()
  await editName(desktop, 'Account revision')
  await button(desktop, 'Save project').click()
  await desktop.getByText('Saved and synced', { exact: true }).waitFor()
  if (media) {
    await route(phone, 'motion')
    await button(phone, 'Audio settings').click()
    await editAudio(phone, 'Voiceover')
    await openVideoGroups(phone, 'Audio source')
    await permission(phone).uncheck()
    await button(phone, 'Done').first().click()
    await route(phone, 'canvas')
    await phone.locator('.pe-board').waitFor()
  }
  const beforeBranch = audioRequests.length
  await editName(phone, 'Phone draft')
  await openConsent(phone)
  await button(panel, 'Compare versions').click()
  const history = phone.getByRole('region', {name:'Version history'})
  const proofs = history.locator('canvas[data-rendered]')
  await proofs.nth(1).waitFor()
  assert.equal(await proofs.count(), 2)
  assert.equal(await history.locator('time[datetime]').count(), 2)
  assert.equal(await history.getByText(address, {exact:true}).count(), 2)
  assert.match(await history.innerText(), /Phone draft/)
  assert.match(await history.innerText(), /Account revision/)
  assert.ok(await history.evaluate(el => el.scrollWidth <= el.clientWidth+1))
  await button(history, 'Keep both').click()
  await history.waitFor({state:'hidden'})
  const copies = await snapshot(phone, 'projects')
  assert.equal(copies.length, 2)
  const copy = copies.find(row => row.id !== local.id)
  assert.equal(copy.name, 'Phone draft (conflict copy)')
  assert.equal((await snapshot(phone, 'project-sync/' + copy.id)).enabled, false)
  assert.equal((await snapshot(desktop, 'projects')).some(row => row.id === copy.id), false)
  assert.equal((await snapshot(phone, 'projects/' + local.id)).name, 'Account revision')
  await openConsent(phone)
  await button(panel,'Version history').click()
  const picker = history.getByLabel('Account version')
  await picker.selectOption({index:1})
  await button(history, 'Restore this version').click()
  await button(history, 'Confirm').click()
  await history.waitFor({state:'hidden'})
  assert.equal((await snapshot(phone, 'projects/' + local.id)).name, continued)
  await snapshot(desktop, 'projects')
  assert.equal((await snapshot(desktop, 'projects/' + local.id)).name, continued)
  if (media) {
    await route(phone, 'projects')
    await phone.getByText(copy.name, {exact:true}).first().click()
    await phone.locator(".pe-board").waitFor()
    await route(phone, 'motion')
    await button(phone, 'Audio settings').click()
    await editAudio(phone, 'Voiceover')
    await openVideoGroups(phone, 'Audio source', 'Volume & playback')
    await permission(phone).waitFor()
    assert.equal(await permission(phone).isChecked(), false)
    assert.equal(await mixer(phone).getByLabel('Volume', {exact:true}).inputValue(), controls[1].Volume)
    assert.equal(audioRequests.length, beforeBranch)
    await button(phone, 'Done').first().click()
    console.log('Local conflict copy retained the pending voice without any new audio requests.')
  }
  console.log('Two signed-in workspaces compared previews, kept an independent local copy and restored an older version.')
  await plan(desktop)
  await plan(phone)
  console.log('Consent cancellation, opt-in, mobile to desktop edits and return sync passed.')
}

// Use two distinct clients, accounts on loopback, and short deterministic
// non-musical recordings. No project or IndexedDB data is injected.
async function testAccountMix(desktop, phone) {
  const title = 'A dozen takes · Lomé'
  async function review(page, panel) {
    const confirm = button(panel, 'Confirm upload')
    await confirm.or(panel.getByRole('alert')).first().waitFor()
    assert.ok(await confirm.isVisible(), await panel.innerText())
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Audio review must fit the screen')
    if (process.env.STUDIO_RESULTS) {
      await mkdir(process.env.STUDIO_RESULTS, { recursive: true })
      await page.screenshot({ path: join(process.env.STUDIO_RESULTS, 'audio-review-' + page.viewportSize().width + '.png') })
    }
  }
  const mixer = page => page.locator('.pm-mixer')
  const lane = (page, slot) => page.locator('.pm-sound[data-slot="' + slot + '"]')
  const permission = page => mixer(page).getByRole('checkbox', { name: /I own this recording/ })
  const level = (page, key) => mixer(page).getByLabel(key, { exact: true })
  const sections = page => openVideoGroups(page, 'Audio source', 'Volume & playback', 'Track timing')
  const consent = async page => {
    await button(page, 'Project options').click()
    await button(page, 'Sync project').click()
    return page.getByRole('region', { name: 'Project storage' })
  }
  const sources = async page => {
    const panel = await consent(page)
    const tools = panel.locator('.source-tools')
    if (!await tools.evaluate(el => el.open)) await tools.locator('summary').click()
    return panel
  }
  const openCopy = async page => {
    await Promise.all([page.waitForEvent('load'), button(page, 'Sync now').click()])
    await page.getByText(title, { exact: true }).first().click()
    await page.locator('.pm-timeline').waitFor()
  }
  const writes = []
  const watch = request => {
    if (request.method() === 'PUT' && request.url().includes('/api/project-sources/'))
      writes.push(new URL(request.url()).pathname)
  }
  desktop.on('request', watch)
  await desktop.getByTitle('Close plan').click()
  await route(desktop, 'videos')
  await button(desktop, 'Blank video').click()
  await button(desktop, 'Project options').click()
  await desktop.getByLabel('Project name', { exact: true }).fill(title)
  await button(desktop, 'Rename').click()
  await button(desktop, 'Audio settings').click()
  const tracks = []
  for (let n = 0; n < 12; n++) {
    const suffix = n < 3 ? '' : '-' + (1 + Math.floor(n / 3))
    const kind = ['Music', 'Voiceover', 'Sound effects'][n % 3]
    const slot = ['soundtrack', 'voice', 'effects'][n % 3] + suffix
    const label = kind + suffix.replace('-', ' ')
    const name = 'École · ' + slot + '.wav'
    const muted = n % 2 === 1
    const controls = {
      Volume: String(20 + 4 * n), 'Start at': String(n / 10),
      'Trim from start': String(n % 3 / 10), 'Trim from end': String((n % 4 + 1) / 10),
      'Fade in': String((n % 5 + 1) / 10), 'Fade out': String((n % 6 + 1) / 10),
    }
    await addAudio(desktop, kind)
    await desktop.getByLabel('Import audio file', { exact: true }).setInputFiles({
      name, mimeType: 'audio/wav', buffer: noiseTrack(n),
    })
    await lane(desktop, slot).locator('svg').waitFor()
    await sections(desktop)
    if (n < 11) await permission(desktop).check()
    for (const [key, value] of Object.entries(controls)) await level(desktop, key).fill(value)
    if (muted) await button(mixer(desktop), 'Mute for preview & export').click()
    const waveform = await lane(desktop, slot).locator('path').getAttribute('d')
    tracks.push({ label, name, slot, controls, muted, waveform })
  }
  assert.equal(await desktop.locator('.pm-sound').count(), 12)
  await button(await consent(desktop), 'Enable sync').click()
  await desktop.getByText('Saved and synced', { exact: true }).waitFor()
  let panel = await sources(desktop)
  await button(panel, 'Upload all audio').click()
  await panel.getByText(/Confirm permission in Audio → Sound effects 4/).waitFor()
  assert.deepEqual(writes, [], 'The unapproved last recording must block the entire batch')
  await button(panel, 'Close sync settings').click()
  assert.equal(await button(mixer(desktop), 'Edit Sound effects 4').getAttribute('aria-pressed'), 'true',
    'Enabling sync must keep the selected recording')
  await sections(desktop)
  await permission(desktop).check()
  panel = await sources(desktop)
  await button(panel, 'Upload all audio').click()
  await review(desktop, panel)
  const reviewed = await panel.innerText()
  for (const { name } of tracks) assert.ok(reviewed.includes(name), name)
  await button(panel, 'Cancel upload').click()
  assert.deepEqual(writes, [], 'Cancelled audio must stay on the source device')
  // Fail on the last file. Earlier recordings must stay staged, invisible
  // to a new device, and the retry should resume without sending them again.
  const last = '**/api/project-sources/*/pending-effects-4/0'
  await desktop.route(last, r => r.fulfill({ status: 503 }), { times: 1 })
  await button(panel, 'Upload all audio').click()
  await button(panel, 'Confirm upload').click()
  await panel.getByRole('alert').waitFor()
  const project = (await snapshot(desktop, 'projects')).find(p => p.name === title)
  const partial = await snapshot(desktop, 'project-sources/' + project.id + '/mix/0')
  assert.equal(partial.published, false)
  assert.deepEqual(partial.tracks, [])
  await button(panel, 'Upload all audio').click()
  await button(panel, 'Confirm upload').click()
  await panel.getByText(/Upload complete/).waitFor()
  await button(panel, 'Close sync settings').click()
  desktop.off('request', watch)
  assert.equal(writes.filter(path => path.endsWith('/pending-audio/0')).length, 1)
  assert.equal(writes.filter(path => path.endsWith('/pending-effects-4/0')).length, 2)
  console.log('Approval, cancellation and retry protected the batch until the last file succeeded.')
  await plan(desktop)
  await openCopy(phone)
  await lane(phone, 'effects-4').locator('svg').waitFor()
  assert.equal(await phone.locator('.pm-sound').count(), 12)
  for (const { slot, name, waveform } of tracks) {
    const row = lane(phone, slot)
    assert.ok((await row.innerText()).includes(name), name)
    assert.ok(await row.locator('path').getAttribute('d') === waveform, name + ' waveform changed')
  }
  await button(phone, 'Audio settings').click()
  for (const { label, controls, muted } of tracks) {
    await editAudio(phone, label)
    await sections(phone)
    assert.ok(await permission(phone).isChecked(), label)
    for (const [key, value] of Object.entries(controls))
      assert.equal(await level(phone, key).inputValue(), value, label + ' · ' + key)
    await button(mixer(phone), muted ? 'Unmute track' : 'Mute for preview & export').waitFor()
  }
  console.log('Twelve approved originals, names, independent waveforms, gain, mute, start, trims and fades restored on project open.')
  const uploaded = phone.waitForResponse(response =>
    response.url().endsWith('/mix/0') && response.request().method() === 'PUT' && response.ok())
  await level(phone, 'Volume').fill('89')
  await uploaded
  await button(phone, 'Done').first().click()
  await openCopy(desktop)
  await lane(desktop, 'effects-4').locator('svg').waitFor()
  await lane(desktop, 'effects-4').click()
  await sections(desktop)
  await desktop.waitForFunction(() => document.querySelector('.pm-mixer input[aria-label="Volume"]')?.value === '89')
  assert.equal(await level(desktop, 'Volume').inputValue(), '89')
  console.log('A mix-only edit on the twelfth track synced back without a second manual restore.')
  // A deliberate restore may overwrite this device's unsynced changes only
  // after review. Cancelling must leave every other recording untouched.
  await button(mixer(desktop), 'Remove track · Sound effects 4').click()
  await button(desktop.getByRole('dialog', { name: 'Remove track?' }), 'Remove track').click()
  await lane(desktop, 'effects-4').waitFor({ state: 'detached' })
  panel = await sources(desktop)
  await button(panel, 'Restore all audio').click()
  await panel.getByText(/This replaces every local track/).waitFor()
  await button(panel, 'Cancel restore').click()
  assert.equal(await desktop.locator('.pm-sound').count(), 11)
  assert.equal(await lane(desktop, 'effects-4').count(), 0)
  await button(panel, 'Restore all audio').click()
  await button(panel, 'Confirm restore').click()
  await panel.getByText('Restore complete', { exact: true }).waitFor()
  await button(panel, 'Close sync settings').click()
  await lane(desktop, 'effects-4').locator('svg').waitFor()
  assert.equal(await desktop.locator('.pm-sound').count(), 12)
  await lane(desktop, 'effects-4').click()
  await sections(desktop)
  assert.equal(await level(desktop, 'Volume').inputValue(), '89')
  console.log('Cancel kept the local 11-track mix. Confirm restored all 12 tracks and the latest settings.')
  await plan(desktop)
  // Removing a recording must not cause the old remote copy to reappear.
  await button(phone, 'Audio settings').click()
  await button(mixer(phone), 'Remove track · Music 2').click()
  await button(phone.getByRole('dialog', { name: 'Remove track?' }), 'Remove track').click()
  await lane(phone, 'soundtrack-2').waitFor({ state: 'detached' })
  await button(phone, 'Done').first().click()
  panel = await sources(phone)
  await button(panel, 'Upload all audio').click()
  await review(phone, panel)
  await button(panel, 'Confirm upload').click()
  await panel.getByText(/Upload complete/).waitFor()
  await button(panel, 'Close sync settings').click()
  await openCopy(desktop)
  await desktop.waitForFunction(() => document.querySelectorAll('.pm-sound svg').length === 11 &&
    !document.querySelector('.pm-sound[data-slot="soundtrack-2"]') && !!document.querySelector('.pm-sound[data-slot="effects-4"]'))
  await plan(desktop)
  await plan(phone)
  console.log('A confirmed change to the track list removed only the selected recording on the next open.')
}

async function testPolicy(page, host, accounts, ownerID) {
  if (process.env.STUDIO_RESULTS) await mkdir(process.env.STUDIO_RESULTS, { recursive: true })
  const central = children[0]
  const end = once(central, 'exit')
  central.kill('SIGINT')
  await end
  await launch(accounts, 'central', undefined, ownerID, new URL(host).port)
  await page.reload()
  await plan(page)
  const manage = () => button(page.locator('.billing'), 'Manage plan settings').click()
  await manage()
  const admin = page.locator('.policy-admin')
  const click = (name) => button(admin, name).click()
  const setting = (name) => admin.getByLabel('Free · ' + name, { exact: true })
  await setting('Size overrides').waitFor()
  for (const width of [320, 390, 768, 1360, 1920]) {
    await page.setViewportSize({ width, height: width < 500 ? 640 : 850 })
    if (width === 320) await click('FR')
    for (const tab of await admin.locator('nav button').all()) {
      await tab.click()
      assert.ok(
        await admin.evaluate((d) =>
          [d, d.querySelector('section')].every((n) => n.scrollWidth <= n.clientWidth + 1),
        ),
        'admin overflow at ' + width,
      )
    }
    await admin.locator('nav button').first().click()
    assert.equal(
      await admin.locator('nav button[aria-pressed=true]').evaluate(async (b) => {
        await Promise.all(b.getAnimations().map((animation) => animation.finished))
        return getComputedStyle(b).backgroundColor
      }),
      'rgb(32, 34, 38)',
    )
    if (process.env.STUDIO_RESULTS)
      await page.screenshot({ path: join(process.env.STUDIO_RESULTS, 'policy-' + width + '.png') })
    if (width === 320) await click('EN')
  }
  await setting('Size overrides').uncheck()
  await setting('Online media').uncheck()
  await click('Publishing')
  await setting('LinkedIn').uncheck()
  await click('Limits')
  await setting('Pages per design').fill('4')
  await click('Review changes')
  await admin.getByRole('alert').waitFor()
  await setting('Pages per design').fill('6')
  await click('Packs')
  await setting('Campus life').uncheck()
  await click('Annual offers')
  const choices = admin.getByRole('combobox', { name: 'Plan or pack', exact: true })
  for (const [name, id] of [
    ['max', '90760'],
    ['ultimate', '90761'],
    ['mini', '90758'],
  ]) {
    await choices.selectOption(name)
    await click('Add mapping')
    assert.equal(await admin.getByLabel('Product ID', { exact: true }).inputValue(), '51113')
    assert.equal(await admin.getByLabel('Plan ID', { exact: true }).inputValue(), id)
    assert.equal(await admin.getByLabel('Price ID', { exact: true }).inputValue(), '')
    assert.equal(await admin.getByLabel('Annual total in minor units', { exact: true }).inputValue(), '')
    if (name !== 'mini') await click('Remove mapping')
  }
  await click('Review changes')
  await admin.getByRole('alert').waitFor()
  assert.equal((await snapshot(page, 'account/policy')).version, 1)
  for (const [label, value] of [
    ['Product ID', '40'],
    ['Plan ID', '41'],
    ['Price ID', '42'],
    ['Annual total in minor units', '1200'],
    ['Currency', 'USD'],
  ]) {
    await admin.getByLabel(label, { exact: true }).fill(value)
  }
  await click('Review changes')
  await admin.getByText(/Free · LinkedIn · On → Off/).waitFor()
  assert.equal((await snapshot(page, 'account/policy')).version, 1)
  const publish = async (version) => {
    assert.ok(await button(admin, 'Publish changes').isDisabled())
    await admin.getByRole('checkbox').check()
    await click('Publish changes')
    await admin.getByText('Published version ' + version, { exact: true }).waitFor()
    await click('Close settings')
    await page.getByTitle('Close plan').click()
  }
  await publish(2)
  const base = new URL('/api/', page.url())
  const job = async () => {
    const identity = await page.request.get(new URL('billing', base).href)
    const { matrix, checkout, offers } = await identity.json()
    assert.ok(!checkout && !offers)
    const image = await page.evaluate(() => document.createElement('canvas').toDataURL())
    const res = await page.request.post(new URL('deliveries', base).href, {
      headers: { [header]: identity.headers()[header] },
      data: { id: 'fixture', channel: 'linkedin', project: 'Policy test', image, auto: false },
    })
    return [res.status(), matrix.free['pack.Campus life']]
  }
  assert.deepEqual(await job(), [403, 0])
  const sourceStatus = async () => {
    const identity = await page.request.get(new URL('billing', base).href)
    const response = await page.request.get(new URL('media/sources', base).href, {
      headers: { [header]: identity.headers()[header] },
    })
    return response.status()
  }
  assert.equal(await sourceStatus(), 403)
  const blockedRequests = []
  const record = (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/media/')) blockedRequests.push(request.url())
  }
  page.on('request', record)
  const notice = page.locator('.sv-plan-lock')
  const checkNotice = async () => {
    await notice.getByText(/Mini, Max, Ultimate/).waitFor()
    assert.equal(await page.locator('.stock-picker').count(), 0)
  }
  // The shared gallery opens in the editor. Check the current video search
  // action, the Media workspace, and the design picker independently.
  await route(page, 'motion')
  await button(page.locator('.pe-rail'), 'Find free images').click()
  await checkNotice()
  await button(notice,'Go back').click()
  await notice.waitFor({ state: 'detached' })
  await route(page, 'media')
  // The Media workspace explains the lock in place instead of in a dialog.
  await page.locator('.ml-tabs .ml-online').click()
  const inlineNotice = page.locator('.sk-plan')
  await inlineNotice.getByText(/Mini, Max, Ultimate/).waitFor()
  assert.equal(await page.locator('.stock-picker').count(), 0)
  await button(inlineNotice, 'Browse this device').click()
  await page.locator('.ml-tabs button[aria-current="page"]').filter({ hasText: 'On device' }).waitFor()
  await route(page, 'canvas')
  await button(page.locator('.pe-rail'), 'Media').click()
  await button(page.locator('.sv-gallery'), 'Find free images').click()
  await checkNotice()
  await button(notice,'Go back').click()
  await notice.waitFor({ state:'detached' })
  assert.equal(await page.locator('.stock-picker').count(),0)
  if(await page.locator('.sv-gallery').isVisible())await page.locator('.sv-gallery').getByTitle('Close',{exact:true}).click()
  page.off('request', record)
  assert.deepEqual(blockedRequests, [], 'A restricted picker tried to contact a media source')

  await button(page, 'Backgrounds').click()
  await button(page, 'Soft').click()
  await button(page, 'Fold').click()
  const local = page.locator('.bg-local input')
  await local.waitFor()
  assert.ok(await local.isDisabled())
  await page.keyboard.press('Escape')
  await plan(page)
  await manage()
  await click('History')
  await click('Restore v1')
  await publish(3)
  assert.deepEqual(await job(), [200, 1])
  assert.equal(await sourceStatus(), 200)
  await route(page, 'media')
  await page.locator('.ml-tabs .ml-online').click()
  await page.locator('.stock-picker').waitFor()
  assert.equal(await notice.count(), 0)
  await route(page, 'canvas')
  await button(page, 'Backgrounds').click()
  await local.waitFor()
  assert.ok(await local.isEnabled())
  console.log(
    'M27 owner policy, online media restrictions, queue refusal, manual handoff and rollback passed.',
  )
}

async function privateCollection(page, id, accounts, origin) {
  const { DatabaseSync } = await import('node:sqlite')
  const grant = (enabled) => {
    const db = new DatabaseSync(join(home, 'central', 'accounts.db'))
    try {
      if (enabled)
        db.prepare('INSERT INTO private_pack_grants(account,until) VALUES(?,?)').run(
          id,
          Math.floor(Date.now() / 1000) + 3600,
        )
      else db.prepare('DELETE FROM private_pack_grants WHERE account=?').run(id)
    } finally {
      db.close()
    }
  }
  const row = page.locator('.org-row')
  const kit = page.locator('.org-detail')
  const openKit = async () => {
    await route(page, 'packs')
    await row.click()
    await kit.locator('.org-art>canvas[data-rendered]').waitFor()
  }
  const toStore = async () => {
    const response = page.waitForResponse((r) => r.url().endsWith('/api/account/collection'))
    await route(page, 'packs')
    await page.reload()
    return (await response).status()
  }
  assert.equal(await toStore(), 403)
  assert.equal(await row.count(), 0)
  grant(true)
  await page.reload()
  await openKit()
  await button(page, 'Install private pack').click()
  await button(page, 'Use carousel').waitFor()
  const select = kit.getByLabel('Collection series')
  assert.equal(await select.locator('option').count(), 6)
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: width < 500 ? 680 : 850 })
    assert.equal(await kit.evaluate((el) => el.scrollWidth <= el.clientWidth + 2), true)
  }
  for (let i = 0; i < 6; i++) {
    await select.selectOption(String(i))
    await kit
      .getByLabel('Collection format')
      .selectOption(['story', 'square', 'portrait', 'landscape'][i % 4])
    await button(kit, 'Page 2').click()
    await kit.locator('.org-art>canvas[data-rendered]').waitFor()
  }
  await button(kit, 'Symbol').click()
  await button(kit, 'Français').click()
  await button(kit, 'Carrousel').click()
  await page.locator('.pe-board').waitFor()
  await button(page, 'Save project').click()
  await page.waitForTimeout(550)
  const projects = await snapshot(page, 'projects')
  let stored
  for (const row of projects) {
    const p = await snapshot(page, 'projects/' + row.id)
    if (p.pages.some((g) => g.edition === 'account-brand')) {
      stored = p
      break
    }
  }
  assert.ok(stored)
  assert.equal(stored.locale, 'fr')
  assert.equal(stored.pages.length, 3)
  for (const g of stored.pages) {
    assert.equal(g.logo, 'mark')
    assert.equal(g.brand.logo, '')
    assert.equal(g.brand.heading, 'Montserrat')
    assert.ok(g.layers.some((l) => l.kind === 'brand'))
  }
  const central = children.at(-1)
  const end = once(central, 'exit')
  central.kill('SIGINT')
  await end
  await page.reload()
  await openKit()
  assert.match(await row.textContent(), /Offline/)
  await button(kit, 'Video · 14 s').click()
  await page.locator('.pm-root').waitFor()
  assert.equal(await page.locator('.pm-clip').count(), 3)
  grant(false)
  await launch(accounts, 'central', undefined, id, new URL(origin).port)
  assert.equal(await toStore(), 403)
  assert.equal(await row.count(), 0)
  assert.ok((await snapshot(page, 'projects')).some((r) => r.id === stored.id))
  console.log(
    'Private grant, install, six series, bilingual editing, offline reopening, video and revoked catalogue passed.',
  )
}

// Use independent loopback installations so that sign-out, re-entry and
// revocation exercise the bridge's real workspace changes. Only Google is
// simulated. Reuse a project ID on purpose, as ordinary imports assign new IDs.
async function testGuestClientAudio(accounts, studio) {
  const origin = await launch(accounts, 'client-accounts')
  const url = await launch(studio, 'guest-client', origin)
  const page = await open(url)
  const first = name => button(page, name).first()
  const label = name => page.getByLabel(name, { exact: true })
  const closePlan = () => page.getByTitle('Close plan').click()
  const saved = () => page.getByText('Saved locally', { exact: true }).waitFor()
  await closePlan()
  await route(page, 'home')
  await page.locator('.ws-current-client').click()
  await first('Add a client').click()
  await label('Organisation name').fill('Guest client')
  await first('Create workspace').click()
  await page.locator('.ws-current-client').getByText('Guest client').waitFor()
  await route(page, 'create')
  await first('Blank post').click()
  await page.locator('.sv-modes [data-stage=design]').click()
  await first('Duplicate page').click()
  await first('Duplicate page').click()
  await first('Save project').click()
  await saved()
  const [row] = await snapshot(page, 'projects')
  const path = 'projects/' + row.id
  const template = await snapshot(page, path)
  const clips = page.locator('.pm-clip')
  const guest = 1, account = 2
  const file = n => 'ambience-' + n + '.wav'
  const save = async n => {
    await page.goto(url + '/?who=' + n + '#motion')
    await clips.nth(n).click()
    await first('Video settings').click()
    await openVideoGroups(page, 'Clip timing')
    await label('Clip length').fill(String(6 + n))
    await first('Audio settings').click()
    await addAudio(page, 'Music')
    await page.locator('.pm-mixer button:enabled').filter({ hasText: 'Import audio' }).waitFor()
    assert.equal(await page.locator('.pm-permission').count(), 0)
    await label('Import audio file').setInputFiles({ name: file(n), mimeType: 'audio/wav', buffer: noiseTrack(n) })
    await openVideoGroups(page, 'Volume & playback')
    await label('Volume').fill(String(30 + n * 10))
    await first('Save project').click()
    await saved()
  }
  const verify = async n => {
    const result = await page.request.get(url + '/api/billing')
    const state = await result.json()
    assert.equal(state.signedIn, n === account)
    assert.equal(state.tier, 'free')
    if (n === guest)
      assert.equal(JSON.parse(decodeURIComponent(result.headers()['x-studio-local'])).name, 'Guest client')
    const p = await snapshot(page, path)
    assert.equal(p.pages[n].duration, 6 + n)
    await page.goto(url + '/?verify=' + n + '#motion')
    await clips.nth(n).and(page.locator('[aria-pressed=true]')).waitFor()
    await first('Audio settings').click()
    await editAudio(page, 'Music')
    await page.locator('.pm-sound[data-slot="soundtrack"]').filter({ hasText: file(n) }).waitFor()
    await openVideoGroups(page, 'Volume & playback')
    assert.equal(await label('Volume').inputValue(), String(30 + n * 10))
  }
  await save(guest)
  await verify(guest)
  await plan(page)
  const owner = await signIn(page)
  assert.deepEqual(await snapshot(page, 'projects'), [])
  const status = await page.request.get(url + '/api/billing')
  const next = await page.request.put(url + '/api/' + path, {
    headers: { [header]: status.headers()[header] },
    data: { ...template, name: 'Account draft', revision: 0 },
  })
  assert.ok(next.ok())
  await closePlan()
  await save(account)
  await verify(account)
  await plan(page)
  await first('Sign out on this device').click()
  await Promise.all([page.waitForEvent('load'), page.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()])
  await page.locator('.launch-head').waitFor()
  await page.goto(url + '/#settings')
  await verify(guest)
  await plan(page)
  assert.equal(await signIn(page), owner)
  await closePlan()
  await verify(account)
  await plan(page)
  const other = await open(await launch(studio, 'client-control', origin))
  assert.equal(await signIn(other), owner)
  await button(other, 'Sign out other devices').click()
  await button(other, 'Confirm sign-out').click()
  await other.getByText('Signed-in devices · 1 / 3').waitFor()
  await Promise.all([page.waitForEvent('load'), first('Refresh plan').click()])
  await verify(guest)
  console.log('Guest client and signed-in account retained distinct audio, mix, timing and selected pages after logout, sign-in and revocation.')
}

// Three isolated, same-name installations with one loopback account.
// Compare sessions at the account service as well as in the rendered dialog.
async function testDeviceSettings(accounts,studio){
  const out=process.env.STUDIO_RESULTS||'test-results/accounts'
  await mkdir(out,{recursive:true})
  for(const theme of ['light','dark']){
    const start=children.length
    const host=await launch(accounts,'device-service-'+theme)
    const owner=await open(await launch(studio,'owner-'+theme,host),reviewDesktop)
    const first=await open(await launch(studio,'first-device-'+theme,host))
    const second=await open(await launch(studio,'second-device-'+theme,host))
    await owner.emulateMedia({colorScheme:theme})
    await signIn(owner)
    await signIn(first)
    await signIn(second)
    await owner.reload()
    const profile=owner.locator('.ws-profile')
    const menu=owner.locator('.device-sessions')
    const select=label=>button(menu,label).click()
    const rows=menu.locator('.po-row')
    const choose=()=>button(rows,'Sign out').first().click()
    const shot=async id=>{
      await owner.evaluate(()=>document.fonts.ready)
      await owner.screenshot({path:out+'/'+id+'-'+theme+'.png',animations:'disabled'})
    }
    const state=async page=>(await page.request.get(new URL('/api/billing',page.url()).href)).json()
    await button(profile,'Manage devices').click()
    await menu.getByText(/Active sessions 3 \/ 3/).waitFor()
    assert.equal(await rows.count(),3)
    assert.equal(await button(rows.first(),'Sign out').count(),0)
    const original=(await state(owner)).sessions
    assert.ok(original[0].current&&!original[0].ref)
    assert.ok(original[1].ref&&original[2].ref&&original[1].ref!==original[2].ref)
    await shot('devices')
    await choose()
    await shot('removedevice')
    await select('Cancel')
    assert.deepEqual((await state(owner)).sessions,original)
    await choose()
    await owner.route('**/api/account/logout-device',r=>r.fulfill({status:503,json:{ok:false}}),{times:1})
    await select('Confirm sign-out')
    await menu.getByRole('alert').waitFor()
    assert.deepEqual((await state(owner)).sessions,original)
    await select('Cancel')
    await select('Refresh')
    await menu.getByText('List refreshed.').waitFor()
    await choose()
    await select('Confirm sign-out')
    await menu.getByText(/Active sessions 2 \/ 3/).waitFor()
    assert.deepEqual((await state(owner)).sessions,[original[0],original[2]])
    assert.equal((await Promise.all([state(first),state(second)])).filter(v=>v.signedIn).length,1)
    await select('Sign out all other devices')
    await owner.keyboard.press('Escape')
    await menu.getByText(/Active sessions 2 \/ 3/).waitFor()
    assert.equal((await state(owner)).devicesUsed,2)
    await select('Sign out all other devices')
    await select('Confirm sign-out')
    await menu.getByText(/Active sessions 1 \/ 3/).waitFor()
    assert.deepEqual((await state(owner)).sessions,[original[0]])
    assert.equal((await state(first)).signedIn,false)
    assert.equal((await state(second)).signedIn,false)
    await select('Done')
    await menu.waitFor({state:'hidden'})
    await button(profile,'Manage devices').waitFor()
    for(const page of [owner,first,second])await page.close()
    await stopServers(children.slice(start))
    children.length=start
    console.log('Isolated session revocation, rejection, Cancel and all-other sign-out passed in '+theme)
  }
}

async function testDevices(accounts, studio) {
  const host = await launch(accounts, 'licensing')
  const phone = await open(await launch(studio, 'phone', host), { viewport: { width: 320, height: 850 } })
  const owner = await signIn(phone)
  assert.equal(await button(phone, 'Sync now').count(), 0)
  const web = await open(await launch(studio, 'web', host))
  const laptop = await open(await launch(studio, 'laptop', host))
  assert.equal(await signIn(web), owner)
  assert.equal(await signIn(laptop), owner)
  await button(phone, 'Refresh plan').click()
  await phone.getByText('Signed-in devices · 3 / 3').waitFor()
  const fourth = await open(await launch(studio, 'replacement', host))
  await googleLogin(fourth, address, true)
  await fourth.locator('.billing').getByText('Your plan’s device limit (3) has been reached. Sign out on another device and try again.', { exact: true }).waitFor()
  assert.equal((await snapshot(fourth, 'billing')).signedIn, false)
  await button(phone, 'Sign out other devices').click()
  await button(phone, 'Cancel').click()
  await phone.getByText('Signed-in devices · 3 / 3').waitFor()
  await button(phone, 'Sign out other devices').click()
  await button(phone, 'Confirm sign-out').click()
  await phone.getByText('Signed-in devices · 1 / 3').waitFor()
  for (const client of [web, laptop]) {
    await client.reload()
    await plan(client)
    await signInButton(client).waitFor()
  }
  await signInButton(fourth).waitFor()
  assert.equal(await signIn(fourth), owner)
  await fourth.getByTitle('Close plan').click()
  await route(fourth, 'create')
  await button(fourth, 'Blank post').click()
  await fourth.locator('.sv-modes [data-stage=design]').click()
  await button(fourth, 'Save project').click()
  await fourth.getByText('Saved locally', { exact: true }).waitFor()
  await fourth.getByTitle('Project options').click()
  await button(fourth, 'Rename').waitFor()
  assert.equal(await button(fourth, 'Sync project').count(), 0)
  assert.equal((await snapshot(phone, 'projects')).length, 0)
  console.log(
    'Three installation slots, fourth sign-in refused, cancellation, confirmed release, replacement and local-only projects passed.',
  )
}

async function testAccounts(accounts, studio, origin, first, second) {
  const desktop = await open(first)
  const other = await open(second, { viewport: { width: 390, height: 850 } })
  if (process.env.STUDIO_TEST_AUDIO_SYNC_ONLY === '1') {
    assert.equal(await signIn(desktop), await signIn(other))
    await testAccountMix(desktop, other)
    return
  }
  await existingGuest(desktop)
  await checkIdentity(desktop, 'Guest studio', 'Guest editor', true)
  const account = await signIn(desktop)
  assert.equal(await signIn(other), account)
  await checkIdentity(desktop, 'My workspace', 'Your profile')
  await checkIdentity(desktop, 'Creator studio', 'Local creator', true)
  await checkIdentity(other, 'My workspace', 'Your profile')
  await testKitTransfer(desktop, other)
  await testProjectHandoff(desktop, other)
  if (process.env.STUDIO_TEST_SOURCES === '1') await testAccountMix(desktop, other)
  await checkIdentity(desktop, 'Creator studio', 'Local creator')
  // Another tab on this installation stays pinned to the preceding generation.
  const stale = await browser.newPage()
  stale.setDefaultTimeout(12000)
  await stale.goto(first + '/#settings')
  await plan(stale)
  await planEmail(stale, address)
  await button(desktop, 'Sign out on this device').click()
  await Promise.all([desktop.waitForEvent('load'), desktop.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()])
  await desktop.locator('.launch-head').waitFor()
  await desktop.goto(first + '/#settings')
  await plan(desktop)
  await signInButton(desktop).waitFor()
  await checkIdentity(desktop, 'Guest studio', 'Guest editor')
  await Promise.all([
    stale.waitForResponse((r) => r.url() === first + '/api/billing' && r.status() === 409),
    stale.waitForEvent('load'),
    button(stale, 'Refresh plan').click(),
  ])
  await plan(stale)
  await signInButton(stale).waitFor()
  assert.deepEqual(await snapshot(desktop, 'kits'), { brand: null, packs: [] })
  assert.deepEqual(await snapshot(desktop, 'projects'), [])
  assert.equal((await snapshot(other, 'kits')).brand.name, 'Creator private')
  await button(other, 'Refresh plan').click()
  const signedIn = await (await other.request.get(second + '/api/billing')).json()
  assert.equal(signedIn.accountId, account)
  assert.equal(signedIn.signedIn, true)
  const nextAccount = await signIn(desktop, 'another@example.test')
  assert.notEqual(nextAccount, account)
  await checkIdentity(desktop, 'My workspace', 'Your profile')
  assert.deepEqual(await snapshot(desktop, 'kits'), { brand: null, packs: [] })
  assert.deepEqual(await snapshot(desktop, 'projects'), [])
  await button(desktop, 'Sign out on this device').click()
  await Promise.all([desktop.waitForEvent('load'), desktop.locator('.sign-out-prompt').getByRole('button',{name:'Sign out',exact:true}).click()])
  await desktop.locator('.launch-head').waitFor()
  await desktop.goto(first + '/#settings')
  assert.deepEqual(await snapshot(desktop, 'kits'), { brand: null, packs: [] })
  await plan(desktop)
  assert.equal(await signIn(desktop), account)
  await checkIdentity(desktop, 'Creator studio', 'Local creator')
  assert.equal((await snapshot(desktop, 'kits')).brand.name, 'Creator private')
  // Restart the receiving process against the same private SQLite directory.
  const previous = await snapshot(other, 'kits')
  await other.close()
  const processTwo = children[2]
  const stopped = once(processTwo, 'exit')
  processTwo.kill('SIGINT')
  await stopped
  const reopened = await launch(studio, 'second', origin)
  const restored = await browser.newPage()
  await restored.goto(reopened + '/#settings')
  await restored.locator('.ws-settings').waitFor()
  assert.deepEqual(await snapshot(restored, 'kits'), previous)
  console.log('EW-119 opt-in device transfer, service restart, second-user and guest isolation passed.')
  await testPolicy(desktop, origin, accounts, account)
  if (process.env.STUDIO_TEST_PRIVATE_ARCHIVE)
    await privateCollection(desktop, account, accounts, origin)
  await testDevices(accounts, studio)
  await testGuestClientAudio(accounts, studio)
  console.log(
    'Two local clients, one account, profile isolation, separate sign-out and stale-tab recovery passed.',
  )
}

// This entire policy store belongs to a temporary loopback test host, including
// the administrator role, ordinary subscriber and audit history.
async function testAdminSettings(accounts,studio){
  const out=process.env.STUDIO_RESULTS||'test-results/accounts'
  await mkdir(out,{recursive:true})
  const start=children.length
  const original=await launch(accounts,'plan-directory')
  const owner=await open(await launch(studio,'plan-owner',original),reviewDesktop)
  const subscriber=await open(await launch(studio,'plan-subscriber',original))
  const ownerID=await signIn(owner,'administrator@example.test')
  await signIn(subscriber,'subscriber@example.test')
  const service=children[start]
  const stopped=once(service,'exit')
  service.kill('SIGINT')
  await stopped
  await launch(accounts,'plan-directory',undefined,ownerID,new URL(original).port)
  const action='Manage plan settings'
  await subscriber.reload()
  await subscriber.locator('.ws-membership').waitFor()
  assert.equal(await button(subscriber,action).count(),0)
  const response=await subscriber.request.get(new URL('/api/billing',subscriber.url()).href)
  const denied=await subscriber.request.get(new URL('/api/account/policy',subscriber.url()).href,{headers:{[header]:response.headers()[header]}})
  assert.equal(denied.status(),403)
  await owner.reload()
  const profile=owner.locator('.ws-membership')
  const settings=owner.locator('.pa-simple:not(.pa-confirm)')
  const confirm=owner.locator('.pa-confirm')
  const openAdmin=async()=>{
    await button(profile,action).click()
    await settings.getByLabel('Articles',{exact:true}).waitFor()
  }
  const state=()=>snapshot(owner,'account/policy')
  const toggle=settings.getByLabel('Articles',{exact:true})
  for(const theme of ['light','dark']){
    const shot=async id=>{
      await owner.evaluate(()=>document.fonts.ready)
      await owner.screenshot({path:out+'/'+id+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,id)
    }
    await owner.emulateMedia({colorScheme:theme})
    const before=await state()
    await openAdmin()
    assert.equal(await toggle.isChecked(),before.current.matrix.mini.articles===1)
    await toggle.click()
    await button(settings,'Cancel').click()
    assert.equal((await state()).version,before.version)
    await openAdmin()
    assert.equal(await toggle.isChecked(),before.current.matrix.mini.articles===1)
    await toggle.click()
    const planLabelFits = () => settings.getByRole('combobox', { name: 'Plan' }).evaluate(select => {
      const label = select.closest('label')
      const text = document.createRange()
      text.selectNodeContents(label.firstChild)
      const lines = [...text.getClientRects()].filter(box => box.width > 0)
      return lines.length === 1 && lines[0].bottom <= select.getBoundingClientRect().top
    })
    assert.ok(await planLabelFits(), 'Plan label should fit on one line above the selector')
    await shot('plansadmin')
    await button(settings,'Review changes').click()
    await confirm.getByText(/Mini · Articles/).waitFor()
    await shot('adminconfirm')
    assert.ok(await button(confirm,'Save changes').isDisabled())
    assert.equal((await state()).version,before.version)
    await button(confirm,'Back').click()
    await confirm.waitFor({state:'hidden'})
    assert.equal(await toggle.isChecked(),before.current.matrix.mini.articles!==1)
    await owner.setViewportSize({width:320,height:640})
    assert.ok(await settings.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await planLabelFits(), 'Plan label must not wrap at 320 px')
    await button(settings,'Review changes').click()
    await confirm.getByRole('checkbox').check()
    assert.ok(await confirm.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await owner.setViewportSize(reviewDesktop.viewport)
    await button(confirm,'Save changes').click()
    await settings.getByText('Published version '+(before.version+1)).waitFor()
    const after=await state()
    assert.equal(after.version,before.version+1)
    assert.equal(after.current.matrix.mini.articles,1-before.current.matrix.mini.articles)
    assert.equal(after.history[0].actor,ownerID)
    assert.deepEqual(after.history[0].changes,['mini · articles  '+before.current.matrix.mini.articles+' → '+after.current.matrix.mini.articles])
    await button(settings,'Cancel').click()
  }
  await owner.close()
  await subscriber.close()
  await stopServers(children.slice(start))
  children.length=start
  console.log('Disposable admin and subscriber, explicit confirmation, audit and reversible draft checks passed.')
}

async function stopServers(servers){
  await Promise.all(
    servers.map(async (server) => {
      if (server.exitCode !== null || server.signalCode !== null) return
      const stopped = once(server, 'exit')
      server.kill('SIGINT')
      await stopped
    }),
  )
}

let browser
try {
  const accounts = build('accounts', './internal/adapters/accounthost')
  const studio = build('studio', '-tags', 'server', '.')
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const deviceCheck=process.argv.includes('--devices-only')
  const adminCheck=process.argv.includes('--admin-only')
  if(!adminCheck)await testDeviceSettings(accounts,studio)
  if(!deviceCheck)await testAdminSettings(accounts,studio)
  if(!deviceCheck&&!adminCheck){
    const origin = await launch(accounts, 'central')
    const first = await launch(studio, 'first', origin)
    const second = await launch(studio, 'second', origin)
    await testAccounts(accounts, studio, origin, first, second)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await stopServers(children)
  await rm(home, { recursive: true, force: true })
}
