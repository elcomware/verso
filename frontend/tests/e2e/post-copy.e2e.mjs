import { chooseCarouselZip } from '../helpers/poster-export.mjs'
import {projectInput} from '../helpers/native.mjs'
// EW-026. Run against a fresh loopback server, with no provider accounts.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { createProject } from '../../src/features/projects/model.ts'
import { saveLocal } from '../helpers/save-local.mjs'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/post-copy'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({
  viewport: { width: 1366, height: 810 },
  hasTouch: true,
  acceptDownloads: true,
})
const api = async (path) => (await page.request.get(url + '/api/' + path)).json()
const tap = (name) => page.getByRole('button', { name, exact: true }).first().tap()
const field = (name) => page.getByLabel(name, { exact: true })
const at = (s) => page.locator(s)
const open = async (lang = 'en') => {
  await tap(lang === 'fr' ? 'Options du projet' : 'Project options')
  await tap('Edit caption')
  await at('.post-copy').waitFor()
}
const version = (id) => at('.post-copy > label select').selectOption(id)
const caption = field('Post caption')
const approved = at('.post-terms')
const errors = []
page.setDefaultTimeout(10000)
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/*', (r) =>
  r
    .request()
    .url()
    .startsWith(url + '/')
    ? r.continue()
    : r.abort(),
)
try {
  assert.ok((await api('channels')).every((c) => !c.connected))
  assert.deepEqual(await api('deliveries'), [])
  const doc = createProject()
  doc.platform = 'LinkedIn'
  const p = doc.pages[0]
  p.en.caption = 'Page caption'
  p.fr.caption = 'La page'
  p.copyOverrides = { portrait: { en: { caption: { value: 'Portrait caption' } } } }
  p.channelCaptions = { fr: { linkedin: 'Rendez-vous à Lomé' } }
  await page.goto(url + '/#projects')
  await at('.ss-projects input[accept*=".verso,"]').setInputFiles(projectInput(doc))
  await at('.pe-board canvas').first().waitFor()
  await open()
  assert.equal(await caption.inputValue(), 'Portrait caption')
  await field('Alternative text').fill('Open studio')
  await version('linkedin')
  assert.equal(await caption.inputValue(), 'Portrait caption')
  await caption.fill('Hello 👋')
  await at('.post-count').filter({ hasText: 'LinkedIn · 7 / 900' }).waitFor()
  await approved.locator('summary').tap()
  const draft = approved.locator('input')
  const kind = approved.locator('select')
  await kind.selectOption('link')
  await draft.fill('http://example.org')
  await tap('Approve for reuse')
  await approved.getByRole('alert').waitFor()
  assert.equal(await at('.post-term').count(), 0)
  const terms = [
    ['hashtag', '#Lomé'],
    ['mention', '@team'],
    ['cta', 'Join us'],
    ['link', 'https://example.org/join'],
    ['cta', 'Private unused draft'],
  ]
  for (const [type, value] of terms) {
    await kind.selectOption(type)
    await draft.fill(value)
    await tap('Approve for reuse')
    await page.getByRole('button', { name: 'Insert ' + value, exact: true }).waitFor()
  }
  assert.equal(await caption.inputValue(), 'Hello 👋')
  for (const [, value] of terms.slice(0, 4)) await tap('Insert ' + value)
  const text = 'Hello 👋 #Lomé @team Join us https://example.org/join'
  assert.equal(await caption.inputValue(), text)
  await version('x')
  await caption.fill('a'.repeat(241))
  await at('.post-copy .post-count[data-over=true]').waitFor()
  await tap('Restore page caption')
  assert.equal(await caption.inputValue(), 'Portrait caption')
  await tap('Close tools')
  await saveLocal(page)
  const [row] = await api('projects')
  const saved = () => api('projects/' + row.id)
  const result = await saved()
  assert.equal(result.approvedCopy.length, 5)
  assert.deepEqual(result.pages[0].channelCaptions, {
    en: { linkedin: text },
    fr: { linkedin: 'Rendez-vous à Lomé' },
  })
  assert.equal(result.pages[0].en.caption, 'Page caption')
  assert.equal(result.pages[0].copyOverrides.portrait.en.caption.value, 'Portrait caption')
  await page.reload()
  await at('.pe-board canvas').first().waitFor()
  await chooseCarouselZip(page)
  const downloading = page.waitForEvent('download')
  await at('.dialog .gold').tap()
  const files = unzipSync(await readFile(await (await downloading).path()))
  const manifest = strFromU8(files['manifest.json'])
  const meta = JSON.parse(manifest).pages[0]
  assert.equal(meta.caption, text)
  assert.equal(meta.pageCaption, 'Portrait caption')
  assert.deepEqual(meta.channelCaptions, { linkedin: text })
  assert.equal(strFromU8(files[meta.channelCopies.linkedin]), text + '\n\nAlt text\nOpen studio')
  assert.equal(strFromU8(files[meta.copy]), strFromU8(files[meta.channelCopies.linkedin]))
  assert.doesNotMatch(manifest, /Private unused draft|Rendez-vous/)
  await tap('Project options')
  await tap('Schedule post')
  await tap('LinkedIn')
  const li = page.getByRole('textbox', { name: 'Caption for LinkedIn', exact: true })
  assert.equal(await li.inputValue(), text)
  await li.fill('Draft for delivery')
  await tap('LinkedIn')
  await tap('LinkedIn')
  assert.equal(await li.inputValue(), text)
  await tap('Facebook')
  assert.equal(await at('.ep-variants .post-count').count(), 2)
  await at('.ep-options > .ep-label textarea').fill('a'.repeat(501))
  await at('.ep-variants .post-count[data-over=true]').filter({ hasText: 'Facebook' }).waitFor()
  await at('.ep-options > .ep-label textarea').fill('Shared delivery')
  await at('.ep-preview textarea').fill('Updated alt')
  assert.equal(
    await page.getByRole('textbox', { name: 'Alt text for LinkedIn', exact: true }).inputValue(),
    'Updated alt',
  )
  await page.screenshot({ path: out + '/planner.png' })
  await tap('Add to queue')
  await page.getByText(/Added to the queue/).waitFor()
  const jobs = await api('deliveries')
  assert.equal(jobs.length, 2)
  assert.ok(jobs.every((j) => j.status === 'manual' && !j.auto && j.alt === 'Updated alt'))
  assert.equal(jobs.find((j) => j.channel === 'linkedin').caption, text)
  assert.equal(jobs.find((j) => j.channel === 'facebook').caption, 'Shared delivery')
  await tap('Close planner')
  await field('Language').selectOption('fr')
  await open('fr')
  await version('linkedin')
  assert.equal(await caption.inputValue(), 'Rendez-vous à Lomé')
  await page.setViewportSize({ width: 320, height: 650 })
  await approved.locator('summary').tap()
  await tap('Insérer #Lomé')
  assert.equal(await caption.inputValue(), 'Rendez-vous à Lomé #Lomé')
  await at('.post-copy .post-count').filter({ hasText: 'objectif Verso' }).waitFor()
  assert.ok(await at('.tool-sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await page.screenshot({ path: out + '/caption-phone.png' })
  await tap('Retirer @team')
  await tap('Close tools')
  await page.setViewportSize({ width: 1366, height: 810 })
  await saveLocal(page)
  const last = await saved()
  assert.equal(last.approvedCopy.length, 4)
  assert.equal(last.pages[0].channelCaptions.en.linkedin, text)
  assert.equal(last.pages[0].channelCaptions.fr.linkedin, 'Rendez-vous à Lomé #Lomé')
  assert.equal(last.pages[0].en.alt, 'Open studio')
  assert.deepEqual(errors, [])
  console.log(
    'Approved project terms, EN/FR channel versions, size fallback, reset, counts, manual Planner, ZIP and 320px touch passed.',
  )
} catch (e) {
  await page.screenshot({ path: out + '/error.png' })
  console.error((await page.locator('body').innerText()).slice(-750))
  throw e
} finally {
  await browser.close()
}
