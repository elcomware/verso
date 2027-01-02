import { reviewDesktop } from '../helpers/review-viewport.mjs'
import { googleHost, registerInstallation, googleLogin } from '../fixtures/google-fixture.mjs'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { DatabaseSync } from 'node:sqlite'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const home = await mkdtemp(join(tmpdir(), 'studio-workspace-actions-'))
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('STUDIO_')))
const children = []
const errors = []
const author = 'owner@example.test'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const options = (page) => page.getByTitle('Project options').click()
let browser

function build(name, ...args) {
  if (process.env.STUDIO_WORKSPACE_BINS)
    return join(process.env.STUDIO_WORKSPACE_BINS, name === 'studio' ? 'verso-server' : name)
  const bin = join(home, name + (process.platform === 'win32' ? '.exe' : ''))
  execFileSync('go', [...(name === 'accounts' ? ['test', '-c'] : ['build']), '-buildvcs=false', '-o', bin, ...args], { cwd: root, env })
  return bin
}

async function launch(bin, name, origin) {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = String(socket.address().port)
  await new Promise((resolve) => socket.close(resolve))
  const host = '127.0.0.1:' + port
  const url = 'http://' + host
  registerInstallation(url, origin)
  const config = origin
    ? { STUDIO_ACCOUNT_URL: origin }
    : googleHost
  const args = origin ? ['-port', port] : ['-listen', host, '-project-sync']
  const server = spawn(bin, ['-data', join(home, name), ...args], {
    env: { ...env, ...config },
    stdio: 'inherit',
  })
  children.push(server)
  for (let n = 0; n < 120 && server.exitCode === null; n++) {
    if (await fetch(url + '/').catch(() => null)) return url
    await pause(50)
  }
  throw Error('Failed to start ' + name)
}

