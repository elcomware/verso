import { addAudio, editAudio } from './audio-tracks.mjs'
import { openVideoGroups } from './video-folds.mjs'
// Use the production app for all edits. Only provision the duplicate project
// IDs over the guest API, because an ordinary import intentionally changes IDs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

// Distinct non-musical, deterministic noise recordings for local fixtures.
export function noiseTrack(n) {
  return execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i',
    'anoisesrc=duration=2:sample_rate=24000:seed=' + (n + 1), '-f', 'wav', 'pipe:1'])
}

export async function localMotion(page, url) {
  const home = page.locator('.ws-current-client')
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const label = (name) => page.getByLabel(name, { exact: true })
  const panel = page.locator('.org-panel')
  const clips = page.locator('.pm-clip')
  const workspaces = ['Personal workspace', 'École + Art', 'North Agency']
  const go = async (index) => {
    await home.click()
    await Promise.all([
      page.waitForEvent('load'),
      panel.locator('.org-select').filter({ hasText: workspaces[index] }).click(),
    ])
    await home.getByText(index ? workspaces[index] : 'My workspace', { exact: true }).waitFor()
  }
  const api = async (path, data, method = data ? 'PUT' : 'GET') => {
    const res = await page.request.get(url + '/api/billing')
    const generation = res.headers()['x-studio-workspace']
    assert.ok(generation)
    const response = await page.request.fetch(url + '/api/' + path, {
      method, data, headers: { 'X-Studio-Workspace': generation },
    })
    assert.ok(response.ok(), path + ': ' + response.status())
    return response.json()
  }

  await page.setViewportSize({ width: 1440, height: 920 })
  await button('View plans').click()
  await button('Preview Ultimate').click()
  await page.keyboard.press('Escape')
  await page.goto(url + '/?start=post#canvas')
  await button('Duplicate page').click()
  await button('Duplicate page').click()
  await button('Save project').click()
  await page.getByText('Saved locally', { exact: true }).waitFor()
  const [summary] = await api('projects')
  const path = 'projects/' + summary.id
  const template = await api(path)
  assert.equal(template.pages.length, 3)
  // Only the legacy guest can inherit preferences saved before client stores.
  await page.evaluate(({ id, pages }) => {
    localStorage.setItem('studio.page.' + id, pages[2].id)
    localStorage.setItem('studio:motion:v1:' + id + ':' + pages[0].id, JSON.stringify({ brightness: 79 }))
  }, template)
  const expectedPage = [2, 1, 0]
  const audio = (n) => 'ambience-' + n + '.wav'
  const colours = ['#AA6633', '#558866', '#662255']
  const logos = await page.evaluate((values) => values.map((fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 180
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, 180, 180)
    return canvas.toDataURL()
  }), colours)
  const showUploads = async () => {
    await page.evaluate(() => { location.hash = 'media' })
    await button('My uploads').click()
  }
  const verify = async (n) => {
    await clips.nth(expectedPage[n]).and(page.locator('[aria-pressed=true]')).waitFor()
    await button('Audio settings').click()
    await editAudio(page, 'Music')
    await page.locator('.pm-sound[data-slot="soundtrack"][aria-label$='+JSON.stringify(' · '+audio(n))+']').waitFor()
    await openVideoGroups(page, 'Volume & playback', 'Track timing')
    assert.equal(await label('Volume').inputValue(), String(35 + n * 10))
    assert.equal(await label('Start at').inputValue(), String(n + 1))
    const project = await api(path)
    assert.equal(project.id, template.id)
    assert.equal(project.pages[0].timing.brightness, n ? 100 : 79)
    assert.equal(project.pages[expectedPage[n]].duration, n + 6)
    const { brand } = await api('kits')
    assert.equal(brand.name, 'Test ' + n)
    assert.equal(brand.logo, logos[n])
    assert.equal(brand.accent, colours[n])
    assert.deepEqual((await api('deliveries')).map((job) => job.caption), ['Draft ' + n])
    await button('Return to workspace').click()
    await home.waitFor()
    await showUploads()
    await button('Preview Picture ' + n).waitFor()
    assert.equal(await page.locator('.ml-card').count(), 1)
    await page.evaluate(() => { location.hash = 'home' })
    await home.waitFor()
  }

  for (const n of [0, 1, 2]) {
    if (n) {
      await go(n)
      assert.deepEqual(await api('projects'), [])
      await api(path, { ...template, name: 'Draft ' + n, revision: 0 })
    }
    const kits = await api('kits')
    assert.equal(kits.brand, null)
    const brand = { ...template.pages[0].brand, name: 'Test ' + n, logo: logos[n],
      accent: colours[n], heading: ['Inter', 'Montserrat', 'LiberationSerif'][n] }
    await api('kits', { ...kits, brand })
    assert.deepEqual(await api('deliveries'), [])
    await api('deliveries', {
      id: 'local-only', project: 'Draft', channel: 'linkedin', scheduledAt: '2038-09-14T17:15:00Z',
      caption: 'Draft ' + n, alt: 'Sample', image: logos[n], timeZone: 'Africa/Lome', auto: false,
    }, 'POST')
    await showUploads()
    await label('Upload images').setInputFiles({
      name: 'Picture ' + n + '.png', mimeType: 'image/png', buffer: Buffer.from(logos[n].split(',')[1], 'base64'),
    })
    const review = page.getByRole('dialog')
    await review.getByRole('checkbox').check()
    await button('Import 1 file').click()
    await review.waitFor({state:"hidden"})
    await button('Preview Picture ' + n).waitFor()
    await page.goto(url + '/?client=' + n + '#motion')
    await clips.first().waitFor()
    if (n) assert.equal(await clips.first().getAttribute('aria-pressed'), 'true')
    else await clips.last().and(page.locator('[aria-pressed=true]')).waitFor()
    await clips.nth(expectedPage[n]).click()
    await button('Video settings').click()
    await openVideoGroups(page, 'Clip timing')
    await label('Clip length').fill(String(n + 6))
    await button('Audio settings').click()
    await addAudio(page, 'Music')
    await page.locator('.pm-mixer button:enabled').filter({ hasText: 'Import audio' }).waitFor()
    assert.equal(await page.locator('.pm-permission').count(), 0)
    const buffer = noiseTrack(n)
    await label('Import audio file').setInputFiles({ name: audio(n), mimeType: 'audio/wav', buffer })
    await openVideoGroups(page, 'Volume & playback', 'Track timing')
    await label('Volume').fill(String(35 + n * 10))
    await label('Start at').fill(String(n + 1))
    await button('Save project').click()
    await page.getByText('Saved locally', { exact: true }).waitFor()
    await page.reload()
    await verify(n)
  }
  for (const n of [1, 0, 2, 0]) {
    await go(n)
    await page.goto(url + '/?client=' + n + '#motion')
    await verify(n)
  }
  console.log('Same project ID kept separate audio, mix, scene lengths, selected pages and kits across three stores.')

  // Reopen the same project in the same document. Home must not reset the
  // last scene. Keep an unsaved edit and simulate a full disk during switch.
  await page.getByRole('button',{name:'My projects',exact:true}).first().click()
  await page.locator('.ws-project .ws-open').first().click()
  const pages = page.locator('.pe-thumbs .pe-tile[aria-pressed]')
  await pages.nth(2).and(page.locator('[aria-pressed=true]')).waitFor()
  const endpoint = url + '/api/' + path
  await page.route(endpoint, (route) => route.request().method() === 'PUT'
    ? route.fulfill({ status: 503, json: { error: 'No space for test draft' } })
    : route.continue())
  await button('Duplicate page').click()
  await page.evaluate(() => { location.hash = 'home' })
  await home.click()
  const other = panel.locator('.org-select').filter({ hasText: workspaces[1] })
  await other.click()
  await panel.getByRole('alert').filter({ hasText: 'No space for test draft' }).waitFor()
  assert.equal((await page.request.get(url + '/api/billing')).headers()['x-studio-local'], 'personal')
  assert.equal((await api(path)).pages.length, 3)
  await page.unroute(endpoint)
  await Promise.all([page.waitForEvent('load'), other.click()])
  await home.getByText(workspaces[1], { exact: true }).waitFor()
  assert.equal((await api(path)).pages.length, 3)
  await go(0)
  assert.equal((await api(path)).pages.length, 4)
  console.log('Failed save prevented a workspace switch. Retry preserved the edit in Personal alone.')
}
