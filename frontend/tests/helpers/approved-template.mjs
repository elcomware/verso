// EW-081. Reuse the actual profile and versions from workspace-actions.
// No network or approval is mocked here. The preceding Google login is local.
import assert from 'node:assert/strict'
import { createProject } from '../../src/features/projects/model.ts'
import { stack } from '../../src/features/layers/layers.ts'
import { saveLocal } from './save-local.mjs'

export async function attachTestLogo(page) {
  const png = await page.evaluate(() => {
    const mark = document.createElement('canvas')
    mark.width = 96
    mark.height = 48
    const ctx = mark.getContext('2d')
    ctx.fillStyle = '#73411D'
    ctx.fillRect(5, 5, 86, 38)
    return mark.toDataURL('image/png').split(',')[1]
  })
  await page.getByLabel('Upload brand logo').setInputFiles({
    name: 'mark.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
  })
  await page.getByRole('img', {name: 'Logo proof'}).waitFor()
}

export async function approvedTemplate(page, api, url) {
  const tap = name => page.getByRole('button', {name, exact: true}).first().tap()
  const board = page.locator('.pe-board')
  const profile = await api('billing')
  assert.equal(profile.workspace.role, 'editor')
  assert.ok(!profile.workspace.actions.includes('kits.publish'))
  const approved = await api('kit-releases/2')
  assert.ok(approved.logo.startsWith('data:image/png;base64,'))
  const known = new Set((await api('projects')).map(p => p.id))
  async function savedCopy() {
    await board.waitFor()
    await saveLocal(page, false)
    const created = (await api('projects')).filter(p => !known.has(p.id))
    assert.equal(created.length, 1)
    known.add(created[0].id)
    return api('projects/' + created[0].id)
  }

  const source = createProject(approved)
  source.name = 'Field workshop'
  const first = source.pages[0]
  first.en.title = 'Field notes'
  first.layers = stack(first).map(l => l.kind === 'brand' ? {...l, locked: true} : l)
  await page.goto(url + '/#projects')
  await page.locator('.ss-projects input[accept*=".json"]').setInputFiles({
    name: 'workshop.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(source)),
  })
  const original = await savedCopy()

  await page.goto(url + '/#templates')
  await page.getByLabel('Template collection').selectOption({ label: 'My templates' })
  await page.locator('.sh-open').filter({ hasText: source.name }).first().tap()
  const dialog = page.getByRole('dialog', { name: source.name })
  await dialog.getByLabel('Choose size').selectOption('story')
  assert.equal(await dialog.locator('.sh-copy-lock input').isChecked(), false)
  await dialog.getByRole('button', { name: 'Use template' }).tap()
  await board.waitFor()
  await tap('Edit on canvas')
  const text = page.locator('.direct-copy')
  await text.waitFor()
  assert.equal(await text.textContent(), first.en.title)
  await page.keyboard.insertText('Meet the team')
  await page.keyboard.press('Control+Enter')
  await text.waitFor({state: 'detached'})
  await tap('Backgrounds')
  await tap('Page colour ' + approved.accent.toUpperCase())
  await tap('Close tools')
  const copy = await savedCopy()
  const [changed] = copy.pages
  assert.equal(copy.format, 'story')
  assert.equal(changed.en.title, 'Meet the team')
  assert.equal(changed.fill.toUpperCase(), approved.accent.toUpperCase())
  assert.deepEqual(changed.brand, approved)
  assert.deepEqual(changed.layers.find(l => l.kind === 'brand'), first.layers.find(l => l.kind === 'brand'))
  assert.deepEqual(await api('projects/' + original.id), original)
  assert.deepEqual(await api('kit-releases/2'), approved)
  console.log('360px editor copied a template using approved kit v2, changed headline and palette background, and retained the locked logo.')
}
