import { openProjectFileAction } from '../helpers/project-file-menu.mjs'
// CW-33. Run from the repository root with two extracted loopback builds.
// node frontend/tests/e2e/r5-compat.mjs ../v5-native/extracted/Verso/verso-server bin/verso-server
// Each boot gets a fresh browser context. Only the disposable server profile is reused.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const args = process.argv.slice(2)
assert.equal(args.length, 2, 'Pass paths to the R5 and candidate verso-server executables')
const [r5, r6] = args.map(file => resolve(file))
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
async function fileHash(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}
const baseline = await fileHash(r5)
assert.equal(baseline, '04ea624c146eab9025ba44d3b069e66453875f632cd5033dbb4107213417e0de',
  'Expected the verified Linux x86-64 R5 loopback build')
const candidate = await fileHash(r6)
assert.notEqual(candidate, baseline)
console.log('Candidate SHA-256', candidate)
const home = await mkdtemp(join(tmpdir(), 'verso-r5-compat-'))
// Inspect persisted data only between clean shutdowns. Hash the original
// SQLite rows including BLOB bytes, revisions, dates and queued media. A
// whole-file comparison would flag the intentionally added R6 project.
function storedRows() {
  const db = new DatabaseSync(join(home, 'data', 'studio.db'), { readOnly:true })
  const records = {}
  try {
    for (const table of ['projects','articles','deliveries']) {
      const rows = db.prepare('SELECT * FROM ' + table).all()
      assert.ok(rows.length > 0, 'No persisted ' + table)
      for (const row of rows) {
        const key = table + '/' + row.id
        records[key] = digest(JSON.stringify(row, (_,v) => v instanceof Uint8Array ? digest(v) : v))
      }
    }
  } finally { db.close() }
  return records
}

const ports = new Set()
const projectName = 'R5 · Les ateliers de Lomé'
const title = 'R5 · Première édition'
const article = 'R5 · Carnet de quartier'
const paragraph = 'Le marché ouvre à huit heures. Les artisans préparent leurs étals.'
const caption = 'La première édition est prête.'
const wizardCaption = 'R6 · One checklist for every family.'
const button = (root, name) => root.getByRole('button', { name, exact: true })

// Let the kernel assign the listening port. Read the URL from the new host
// itself, so the test cannot accidentally connect to a running user profile.
async function boot(browser, executable, run) {
  const host = spawn(executable, ['-port', '0', '-data', join(home, 'data')], {
    cwd: home, env: { HOME: home, PATH: process.env.PATH }, stdio: ['ignore', 'ignore', 'pipe'],
  })
  const exited = new Promise(resolve => host.once('close', code => resolve(code)))
  let context
  try {
    const origin = await new Promise((resolve, reject) => {
      let output = ''
      const timer = setTimeout(() => reject(Error('Loopback startup timed out')), 15000)
      host.once('error', reject)
      host.stderr.on('data', chunk => {
        output += chunk
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+(?=\s)/)
        if (match) { clearTimeout(timer); resolve(match[0]) }
      })
      exited.then(() => { clearTimeout(timer); reject(Error(output || 'Server exited')) })
    })
    assert.ok(!ports.has(origin), 'Expected a fresh loopback origin')
    ports.add(origin)
    context = await browser.newContext({ viewport: {width:1440, height:950}, serviceWorkers:'block', timezoneId:'Africa/Lome' })
    const errors = []
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url())
      if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue()
      const queueWrite = req.method() === 'POST' && url.pathname.startsWith('/api/deliveries')
      const manual = queueWrite && run === createR5 && url.pathname === '/api/deliveries' && req.postDataJSON()?.auto === false
      if (url.origin !== origin || (queueWrite && !manual) || /^\/api\/(?:media\/(?:generation|search)|jobs|ai)(?:\/|$)/.test(url.pathname)) {
        errors.push(req.method() + ' ' + url.pathname)
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror', e => errors.push(e.message))
    const api = async path => {
      const response = await context.request.get(origin + '/api/' + path)
      assert.equal(response.status(), 200, path)
      return response.json()
    }
    assert.ok((await api('channels')).every(channel => !channel.connected))
    const result = await run(page, origin, api)
    assert.deepEqual(errors, [])
    return result
  } finally {
    try { await context?.close() }
    finally {
      host.kill('SIGTERM')
      await exited
    }
  }
}

async function articles(page, origin, legacy=false) {
  await page.goto(origin + '/#articles')
  await page.locator('.ss-writing').waitFor()
  if (await button(page, 'Browse & import').count()) {
    await button(page, 'Browse & import').click()
  } else {
    await page.goto(origin + '/#projects')
    if(legacy)await button(page, 'Import document').click()
    else await openProjectFileAction(page,'Import document')
    await button(page, 'Import article').click()
  }
  return page.locator('dialog.studio-articles')
}

