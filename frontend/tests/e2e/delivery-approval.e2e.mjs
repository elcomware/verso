// Real loopback project and queue. Manual destinations only.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/delivery-approval'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(10000)
const api = async (path) => (await page.request.get(url + '/api/' + path)).json()
const rows = () => api('deliveries')
const byName = (name, root = page) => root.getByRole('button', { name, exact: true })
const click = async (name, root = page) => byName(name, root).click()
const planner = page.locator('dialog.ew-planner')
const schedule = async () => {
  await page.getByTitle('Project options').click()
  await click('Schedule post')
  await planner.waitFor()
}
const fb = planner.getByRole('article', { name: /Facebook/ })
const li = planner.getByRole('article', { name: /LinkedIn/ })
async function approve(row, name) {
  await click('Review saved output', row)
  const local = row.locator('.delivery-approval')
  await local.locator('img').waitFor()
  await local.getByLabel('Your name').fill(name)
  const confirm = byName('Approve delivery', local)
  assert.equal(await confirm.isDisabled(), true)
  await local.getByRole('checkbox').check()
  await local.getByLabel('Your name').fill(name + ' K.')
  assert.equal(await confirm.isDisabled(), true)
  await local.getByRole('checkbox').check()
  assert.equal(await local.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
  await page.screenshot({ path: out + '/' + name + '.png' })
  await confirm.click()
  await local.getByText('Local approval by ' + name + ' K.', { exact: false }).waitFor()
}
try {
  await page.goto(url + '/?start=post#canvas')
  // The navigation event precedes React's canvas mount on a cold start.
  // Send Ctrl+S only once the initial artwork is visible to the operator.
  await page.locator('.pe-board canvas[width="1080"]').first().waitFor()
  await saveLocal(page)
  const [project] = await api('projects')
  assert.ok((await api('channels')).every((c) => !c.connected))
  await schedule()
  await click('LinkedIn', planner)
  await click('Facebook', planner)
  await planner.getByLabel('Require named approval before delivery').check()
  await planner.getByRole('combobox', { name: 'Audience' }).selectOption('limited')
  await planner.locator('.ep-options > .ep-label textarea').fill('Community workshop')
  await click('Prepare for review', planner)
  await fb.getByText('Needs approval').waitFor()
  const pending = await rows()
  assert.equal(pending.length, 2)
  for (const job of pending) {
    assert.equal(job.status, 'awaiting')
    assert.equal(job.auto, false)
    assert.equal(job.approval.projectId, project.id)
    assert.equal(job.approval.revision, project.revision)
    assert.equal(job.approval.audience, 'limited')
    assert.equal(job.approval.channel, job.channel)
    assert.equal(job.approval.output, 'image/jpeg')
    assert.equal(job.approval.approver, undefined)
  }
  assert.notEqual(pending[0].approval.fingerprint, pending[1].approval.fingerprint)
  assert.equal((await api('deliveries/due')).due, 0)
  assert.equal(await byName('I posted this', fb).count(), 0)
  assert.equal(await byName('Reschedule', fb).count(), 0)
  await approve(fb, 'Lou')
  assert.equal((await api('deliveries/due')).due, 1)
  await page.setViewportSize({ width: 360, height: 720 })
  await approve(li, 'Ama')
  assert.equal(await planner.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
  await click('Withdraw approval and hold', fb)
  await click('Keep approval', fb)
  assert.equal((await api('deliveries/due')).due, 2)
  await click('Withdraw approval and hold', fb)
  await click('Confirm withdrawal', fb)
  await fb.getByText('On hold').waitFor()
  assert.equal((await api('deliveries/due')).due, 1)
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.getByTitle('Duplicate page', { exact: true }).click()
  await saveLocal(page)
  assert.ok(
    (await rows()).every((j) => j.status === 'held' && j.approval.approvedAt && j.approval.invalidatedAt),
  )
  assert.equal((await api('deliveries/due')).due, 0)
  await page.reload()
  await schedule()
  await planner.getByRole('button', { name: /^Queue/ }).click()
  await li.getByText('On hold').waitFor()
  assert.equal(await byName('I posted this', li).count(), 0)
  assert.equal(await byName('Image', li).count(), 0)
  assert.equal(await byName('Reschedule', li).count(), 0)
  await li.getByText('Local approval by Ama K.', { exact: false }).waitFor()
  await page.screenshot({ path: out + '/held.png' })
  assert.deepEqual(errors, [])
  console.log(
    'Two manual approvals isolated by destination. Narrow review, withdrawal, saved edits, hold, reload and original review history passed.',
  )
} catch (err) {
  console.error(errors, (await page.locator('body').innerText()).slice(-600))
  await page.screenshot({ path: out + '/failure.png' })
  throw err
} finally {
  await browser.close()
}
