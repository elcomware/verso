// Run against a fresh local host. The list authorises each preview, and
// opening must check the full document again even if the preview was reused.
import assert from 'node:assert/strict'
import { measure, url, waitFrames } from './bench-profile.mjs'
import { saveLocal } from './save-local.mjs'

await measure(async (page) => {
  const projects = url + '/api/projects'
  const button = (name, root = page) => root.getByRole('button', {name, exact:true}).first()
  const home = page.locator('.sh-home')
  const board = page.locator('.pe-board canvas').first()
  const showProjects = async () => {
    await button('My projects', page.locator('.pe-head')).click()
    await page.locator('.ws-thumbnail canvas[data-rendered]').first().waitFor()
  }
  assert.deepEqual(await (await page.request.get(projects)).json(), [])
  await page.goto(url + '/#home')
  await button('My projects').click()
  await page.locator('.ws-open').first().click()
  await board.waitFor()
  await saveLocal(page, false)
  const [row] = await (await page.request.get(projects)).json()
  const endpoint = projects + '/' + row.id
  let reads = 0
  page.on('request', r => {
    if (r.method() === 'GET' && r.url() === endpoint) reads++
  })
  await showProjects()
  assert.equal(reads, 0, 'Projects reuses the saved cover')
  await button('Home').click()
  await home.locator('.agenda').waitFor()
  assert.equal(await home.locator('canvas').count(),0)
  await button('My projects').click()
  await page.locator('.ws-thumbnail canvas[data-rendered]').first().waitFor()
  await waitFrames(page)
  assert.equal(reads, 0, 'Visiting the schedule keeps the cover cached')

  // Simulate a second editor saving between preview and open.
  const change = async name => {
    const doc = await (await page.request.get(endpoint)).json()
    const response = await page.request.put(endpoint, { data: { ...doc, name } })
    assert.equal(response.ok(), true)
    const updated = await response.json()
    assert.equal(updated.revision, doc.revision + 1)
  }
  await change('Updated on another device')
  await page.locator('.ws-open').first().click()
  await board.waitFor()
  assert.equal(reads, 1)
  assert.equal(await page.locator('.pe-title b').innerText(), 'Updated on another device')
  // Keep the same name so only the save receipt can distinguish versions.
  await change('Updated on another device')
  await showProjects()
  assert.equal(reads, 2, 'Newer summary fetches the new cover')
  await page.locator('.ws-open').filter({hasText:'Updated on another device'}).click()
  await board.waitFor()
  assert.equal(reads, 3, 'Projects always re-reads on open')
  await showProjects()
  assert.equal(reads, 3, 'The just-opened revision is now reusable')
  // The preview is still visible, but opening now requires fresh permission.
  await page.route(endpoint, r => r.fulfill({status:403, json:{error:'Access no longer available'}}))
  await page.locator('.ws-open').filter({hasText:'Updated on another device'}).click()
  await page.getByText('Access no longer available', { exact:true }).waitFor()
  assert.equal(reads, 4)
  assert.equal(await board.count(), 0)
  console.log('Clean cover reuse, changed revisions, fresh reads on open and denied access passed.')
})
