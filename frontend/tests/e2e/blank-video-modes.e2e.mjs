// Follow the actual chooser and shelf into a blank project. No mode button
// should be necessary, including after a fresh load of the project from Home.
import assert from 'node:assert/strict'
import {darkStageArtwork} from '../helpers/stage-art.mjs'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { saveLocal } from '../helpers/save-local.mjs'

const origin = 'http://127.0.0.1:' + process.env.STUDIO_PORT
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const modes = {
  video: ['edit', 'Edit', 'Montage', 'video.import'],
  whiteboard: ['doodle', 'Doodle', 'Dessin', 'video.draw'],
  'animation-2d': ['animate', '2D animation', 'Animation 2D', 'tool.graphics'],
  'animation-3d': ['3d', '3D studio', 'Studio 3D', 'video.stage'],
}
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const ids = new Set()
async function verify(locale, colorScheme, shelfChange) {
  const page = await browser.newPage({
    viewport: { width: 1480, height: 960 }, colorScheme, locale, serviceWorkers: 'block',
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort())
  await page.addInitScript(lang => {
    if (location.protocol === 'http:') localStorage.setItem('social-studio.account-language', lang)
  }, locale)
  const fr = locale === 'fr'
  const choose = key => page.locator('.format-chooser [data-format="' + key + '"]').click()
  const shelf = page.locator('.official-filters').getByLabel('Format', { exact: true })
  const monitor = page.locator('.pm-screen canvas[data-project]')
  const active = page.locator('.vm-modes [aria-pressed=true]')
  const check = async (kind, step) => {
    const [mode, enName, frName, access] = modes[kind]
    await active.waitFor()
    assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
    assert.equal(await active.getAttribute('data-mode'), mode, step)
    assert.equal(await active.getAttribute('aria-label'), fr ? frName : enName, step)
    if(colorScheme==='dark'&&(mode==='doodle'||mode==='animate')){
      const icon=active.locator('svg[data-stage-art]')
      await icon.waitFor()
      await darkStageArtwork(icon)
    }
    assert.equal(await page.locator('.pm-clip').count(), 1, step)
    await page.locator('.pm-start-scene [data-access="' + access + '"]').first().waitFor()
    return monitor.getAttribute('data-project')
  }
  let step
  try {
    for (const [chosen, kind] of [...Object.keys(modes).map(k => [k, k]), shelfChange]) {
      step = [locale, colorScheme, chosen, kind].join('-')
      await page.goto(origin + '/#home')
      await page.locator('.home-primary:visible').click()
      await choose('videos')
      await choose(chosen)
      assert.equal(await shelf.inputValue(), chosen)
      if (chosen !== kind) {
        await shelf.selectOption(kind)
        assert.equal(await shelf.inputValue(), kind)
      }
      await page.locator('.new-title').getByRole('button', {
        name: fr ? 'Vidéo vierge' : 'Blank video', exact: true,
      }).click()
      const id = await check(kind, step + ' initial mode')
      assert.ok(id && !ids.has(id), 'Expected an independent blank project')
      ids.add(id)
      const url = origin + '/api/projects/' + id
      // Autosave may have completed before the button was clicked. Verify
      // the save acknowledgement and actual stored document, not a second PUT.
      await saveLocal(page, chosen !== kind)
      const response = await page.request.get(url)
      assert.ok(response.ok(), step)
      const doc = await response.json()
      assert.equal(doc.id, id)
      assert.equal(doc.creativeMode, kind.replace('animation-', ''))
      assert.equal(doc.locale, locale)
      assert.ok(doc.videoProject)
      assert.equal(doc.pages.length, 1)
      await page.goto('about:blank')
      await page.goto(origin + '/#home')
      await page.locator('.home-record .home-tile').first().click()
      assert.equal(await check(kind, step + ' restored mode'), id, step + ' reopened the same project')
      assert.deepEqual(errors, [])
      console.log(step, 'created, saved and reopened')
    }
  } catch (e) {
    await page.screenshot({ path: out + '/' + step + '-failure.png' })
    throw e
  } finally {
    await page.close()
  }
}
try {
  await verify('fr', 'light', ['animation-2d', 'animation-3d'])
  await verify('en', 'light', ['video', 'whiteboard'])
  await verify('en', 'dark', ['whiteboard', 'animation-2d'])
  await verify('fr', 'dark', ['animation-3d', 'video'])
  assert.equal(ids.size, 20)
} finally {
  await browser.close()
}
