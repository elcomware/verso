import { assertManagedDialog } from '../helpers/managed-dialog.mjs'
// Exercise the production workspace and real local project store. The owner
// session, consent status and remote Drive files are isolated fixtures.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { syncFolder, versionName } from '../../src/features/drive/driveVersions.ts'
import { createProject } from '../../src/features/projects/model.ts'

const out = process.env.STUDIO_RESULTS || 'test-results/drive-files'
await mkdir(out, { recursive: true })
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1280, height: 840 }, acceptDownloads: true, serviceWorkers: "block", deviceScaleFactor: 2 })
page.setDefaultTimeout(15000)
const errors = []
await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort())
const paired = async id => {
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme})
    await page.locator('html[data-theme='+colorScheme+']').waitFor({state:'attached'})
    await page.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})))
    })
    if(id==='settings-drive'){
      const activity=page.locator('.ds-recent-list > div').first()
      await activity.waitFor()
      const rect=await activity.boundingBox()
      assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=960,JSON.stringify({colorScheme,rect,viewport:page.viewportSize()}))
      console.log(colorScheme,'first recent activity visible',Math.round(rect.y),Math.round(rect.y+rect.height))
    }
    if(id==='settings-conflict'){
      const conflict=page.getByRole('dialog',{name:'Choose a version'})
      const safetyNote=conflict.locator('.ds-safe-choice small')
      // DOM text alone cannot prove the safety explanation is fully readable.
      for(const [width,height] of [[1480,960],[768,1024],[390,844],[320,640]]){
        await page.setViewportSize({width,height})
        await safetyNote.scrollIntoViewIfNeeded()
        const visible=await safetyNote.evaluate(el=>{
          const range=document.createRange()
          range.selectNodeContents(el)
          const box=el.getBoundingClientRect()
          const lines=Array.from(range.getClientRects())
          return {
            wrap:getComputedStyle(el).whiteSpace,
            fits:lines.length>0&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1&&
              lines.every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1&&r.top>=0&&r.bottom<=innerHeight+1)
          }
        })
        assert.notEqual(visible.wrap,'nowrap','Conflict safety note must wrap')
        assert.ok(visible.fits,colorScheme+' '+width+' full conflict safety note is visible')
        assert.ok(await conflict.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      }
      await page.setViewportSize({width:1480,height:960})
      await conflict.evaluate(el=>{el.scrollTop=0})
    }
    if(id==='settings-conflict'||id==='switchdrive')await assertManagedDialog(page.locator('dialog.verso-dialog[open]').last(),colorScheme)
    await page.screenshot({path:out+'/'+id+'-'+colorScheme+'.png',animations:'disabled'})
    console.log(colorScheme,id)
  }
}

page.on('pageerror', (e) => errors.push(e.message))
const root = { id: 'root', name: 'Atelier', folder: true, parentId: 'app' }
const records = new Map([[root.id, root]])
const blobs = new Map()
let corrupted = false
let driveMetadataReads=0
const generation = 'drive-owner-fixture'
// The account fixture owns one isolated local store. Verify the simulated
// workspace header first, then proxy only its project and kit endpoints to
// the acceptance host, which has no account service or workspace header.
await page.route(base + '/api/**', async (route) => {
  const req = route.request()
  const u = new URL(req.url())
  if (req.headers()['x-studio-workspace'] !== generation || !/^\/api\/(projects|kits)(\/|$)/.test(u.pathname))
    return route.fulfill({ status: 404, json: {} })
  const response = await page.request.fetch(req.url(), {
    method: req.method(),
    data: req.postDataBuffer() ?? undefined,
    headers: { 'Content-Type': 'application/json' },
  })
  return route.fulfill({ response })
})
await page.route(base + '/api/drive**', async (route) => {
  const request = route.request()
  assert.equal(request.headers()['x-studio-workspace'], generation)
  const { pathname, searchParams } = new URL(request.url())
  const parent = searchParams.get('parent') || root.id
  const entries = [...records.values()].filter((v) => v.parentId === parent)
  if (pathname === '/api/drive') { driveMetadataReads++; return route.fulfill({ json: { folder: records.get(parent), entries } }) }
  if (pathname === '/api/drive/download') {
    const id = searchParams.get('id')
    return route.fulfill({
      body: corrupted ? Buffer.from('invalid') : blobs.get(id),
      contentType: records.get(id).mime,
    })
  }
  const upload = pathname === '/api/drive/upload'
  const payload = upload ? { name: searchParams.get('name'), parent } : request.postDataJSON()
  const item = payload.id ? records.get(payload.id) : { id: 'entry' + records.size, folder: !upload }
  if (payload.parent) item.parentId = payload.parent
  if (payload.name) item.name = payload.name
  if (upload) {
    const data = request.postDataBuffer()
    item.size = data.length
    item.digest = createHash('sha256').update(data).digest('hex')
    item.mime = request.headers()['content-type']
    blobs.set(item.id, data)
  }
  records.set(item.id, item)
  return route.fulfill({ json: item })
})
let role = 'owner',
  consent = true
