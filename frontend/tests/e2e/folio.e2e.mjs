// Run through packaging/checks/acceptance.sh with a fresh local workspace.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + process.env.STUDIO_PORT + '/'
const out = process.env.STUDIO_RESULTS
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  for (const [width, height, lang = 'en'] of [
    [1480, 960],
    [1366, 768],
    [390, 844],
    [1480, 960, 'fr'],
    [360, 800],
    [320, 680, 'fr'],
  ]) {
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: width === 390 ? 3 : width > 1000 ? 2 : 1,
        locale: lang === 'fr' ? 'fr-FR' : 'en-GB',
        colorScheme,
        serviceWorkers: 'block',
      })
      const suffix = colorScheme + width + (lang === 'fr' ? '-fr' : '')
      await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'))
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.addInitScript(
        (lang) => localStorage.setItem('social-studio.account-language', lang),
        lang,
      )
      await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
      for (const [route, selector] of [
        ['welcome', '.wel-form'],
        ['home', '.folio-home'],
      ]) {
        await page.goto(url + '#' + route)
        if (route === 'home') await page.reload()
        await page.locator(selector).waitFor()
        if (route === 'home') {
          await page.locator('.ag-start').waitFor()
          await page.waitForFunction(()=>document.querySelectorAll('.home-tile[data-starter] .recent-cover[data-starter-ready=true]').length===4)
          assert.deepEqual(await page.locator('.home-tile[data-starter]').evaluateAll(tiles=>tiles.map(tile=>tile.dataset.kind)),['poster','video','book','carousel'])
        }
        // A locale/home reload can replace image elements or their sources while
        // decode() is pending. Verify a stable, fully decoded current image set,
        // including every required image: never accept persistent decode failures.
        const imageRecovery = await page.evaluate(async ({ route, suffix }) => {
          await document.fonts.ready
          const until = performance.now() + 8_000
          let last = []
          let recovered = null
          do {
            const images = [...document.images]
            const sources = images.map((image) => image.currentSrc || image.src)
            const decoded = await Promise.allSettled(images.map((image) =>
              Promise.race([
                image.decode(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('decode pending')), 2_000)),
              ])))
            const current = [...document.images]
            const stable = images.length === current.length &&
              images.every((image, index) => image === current[index] &&
                sources[index] === (image.currentSrc || image.src))
            last = images.map((image, index) => ({
              source: sources[index].startsWith('data:') ? sources[index].slice(0, 48) : sources[index],
              connected: image.isConnected,
              complete: image.complete,
              width: image.naturalWidth,
              height: image.naturalHeight,
              result: decoded[index].status,
            }))
            if (stable && images.every((image, index) =>
              decoded[index].status === 'fulfilled' && image.complete &&
              image.naturalWidth > 0 && image.naturalHeight > 0)) return recovered
            if (!recovered) recovered = { route, suffix, stable, images: last }
            await new Promise((resolve) => requestAnimationFrame(resolve))
          } while (performance.now() < until)
          throw new Error('Image decode did not settle: ' + JSON.stringify({ route, suffix, images: last }))
        }, { route, suffix })
        if (imageRecovery) console.log("FOLIO_IMAGE_DECODE_RETRY", JSON.stringify(imageRecovery))
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme)
        assert.ok(await page.locator(selector).evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
        await page.screenshot({ path: out + '/' + route + '-' + suffix + '.png' })
        if (route === 'home' && width === 1480 && lang === 'en') {
          const side = page.locator('#studio-navigation')
          const toggle = (name) => page.getByRole('button', { name, exact: true }).click()
          const expanded = await side.boundingBox()
          const selected = side
            .getByRole('button', { name: 'Home', exact: true })
            .and(side.locator('[aria-current=page]'))
          await selected.waitFor()
          await page.screenshot({ path: out + '/empty-' + colorScheme + '.png' })
          await toggle('Collapse navigation')
          await selected.waitFor({ timeout: 3000 })
          const compact = await side.boundingBox()
          assert.ok(compact.width >= 44 && compact.width < expanded.width / 2)
          for (const label of ['My projects', 'New content', 'Settings']) {
            const nav = side.getByRole('button', { name: label, exact: true })
            assert.ok(await nav.isVisible(), label)
            assert.ok(await nav.locator('svg').first().isVisible())
          }
          await page.screenshot({ path: out + '/fold-empty-' + colorScheme + '.png' })
          await toggle('Expand navigation')
          assert.equal((await side.boundingBox()).width, expanded.width)
          await selected.waitFor()
        }
        if (route === 'welcome') {
          await page.locator('.wel-local-start').click()
          await page.locator('.wel-local input').waitFor()
          await page.screenshot({ path: out + '/profile-' + suffix + '.png' })
          if (width === 1480 && lang === 'en') {
            const name = page.locator('.wel-local input')
            await name.fill('   ')
            await name.press('Enter')
            await page.locator('#local-name-error').waitFor()
            await page.screenshot({ path: out + '/localname-' + colorScheme + '.png' })
            await name.fill('Review studio')
            const select = async (menu, item) => {
              await page.getByRole('button', { name: menu, exact: true }).click()
              await page.getByRole('menuitemradio', { name: item, exact: true }).click()
            }
            await select('Language', 'Français')
            await page.locator('.ss-welcome[lang=fr]').waitFor()
            assert.equal(await name.inputValue(), 'Review studio')
            await select('Langue', 'English')
            await select('App appearance', colorScheme === 'light' ? 'Dark' : 'Light')
            await page
              .locator('html[data-theme=' + (colorScheme === 'light' ? 'dark' : 'light') + ']')
              .waitFor()
            assert.equal(await name.inputValue(), 'Review studio')
            await select('App appearance', 'System')
            await page.locator('html[data-theme=' + colorScheme + ']').waitFor()
            await page.getByRole('button', { name: 'Help', exact: true }).click()
            await page.getByRole('button', { name: 'Got it' }).waitFor()
            await page.screenshot({ path: out + '/helpin-' + colorScheme + '.png' })
            await page.keyboard.press('Escape')
            await page.getByRole('button', { name: 'Got it' }).waitFor({ state: 'hidden' })
            assert.equal(await name.inputValue(), 'Review studio')
            await name.press('Escape')
            await page.locator('.wel-local-start:focus').waitFor()
            await page.locator('.wel-local-start').click()
            await page.getByRole('button', { name: 'Save and continue' }).click()
            await page.locator('.folio-home').waitFor()
          }
        }
      }
      assert.deepEqual(errors, [])
      await page.close()
    }
  }
  const page = await browser.newPage({ serviceWorkers: 'block' })
  await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
  await page.goto(url + '#home')
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().includes('/api/projects/'),
  )
  await page.locator('.home-tile').first().click()
  const response = await saved
  assert.ok(response.ok(), await response.text())
  await page.locator('.pe-board canvas').first().waitFor()
  await page.goto(url + '#home')
  await page.reload()
  await page.locator('.home-record').first().waitFor()
  await page.locator('.home-record .home-tile').first().click()
  await page.locator('.pe-board canvas').first().waitFor()
  const layers = page.locator('.hit')
  await layers.first().waitFor({ state: 'attached' })
  const count = await layers.count()
  await page.locator('.hit:not(.frozen)').last().click()
  await page.keyboard.press('Delete')
  await page.waitForFunction((n) => document.querySelectorAll('.hit').length === n - 1, count)
  await page.getByTitle('Undo', { exact: true }).first().click()
  await page.waitForFunction((n) => document.querySelectorAll('.hit').length === n, count)
  console.log('Login, local profile, Home, poster copy and reopen passed')
} finally {
  await browser.close()
}