async function createR5(page, origin, api) {
  for (const path of ['projects','articles','deliveries']) assert.deepEqual(await api(path), [])
  await page.goto(origin + '/?start=post#canvas')
  await page.locator('.pe-board canvas[width="1080"]').first().waitFor()
  await button(page, 'Edit on canvas').first().click()
  const editor = page.locator('.direct-copy')
  await editor.waitFor()
  await page.keyboard.insertText(title)
  await page.keyboard.press('Control+Enter')
  await editor.waitFor({state:'detached'})
  await page.getByTitle('Project options').click()
  await page.getByLabel('Project name', {exact:true}).fill(projectName)
  await button(page, 'Rename').click()
  await saveLocal(page)
  const [summary] = await api('projects')
  assert.equal(summary.name, projectName)
  const project = await api('projects/' + summary.id)
  assert.equal(project.pages[0].en.title, title)

  await page.getByTitle('Project options').click()
  await button(page, 'Schedule post').click()
  const modal = page.getByRole('dialog')
  await button(modal, 'LinkedIn').click()
  await modal.getByLabel('Custom post for LinkedIn').check()
  await modal.getByLabel('Caption for LinkedIn').fill(caption)
  await modal.getByLabel('Time for LinkedIn').fill('2038-09-14T10:30')
  const [scheduled] = await Promise.all([
    page.waitForResponse(r => r.url() === origin + '/api/deliveries' && r.request().method() === 'POST'),
    button(modal, 'Schedule post').click(),
  ])
  assert.ok(scheduled.ok())
  const [job] = await api('deliveries')
  assert.equal(job.channel, 'linkedin')
  assert.equal(job.caption, caption)
  assert.equal(job.scheduledAt, '2038-09-14T10:30:00Z')
  assert.ok(!job.auto && !job.receipt && !job.confirmedAt)
  await page.keyboard.press('Escape')

  const draft = await articles(page, origin,true)
  await button(draft, 'New article').click()
  await draft.getByRole('textbox', { name:'Headline', exact:true }).fill(article)
  await draft.getByLabel('Paragraph 1', {exact:true}).fill(paragraph)
  await button(draft, 'Save draft').click()
  await draft.getByText(/Draft saved/).waitFor()
  const [row] = await api('articles')
  assert.equal(row.title, article)
  assert.equal(row.status, 'draft')
  const paths = ['projects/' + summary.id, 'articles/' + row.id, 'deliveries', 'deliveries/' + job.id + '/media']
  const snapshot = {}
  for (const path of paths) {
    const data = await api(path)
    if (path.endsWith('/media')) assert.match(data.image, /^data:image\//)
    snapshot[path] = digest(JSON.stringify(data))
  }
  console.log('R5 saved a project, article draft and manual LinkedIn schedule with media.')
  return { summary, snapshot }
}

const verify = async (api, snapshot) => {
  for (const [path, hash] of Object.entries(snapshot))
    assert.equal(digest(JSON.stringify(await api(path))), hash, 'Changed stored content at ' + path)
}

async function reopen(page, origin, name) {
  await page.goto(origin + '/#projects')
  await page.locator('.ws-open').filter({has:page.getByText(name,{exact:true})}).click()
  await page.locator('.pe-board canvas[width="1080"]').first().waitFor()
  assert.equal(await page.locator('.pe-title').innerText(), name)
}

async function createR6(page, origin, api, old) {
  await verify(api, old.snapshot)
  await reopen(page, origin, old.summary.name)
  await page.goto(origin + '/#create')
  await button(page, 'Content wizard').click()
  const wizard = page.locator('dialog.cw-shell')
  const next = wizard.locator('.cw-bottom .cw-primary')
  await wizard.locator('.cw-examples button').first().click()
  await next.click()
  await wizard.getByLabel('Carousel', {exact:true}).check()
  await next.click()
  await wizard.locator('.cw-options button').first().click()
  await next.click()
  await button(wizard.locator('.cw-strip'), 'Carousel').click()
  await next.click()
  await wizard.locator('.cw-preview canvas[data-rendered]').waitFor()
  await wizard.locator('#cw-caption').fill(wizardCaption)
  await button(wizard, 'Open in Design').click()
  await wizard.waitFor({state:'hidden'})
  await page.locator('.pe-board canvas[width="1080"]').first().waitFor()
  await saveLocal(page)
  const list = await api('projects')
  assert.equal(list.length, 2)
  const summary = list.find(item => item.id !== old.summary.id)
  const path = 'projects/' + summary.id
  const saved = await api(path)
  assert.equal(saved.pages.length, 5)
  assert.ok(saved.pages[0].en.title.trim())
  assert.ok(JSON.stringify(saved).includes(wizardCaption))
  await verify(api, old.snapshot)
  console.log('R6 reopened the R5 project and saved an offline wizard carousel.')
  return { summary, snapshot: { [path]:digest(JSON.stringify(saved)) } }
}

let browser
try {
  browser = await chromium.launch({executablePath:process.env.STUDIO_BROWSER || undefined})
  const old = await boot(browser, r5, createR5)
  const persisted = storedRows()
  assert.equal(Object.keys(persisted).length, 3)
  const fresh = await boot(browser, r6, (page, origin, api) => createR6(page, origin, api, old))
  const saved = storedRows()
  assert.equal(Object.keys(saved).length, 4)
  for (const [key, value] of Object.entries(persisted)) assert.equal(saved[key], value, key)
  await boot(browser, r6, async (page, origin, api) => {
    await verify(api, {...old.snapshot,...fresh.snapshot})
    await reopen(page, origin, old.summary.name)
    await reopen(page, origin, fresh.summary.name)
    const draft = await articles(page, origin)
    await draft.locator('.ar-row').filter({hasText:article}).click()
    assert.equal(await draft.getByRole('textbox',{name:'Headline',exact:true}).inputValue(), article)
    assert.equal(await draft.getByLabel('Paragraph 1',{exact:true}).textContent(), paragraph)
    await button(draft, 'Close articles').click()
    await page.goto(origin + '/#home')
    await page.locator('.sh-home .ag-job').filter({hasText:projectName}).waitFor()
    assert.equal((await api('projects')).length, 2)
    assert.equal((await api('articles')).length, 1)
    await verify(api, {...old.snapshot,...fresh.snapshot})
    console.log('Restarted R6 and opened both projects, original draft and schedule. Saved contents and queued image unchanged.')
  })
  assert.deepEqual(storedRows(), saved)
  console.log('Original SQLite rows and media unchanged after both R6 boots.')
} finally {
  try { await browser?.close() }
  finally { await rm(home, {recursive:true, force:true}) }
}