const accountId = '1'.repeat(32)
await page.route(base + '/api/billing', (r) =>
  r.fulfill({
    headers: { 'X-Studio-Workspace': generation },
    json: {
      configured: true,
      tier: 'mini',
      accountEnabled: true,
      signedIn: true,
      accountId,
      email: 'owner@example.test',
      workspace: {
        id: accountId,
        role,
        actions: [
          'projects.read',
          'projects.write',
          'projects.delete',
          'members.manage',
          'jobs.read',
          'jobs.write',
          'jobs.comment',
          'jobs.approve',
          'jobs.publish',
          'jobs.cancel',
          'channels.manage',
        ],
      },
    },
  }),
)
let checked = 0, disconnects = 0
await page.route(base + '/api/account/google/disconnect',r=>{
  assert.equal(r.request().method(),'POST')
  assert.equal(r.request().headers()['x-studio-workspace'],generation)
  disconnects++
  consent=false
  return r.fulfill({json:{enabled:true,linked:true,drive:false}})
})
await page.route(base + '/api/account/google/status', (r) => {
  checked++
  return r.fulfill({ json: { enabled: true, linked: true, drive: consent } })
})
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
const click = (name, root) => button(name, root).click()
const drive = page.locator('dialog.studio-drive')
const form = drive.locator('form')
const folder = page.locator('.df-open')
const name = page.getByLabel('Name in Drive')
const shot = (title) => page.screenshot({ path: out + '/' + title + '.png' })
try {
  const source = { ...createProject(), name: 'Workshop' }
  const save = await page.request.put(base + '/api/projects/' + source.id, { data: source })
  assert.equal(save.ok(), true)
  await page.goto(base + '/#settings')
  await click('Account', page.locator('.ws-settings'))
  await click('Open Google Drive')
  await drive.waitFor()
  assert.ok(checked > 0)
  await click('New folder')
  await name.fill('Campaign')
  await click('Create folder', form)
  await click('Rename Campaign')
  await name.fill('Lomé')
  await click('Rename', form)
  await button('Rename Lomé').waitFor()
  await click('Save a draft')
  await form.getByRole('combobox').selectOption(source.id)
  assert.equal(await button('Save a draft', form).isDisabled(), true)
  await form.getByRole('checkbox').check()
  await click('Save a draft', form)
  await page.locator('.df-item').nth(1).waitFor()
  const uploaded = records.get('entry2')
  assert.equal(uploaded.mime, 'application/json')
  assert.equal(JSON.parse(blobs.get(uploaded.id)).id, source.id)
  await shot('folder')
  await click('Move ' + uploaded.name)
  assert.equal(await button('Move here').isDisabled(), true)
  await folder.click()
  await click('Move here')
  await click('Restore ' + uploaded.name)
  await form.getByRole('checkbox').check()
  corrupted = true
  await click('Restore a copy', form)
  await drive.getByRole('alert').waitFor()
  const projects = async () => await (await page.request.get(base + '/api/projects')).json()
  assert.equal((await projects()).length, 1)
  corrupted = false
  await click('Restore a copy', form)
  await page.getByText(/New copy in My projects/).waitFor()
  const rows = await projects()
  assert.equal(rows.length, 2)
  assert.equal(rows.find((p) => p.id !== source.id).name, 'Workshop (copy)')
  await page.setViewportSize({ width: 360, height: 770 })
  await click('Upload original')
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  )
  await form
    .locator('input[type=file]')
    .setInputFiles({ buffer: png, mimeType: 'image/png', name: 'sample.png' })
  assert.equal(await button('Upload original', form).isDisabled(), true)
  assert.equal(blobs.size, 1)
  await form.getByRole('checkbox').check()
  await shot('original-phone')
  await click('Upload original', form)
  await click('Download sample.png')
  await form.getByRole('checkbox').check()
  const download = page.waitForEvent('download')
  await click('Download original', form)
  assert.equal((await download).suggestedFilename(), 'sample.png')
  assert.equal(blobs.size, 2)
  // The original is copied through the workspace's own media database.
  // A repeated import reuses the existing photo, preserving local metadata.
  for (const expected of ['Added to My uploads.', 'Already in My uploads.']) {
    await click('Download sample.png')
    await form.getByRole('checkbox').check()
    await form.getByLabel('Save image to').selectOption('library')
    assert.equal(await button('Add to My uploads', form).isDisabled(), true)
    await form.getByRole('checkbox').check()
    await click('Add to My uploads', form)
    await drive.getByText(expected, { exact: true }).waitFor()
  }
  await click('Upload original')
  await click('Choose from My uploads', form)
  const photos = form.getByLabel('Workspace photo')
  await photos.waitFor()
  assert.equal(await photos.locator('option').count(), 2)
  await photos.selectOption({ index: 1 })
  assert.equal(await name.inputValue(), 'sample.png')
  await form.getByRole('img', { name: 'sample.png' }).evaluate((el) => el.decode())
  await shot('library-phone')
  assert.equal(await button('Upload original', form).isDisabled(), true)
  await name.fill('Atelier.png')
  await form.getByRole('checkbox').check()
  await click('Upload original', form)
  await button('Download Atelier.png').waitFor()
  const copy = [...records.values()].find((v) => v.name === 'Atelier.png')
  assert.deepEqual(blobs.get(copy.id), png)
  await click('Close Drive')
  // Opt-in is per draft. A reconnection schedules changed content, while
  // manual backup can save a new version immediately. It never replaces one.
  const backups = page.locator('.drive-backups')
  const helpTitle = 'How Drive backups work'
  await click(helpTitle, backups)
  const help = backups.getByRole('dialog', { name: helpTitle })
  await help.waitFor()
  assert.match(await help.innerText(), /15 minutes/)
  assert.match(await help.innerText(), /creates a new project/)
  await click('Close help', help)
  assert.equal(await button('Automatic draft backups · 0', backups).getAttribute('aria-expanded'), 'false')
  await click('Automatic draft backups · 0', backups)
  await backups.getByText(/includes original videos, all audio tracks/).waitFor()
  await backups.getByLabel('Choose a draft').selectOption(source.id)
  assert.equal(blobs.size, 3)
  await click('Enable backup', backups)
  const current = backups.getByText(/Last backup/)
  await current.waitFor()
  assert.equal(blobs.size, 4)
  const day = new Date(source.updated).toISOString().slice(0, 10)
  const monthFolder = [...records.values()].find((v) => v.parentId === root.id && v.name === 'Backups · ' + day.slice(0, 7))
  assert.ok(monthFolder?.folder)
  const dayFolder = [...records.values()].find((v) => v.parentId === monthFolder.id && v.name === day)
  assert.ok(dayFolder?.folder)
  assert.equal([...records.values()].filter((v) => v.parentId === root.id && !v.folder).length, 0)
  const saved = () => [...records.values()].filter((entry) => entry.parentId === dayFolder.id && !entry.folder)
  const [first] = saved()
  assert.equal(saved().length, 1)
  assert.equal(first.digest, uploaded.digest)
  const content = JSON.parse(blobs.get(first.id))
  assert.equal(content.id, source.id)
  await click('Back up now', backups)
  await backups.locator('button:enabled').filter({ hasText: 'Stop backup' }).waitFor()
  assert.equal(blobs.size, 4)
  const updated = { ...content, name: 'Workshop tomorrow' }
  const reSave = await page.request.put(base + '/api/projects/' + source.id, { data: updated })
  assert.equal(reSave.ok(), true)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await backups.getByText('Pending', { exact: true }).waitFor()
  assert.equal(blobs.size, 4)
  await click('Back up now', backups)
  await current.waitFor()
  assert.equal(blobs.size, 5)
  assert.equal(saved().length, 2)
  assert.equal(JSON.parse(blobs.get(saved()[1].id)).name, updated.name)
  assert.equal(JSON.parse(blobs.get(first.id)).name, source.name)
  await shot('backup-phone')
  const trashKey = 'social-studio.account.' + accountId + '.trash'
  await page.evaluate(([key, id]) => localStorage.setItem(key, JSON.stringify([id])), [trashKey, source.id])
  const countBeforeTrash = records.size
  await click('Back up now', backups)
  await backups.getByText('Paused while in trash', { exact: true }).waitFor()
  assert.equal(records.size, countBeforeTrash)
  await page.evaluate((key) => localStorage.removeItem(key), trashKey)
  await click('Stop backup', backups)
  await button('Automatic draft backups · 0', backups).waitFor()
  assert.equal(await button('Back up now', backups).count(), 0)
  await page.evaluate(() => localStorage.setItem('social-studio.account-language', 'fr'))
  await page.reload()
  await click('Compte', page.locator('.ws-settings'))
  await button('Sauvegardes automatiques · 0', backups).waitFor()
  await click('Comment fonctionnent les sauvegardes Drive ?', backups)
  await click('Fermer l’aide', backups)
  await click('Ouvrir Google Drive')
  await folder.filter({ hasText: 'Lomé' }).waitFor()
  await folder.filter({ hasText: monthFolder.name }).click()
  await folder.filter({ hasText: dayFolder.name }).click()
  await drive.locator('.df-item').filter({ hasText: first.name }).waitFor()
  assert.equal(await button('Nouveau dossier', drive).count(), 1)
  assert.equal(await page.locator('.df-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
  await shot('fr-phone')
  await click('Fermer Drive')
  await page.evaluate(() => localStorage.setItem('social-studio.account-language', 'en'))
  role = 'editor'
  await page.reload()
  await click('Account', page.locator('.ws-settings'))
  await page.getByText(/Only the owner can save/).waitFor()
  assert.equal(await button('Open Google Drive').count(), 0)
  role = 'owner'
  consent = false
  await page.reload()
  await click('Account', page.locator('.ws-settings'))
  await button('Connect Google Drive').waitFor()
  assert.equal(await button('Open Google Drive').count(), 0)
  assert.equal(blobs.size, 5)
  assert.equal(await button('Sync now').count(), 0)
  consent = true
  await page.reload()
  await click('Account', page.locator('.ws-settings'))
  const sync = page.locator('.drive-sync')
  const selectDraft = (id) => sync.getByLabel('Compare a draft').selectOption(id)
  const local = async (id = source.id) => (await page.request.get(base + '/api/projects/' + id)).json()
  await click('Sync now', sync)
  await selectDraft(source.id)
  await click('Send to Drive', sync)
  await sync.getByText('Version saved in Drive.').waitFor()
  const shared = [...records.values()].find((v) => v.name === syncFolder)
  assert.ok(shared?.folder)
  const [initial] = [...records.values()].filter((v) => v.parentId === shared.id)
  const remote = (doc, previous) => {
    // A second installation has its own save counter. No time ordering
    // or greater revision number is required to recognise its successor.
    const data = Buffer.from(JSON.stringify(doc))
    const digest = createHash('sha256').update(data).digest('hex')
    const file = {
      name: versionName(doc, digest, previous?.digest), id: 'entry' + records.size,
      mime: 'application/json', size: data.length, folder: false, digest, parentId: shared.id,
    }
    records.set(file.id, file)
    blobs.set(file.id, data)
    return file
  }
  const beforeSync = await local()
  const beforeCount = (await projects()).length
  await selectDraft(source.id)
  await sync.getByText('Up to date.').waitFor()
  const auto = sync.getByLabel(/Check this draft for Drive updates/)
  assert.equal(await auto.isChecked(), false)
  await auto.check()
  const next = remote({ ...beforeSync, name: 'Workshop in Accra', revision: 1 }, initial)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await sync.getByText(/Drive changes to review/).waitFor()
  assert.equal((await local()).name, beforeSync.name)
  await click('Sync now', sync)
  await selectDraft(source.id)
  await sync.getByText(/newer Drive version/).waitFor()
  assert.equal(await sync.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
  await sync.locator('.ds-compare').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shot('compare-phone')
  await click('Use Drive version', sync)
  await sync.getByText(/Local draft updated/).waitFor()
  const refreshed = await local()
  assert.equal(refreshed.name, 'Workshop in Accra')
  assert.equal(refreshed.revision, beforeSync.revision + 1)
  assert.equal((await projects()).length, beforeCount)
  const interim = remote({ ...refreshed, name: 'Workshop preview' }, next)
  await selectDraft(source.id)
  await sync.getByText(/newer Drive version/).waitFor()
  const later = remote({ ...refreshed, name: 'Workshop in Kumasi' }, interim)
  await click('Use Drive version', sync)
  await sync.getByRole('alert').waitFor()
  assert.equal((await local()).name, refreshed.name)
  await click('Sync now', sync)
  await selectDraft(source.id)
  await sync.getByText(/newer Drive version/).waitFor()
  const concurrent = { ...refreshed, name: 'Local edits' }
  assert.ok((await page.request.put(base + '/api/projects/' + source.id, { data: concurrent })).ok())
  await click('Use Drive version', sync)
  await sync.getByRole('alert').waitFor()
  assert.equal((await local()).name, concurrent.name)
  await click('Sync now', sync)
  await selectDraft(source.id)
  const conflict=page.getByRole('dialog',{name:'Choose a version'})
  await conflict.getByText(/Changes overlap/).waitFor()
  const latest=await local()
  await click('Cancel',conflict)
  assert.deepEqual(await local(),latest)
  assert.equal((await projects()).length,beforeCount)
  await page.setViewportSize({width:1480,height:960})
  const openDrive=()=>click('Google Drive & sync',page.locator('.ws-settings'))
  await openDrive()
  await button('Change folder').waitFor()
  await paired('settings-drive')
  await click('Sync now',sync)
  await selectDraft(source.id)
  await conflict.getByText(/Changes overlap/).waitFor()
  await conflict.locator('.ds-photo img[data-rendered]').nth(1).waitFor()
  await conflict.getByText('Neither original is replaced.',{exact:false}).waitFor()
  await paired('settings-conflict')
  assert.equal(await button('Use Drive version', sync).count(), 0)
  assert.equal(await button('Send to Drive', sync).count(), 0)
  await click('Keep both', sync)
  await sync.getByText(/Both drafts are in My projects/).waitFor()
  assert.equal((await local()).name, concurrent.name)
  assert.ok((await projects()).some((r) => r.name === 'Workshop in Kumasi (copy)'))
  assert.equal(JSON.parse(blobs.get(later.id)).name, 'Workshop in Kumasi')
  // New device import preserves the original ID and becomes idempotent.
  const elsewhere = { ...createProject(), name: 'Remote only', revision: 8 }
  remote(elsewhere)
  await click('Sync now', sync)
  await selectDraft(elsewhere.id)
  await click('Get this draft', sync)
  await sync.getByText(/Local draft updated/).waitFor()
  assert.equal((await local(elsewhere.id)).name, elsewhere.name)
  assert.equal((await local(elsewhere.id)).revision, 1)
  await selectDraft(elsewhere.id)
  await sync.getByText('Up to date.').waitFor()
  assert.equal((await projects()).length, beforeCount + 2)
  const allLocal=await projects()
  const folderId='campaign_side'
  const destination={id:folderId,name:'Spring campaign',parentId:root.id,folder:true}
  records.set(folderId,destination)
  const chooseParent=async(id)=>{
    await click('Change folder')
    const choose=page.getByRole('dialog',{name:'Change Drive folder'})
    await choose.getByLabel('Folder for synced drafts').selectOption(id)
    return choose
  }
  const savedDocument=await local()
  const initialFiles=records.size
  await click('Cancel',await chooseParent(folderId))
  assert.equal(records.size,initialFiles)
  await click('Use folder',await chooseParent(folderId))
  await page.getByText(/Spring campaign .* Synced drafts/).waitFor()
  await page.reload()
  await openDrive()
  await page.getByText(/Spring campaign .* Synced drafts/).waitFor()
  await click('Sync now',sync)
  await selectDraft(source.id)
  await click('Send to Drive',sync)
  await sync.getByText('Version saved in Drive.').waitFor()
  const sub=[...records.values()].find(row=>row.parentId===folderId&&row.name===syncFolder)
  assert.ok(sub?.folder)
  assert.equal([...records.values()].filter(row=>row.parentId===sub.id).length,1)
  assert.equal(JSON.parse(blobs.get(later.id)).name,'Workshop in Kumasi')
  const destinationCount=records.size
  destination.name='Moved folder'
  await click('Sync now',sync)
  await sync.getByRole('alert').waitFor()
  assert.equal(records.size,destinationCount)
  await click('Use folder',await chooseParent(''))
  await page.locator('.ds-pref').getByText('1 watched').waitFor()
  const watched=page.locator('.ds-watch-list').getByRole('switch')
  const active=watched.and(page.locator('[aria-checked=true]'))
  await active.waitFor()
  if(!await active.isDisabled()){
    const label=await active.getAttribute('aria-label')
    assert.ok(label)
    await active.click()
    await page.locator('.ds-pref').getByText('0 watched').waitFor()
    await page.getByRole('switch',{name:label,exact:true}).click()
    await page.locator('.ds-pref').getByText('1 watched').waitFor()
  }else{
    await active.locator('..').getByText('Compare changes before changing the watch.',{exact:true}).waitFor()
  }
  // Pause the independent upload fixture; this check concerns metadata only.
  await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.endsWith('.drive-backup.v1')).forEach(k=>localStorage.setItem(k,'[]')))
  const master=page.getByRole('switch',{name:'Automatic comparisons',exact:true})
  await master.waitFor({timeout:3000})
  assert.equal(await master.getAttribute('aria-checked'),'true')
  await master.click()
  assert.equal(await master.getAttribute('aria-checked'),'false')
  assert.equal(await active.count(),1,'pausing must retain explicit draft watches')
  const trigger=()=>page.evaluate(()=>window.dispatchEvent(new Event('studio:drivechange')))
  let reads=driveMetadataReads
  await trigger();await page.waitForTimeout(500)
  assert.equal(driveMetadataReads,reads,'paused checks never read Drive')
  await master.click()
  await page.getByLabel('Automatic comparison network',{exact:true}).selectOption('conserve')
  await page.evaluate(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true,effectiveType:'4g'}}))
  reads=driveMetadataReads
  await trigger();await page.waitForTimeout(500)
  assert.equal(driveMetadataReads,reads,'data saving blocks background metadata')
  await page.getByLabel('Automatic comparison network',{exact:true}).selectOption('any')
  await trigger()
  for(let i=0;i<30&&driveMetadataReads===reads;i++)await page.waitForTimeout(100)
  assert.ok(driveMetadataReads>reads,'explicit choice permits metadata on data-saving network')
  await page.getByLabel('Automatic comparison network',{exact:true}).selectOption('conserve')
  await page.reload();await openDrive()
  assert.equal(await page.getByLabel('Automatic comparison network',{exact:true}).inputValue(),'conserve')
  await paired('drive-comparison-policy')
  await click('Disconnect Drive')
  const disconnect=page.getByRole('dialog',{name:'Disconnect Google Drive?'})
  await disconnect.getByText(/Unsynced edits/).waitFor()
  await paired('switchdrive')
  await click('Cancel',disconnect)
  assert.equal(disconnects,0)
  await click('Disconnect Drive')
  await click('Confirm disconnect',disconnect)
  await button('Connect Google Drive').waitFor()
  assert.equal(disconnects,1)
  assert.equal(records.size,destinationCount)
  assert.deepEqual(await local(),savedDocument)
  assert.equal((await projects()).length,allLocal.length)
  assert.deepEqual(errors, [])
  console.log(
    'Drive fixture and local workspace passed. Folders, rename, nested move, confirmed draft, device and My uploads transfers, duplicate photo handling, corrupt download rejection, fresh copy, opt-in backup versions, French phone layout, owner consent, stable-ID import, remote comparison, metadata checks, stale save refusal and conflict copies.',
  )
} catch (e) {
  await shot('failure')
  console.error(errors, await page.locator('body').innerText())
  throw e
} finally {
  await browser.close()
}