async function signIn(url, email, context) {
  const page = await browser.newPage({
    ...context,
    hasTouch: true,
    isMobile: true,
    timezoneId: 'Africa/Lome',
  })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(url + '/#settings')
  const settings = page.locator('.ws-settings')
  await click(settings, 'Account')
  await click(settings, 'Sign in')
  await googleLogin(page, email)
  const billing = await page.request.get(url + '/api/billing')
  const profile = await billing.json()
  assert.ok(profile.signedIn && profile.accountId)
  const headers = { 'x-studio-workspace': billing.headers()['x-studio-workspace'] }
  const api = async (path, data) => {
    const response = await page.request.fetch(url + '/api/' + path, {
      method: data ? 'POST' : 'GET',
      data,
      headers,
    })
    assert.ok(response.ok(), path + ' ' + response.status())
    return response.json()
  }
  assert.ok((await api('channels')).every((c) => !c.connected))
  assert.equal(profile.workspace.role, 'owner')
  assert.equal(profile.workspace.id, profile.accountId)
  return { page, api, account: profile.accountId }
}
const out = process.env.STUDIO_RESULTS || 'test-results'
await mkdir(out, { recursive: true })
const list = async (page) => {
  const toggle = button(page, 'Switch workspace')
  if (!(await toggle.isVisible())) await page.getByTitle('Toggle sidebar').click()
  await toggle.click()
  const dialog = page.getByRole('dialog', { name: 'Switch workspace' })
  await dialog.locator('fieldset:enabled').waitFor()
  return dialog
}
const credentials = async (page, url) => {
  const r = await page.request.get(url + '/api/billing')
  const profile = await r.json()
  return { profile, headers: { 'x-studio-workspace': r.headers()['x-studio-workspace'] } }
}
async function enter(page, button) {
  await Promise.all([page.waitForEvent('load'), button.click()])
  await page.locator('.ss-home').waitFor()
}
// Invitations are written only to the disposable loopback directory. The test
// publisher never connects to an SMTP service or a production account.
async function workspaceSettings(page,url,guest,organisationId){
  await page.goto(url+'/#settings')
  await click(page.locator('.ws-sections'),'Workspace')
  const members=page.locator('.ws-members')
  const dialog=page.getByRole('dialog')
  const change=async name=>{
    await click(members,'Rename workspace')
    await dialog.getByLabel('Workspace name').fill(name)
    await click(dialog,'Rename')
  }
  const current=async()=>(await credentials(page,url)).profile.workspace.organisation
  await change('  XYZ ')
  await dialog.getByRole('alert').waitFor()
  await click(dialog,'Cancel')
  assert.equal((await current()).name,'123')
  for(const theme of ['light','dark']){
    const shot=async id=>{
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+id+'-'+theme+'.png',animations:'disabled'})
      console.log(theme,id)
    }
    await page.emulateMedia({colorScheme:theme})
    await click(members,'Rename workspace')
    const workspace=dialog.getByLabel('Workspace name')
    await workspace.fill('    ')
    assert.ok(await button(dialog,'Rename').isDisabled())
    const name='Elm Studio '+theme
    await workspace.fill(name)
    await shot('renameorg')
    await click(dialog,'Rename')
    await members.getByText(name,{exact:true}).waitFor()
    assert.equal((await current()).id,organisationId)
    await click(members,'Invite member')
    const address=dialog.getByLabel('Email address')
    for(const value of ['invalid',author]){
      await address.fill(value)
      assert.ok(await button(dialog,'Send invitation').isDisabled())
    }
    await address.fill(guest)
    await dialog.getByLabel(/Reviewer/).check()
    await shot('settings-invite')
    await click(dialog,'Cancel')
    assert.equal(await members.getByText(guest).count(),0)
    await click(members,'Invite member')
    await address.fill('unknown@example.test')
    await click(dialog,'Send invitation')
    await dialog.getByRole('alert').waitFor()
    await address.fill(guest)
    await click(dialog,'Send invitation')
    const deadline=members.getByText(/Invitation pending · Expires/)
    await deadline.waitFor()
    const readable=await deadline.evaluate(el=>({wrap:getComputedStyle(el).whiteSpace,scroll:el.scrollWidth,width:el.clientWidth}))
    assert.ok(readable.wrap!=='nowrap'&&readable.scroll<=readable.width+1,'Complete deadline must be visible: '+JSON.stringify(readable))
    await shot('settings-org')
    await click(members,'Renew invitation')
    await click(dialog,'Cancel')
    await click(members,'Renew invitation')
    await click(dialog,'Renew invitation')
    await members.getByText('Invitation renewed for 7 days.').waitFor()
    const role=members.getByRole('combobox',{name:'Role for '+guest})
    await role.selectOption('reviewer')
    await click(dialog,'Cancel')
    assert.equal(await role.inputValue(),'editor')
    await role.selectOption('reviewer')
    await click(dialog,'Change role')
    await members.getByText('Membership updated.').waitFor()
    await page.waitForFunction(()=>document.querySelector('.ws-members select')?.value==='reviewer')
    await click(members,'Cancel invitation')
    await click(dialog,'Cancel')
    await members.getByText('Invitation pending').waitFor()
    await click(members,'Cancel invitation')
    await click(dialog,'Cancel invitation')
    await members.getByText('Invitation pending').waitFor({state:'hidden'})
  }
  await change('123')
  await members.getByText('123',{exact:true}).waitFor()
  assert.equal((await current()).id,organisationId)
  await page.goto(url+'/#home')
}
try {
  const service = build('accounts', './internal/adapters/accounthost')
  const studio = build('studio', '-tags', 'server', '.')
  const origin = await launch(service, 'central')
  const [url, other] = await Promise.all([
    launch(studio, 'installation', origin),
    launch(studio, 'mobile', origin),
  ])
  browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
  const welcome = await browser.newPage({ viewport: { width: 360, height: 790 } })
  await welcome.goto(url)
  await welcome.locator('.launch-head').getByRole('button',{name:'Sign in',exact:true}).click()
  await welcome.getByRole('heading', { name: 'Welcome to Verso' }).waitFor()
  await welcome.getByRole('button', { name: 'Sign in with Google' }).waitFor()
  await welcome.getByRole('button', { name: /as a guest/ }).waitFor()
  await welcome.screenshot({ path: out + '/account.png' })
  await welcome.close()
  const { page, api } = await signIn(url, author, reviewDesktop)
  const guest = 'editor@example.test'
  const { page: mobile } = await signIn(other, guest, { viewport: { width: 360, height: 820 } })
  const create = async (name) => {
    const dialog = await list(page)
    await click(dialog, 'Add a client')
    await page.getByLabel('Organisation name').fill(name)
    await enter(page, button(page, 'Create workspace'))
    const info = await credentials(page, url)
    assert.equal(info.profile.workspace.organisation.name, name)
    assert.notEqual(info.profile.accountId, info.profile.workspace.id)
    return info
  }
  const first = await create('XYZ')
  const writingSettings = async () => {
    await page.goto(url + '/#settings')
    await click(page, 'Writing')
    await page.locator('.vs-writing').waitFor()
  }
  await writingSettings()
  await page.getByLabel('Dictionary word').fill('Vallora')
  await click(page, 'Add word')
  await page.getByLabel('Reusable point').fill('Private XYZ note.')
  await click(page, 'Approve point')
  await page.goto(url + '/#home')
  await assert.rejects(api('projects'), /409/)
  const project = {
    id: 'same-id',
    name: 'Only XYZ',
    schema: 2,
    locale: 'en',
    format: 'portrait',
    revision: 0,
    pages: [
      {
        id: 'p1',
        duration: 5,
        zoom: 100,
        size: 82,
        align: 'left',
        logo: 'none',
        accent: 'silver',
        fill: '#184535',
        en: { title: 'Only XYZ', body: 'Preview for members' },
      },
    ],
  }
  const save = async (headers, doc) => {
    const r = await page.request.put(url + '/api/projects/same-id', { data: doc, headers })
    assert.equal(r.status(), 200, await r.text())
    return r.json()
  }
  const meta = await save(first.headers, project)
  const optin = await page.request.post(url + '/api/project-sync/same-id', {
    data: { revision: meta.revision, enabled: true },
    headers: first.headers,
  })
  assert.equal((await optin.json()).state, 'synced')
  const second = await create('123')
  await workspaceSettings(page,url,guest,second.profile.organisationId)
  await writingSettings()
  assert.equal(await page.locator('.vs-writing li').count(), 0)
  await page.goto(url + '/#home')
  assert.notEqual(first.profile.organisationId, second.profile.organisationId)
  const empty = await page.request.get(url + '/api/projects', { headers: second.headers })
  assert.deepEqual(await empty.json(), [])
  await save(second.headers, { ...project, name: 'Only 123' })
  const old = await page.request.get(url + '/api/projects', { headers: first.headers })
  assert.equal(old.status(), 409)
  let dialog = await list(page)
  await page.screenshot({ path: out + '/workspaces.png' })
  await click(dialog, 'Manage XYZ')
  await page.getByLabel('Verso account email').fill(guest)
  await click(page, 'Invite')
  await page.getByText(/Invitation pending · Expires/).waitFor()
  await page.screenshot({ path: out + '/members.png' })
  // Exercise the account service's true expiry boundary without waiting a
  // week. Only the disposable loopback account directory created above is
  // modified; no production identity, email, or account service is contacted.
  const expired=new DatabaseSync(join(home,'central','accounts.db'))
  try{
    const result=expired.prepare('UPDATE organisation_members SET invite_until=? WHERE organisation=? AND account=(SELECT id FROM accounts WHERE email=?) AND pending=1')
      .run(Math.floor(Date.now()/1000)-10,first.profile.organisationId,guest)
    assert.equal(Number(result.changes),1)
  }finally{expired.close()}
  const mobileDialog = await list(mobile)
  await mobileDialog.getByText(/Invitation expired/).waitFor()
  assert.ok(await button(mobileDialog,'Accept').isDisabled())
  await mobile.screenshot({path:out+'/invitation-expired.png'})
  await click(page,'Renew invitation')
  await page.getByText('Invitation renewed for 7 days.').waitFor()
  await click(mobileDialog,'Refresh')
  await mobileDialog.getByText(/Expires /).waitFor()
  assert.ok(await button(mobileDialog,'Accept').isEnabled())
  await click(mobileDialog, 'Accept')
  await mobileDialog.locator('fieldset:enabled').waitFor()
  assert.equal(await mobileDialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
  await mobile.screenshot({ path: out + '/phone.png' })
  await enter(mobile, mobileDialog.getByRole('button', { name: /XYZ/ }))
  const member = await credentials(mobile, other)
  assert.equal(member.profile.workspace.role, 'editor')
  await mobile.goto(other+'/#settings')
  await click(mobile.locator('.ws-sections'),'Workspace')
  const restricted=mobile.locator('.ws-members')
  await restricted.getByText(/Only the workspace owner/).waitFor()
  assert.equal(await button(restricted,'Rename workspace').count(),0)
  assert.equal(await button(restricted,'Invite member').count(),0)
  assert.equal(await restricted.getByText(author).count(),0)
  await mobile.goto(other+'/#home')
  assert.equal(member.profile.organisationId, first.profile.organisationId)
  const shared = await mobile.request.get(other + '/api/projects', { headers: member.headers })
  assert.deepEqual(
    (await shared.json()).map((p) => p.name),
    ['Only XYZ'],
  )
  // Move the member to review-only access. The original document and jobs
  // stay out of the review API. An approved image requires an explicit grant.
  await page.getByRole('combobox', { name: guest }).selectOption('reviewer')
  await page.getByText('Membership updated.', { exact: true }).waitFor()
  await click(page, 'All workspaces')
  await enter(page, page.locator('.org-select').filter({ hasText: 'XYZ' }))
  await writingSettings()
  await button(page, 'Forget vallora').waitFor()
  await button(page, 'Forget Private XYZ note.').waitFor()
  await mobile.reload()
  await mobile.getByRole('link', { name: 'Shared with me' }).click()
  await mobile.getByText('Private reviews', { exact: true }).waitFor()
  assert.equal(await mobile.getByText('Only XYZ', { exact: true }).count(), 0)
  await page.goto(url + '/#projects')
  await page.locator('.ws-open').filter({ hasText: 'Only XYZ' }).click()
  await options(page)
  await click(page, 'Sync project')
  await click(page, 'Share selected pages')
  await page.getByLabel('Reviewer email', { exact: true }).fill(guest)
  assert.equal(await page.getByLabel('Allow download 1').count(), 0)
  await page.screenshot({ path: out + '/share-review.png' })
  const [granted] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/account/reviews')),
    click(page, 'Grant access'),
  ])
  assert.equal(granted.status(), 200)
  assert.deepEqual(Object.keys(granted.request().postDataJSON().pages[0]).sort(), ['id', 'preview'])
  await page.getByText(/Review shared/).waitFor()
  await page.goto(url + '/#home')
  await page.reload()
  const received = await mobile.request.get(other + '/api/account/reviews', { headers: member.headers })
  assert.equal(received.status(), 200)
  const [grant] = await received.json()
  assert.equal(grant.pages[0].download, false)
  await click(mobile, 'Refresh reviews')
  await click(mobile, 'Review Only XYZ')
  await mobile.getByRole('img', { name: 'Page 1' }).waitFor()
  assert.equal(await mobile.getByRole('button', { name: /Download page/ }).count(), 0)
  await mobile.screenshot({ path: out + '/reviewer.png' })
  await click(await list(page), 'Manage XYZ')
  await click(page, 'Remove ' + guest)
  await click(page, 'Remove access')
  await page.getByText('Membership updated.', { exact: true }).waitFor()
  const revoked = await mobile.request.get(other + '/api/account/reviews/' + grant.id + '/p1/preview', {
    headers: member.headers,
  })
  assert.equal(revoked.status(), 403)
  assert.ok(!(await revoked.text()).includes('data:image'))
  const blocked = await mobile.request.get(other + '/api/projects', { headers: member.headers })
  assert.equal(blocked.status(), 403)
  await mobile.reload()
  await button(mobile, 'Switch workspace').waitFor()
  await enter(mobile, (await list(mobile)).getByRole('button', { name: /Personal workspace/ }))
  const personal = await credentials(mobile, other)
  assert.equal(personal.profile.workspace.id, personal.profile.accountId)
  assert.deepEqual(errors, [])
  console.log(
    'Two organisations, two installations, private local databases, protected membership and selected project sync passed.',
  )
} catch (e) {
  for (const ctx of browser?.contexts() ?? [])
    for (const p of ctx.pages())
      console.error(
        (
          await p
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-630),
      )
  throw e
} finally {
  await browser?.close()
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return
      const stopped = once(child, 'exit')
      child.kill('SIGINT')
      await stopped
    }),
  )
  await rm(home, { recursive: true, force: true })
}
