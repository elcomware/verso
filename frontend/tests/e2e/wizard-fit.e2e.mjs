// Run with packaging/checks/acceptance.sh wizard-fit. All profiles and drafts are disposable.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || '7891')
const out = process.env.STUDIO_RESULTS || 'test-results/wizard-fit'
await mkdir(out, { recursive: true })
const sizes = [
  [320, 568], [360, 800], [390, 844], [568, 320], [768, 1024],
  [820, 530], [1024, 768], [1440, 900], [1920, 1080], [2560, 1440],
]
const errors = []
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
let checks = 0

// Format buttons wrap. Only vertical scrolling should be needed.
async function audit(root) {
  await document.fonts.ready
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const issues = []
  const rect = el => el.getBoundingClientRect()
  const pane = root.querySelector('.cw-content')
  pane.scrollTop = 0
  const bounds = rect(pane)
  if (bounds.height < 96) issues.push('Only ' + bounds.height + ' px of reading space')
  if (pane.scrollHeight > pane.clientHeight + 1 && !/^(auto|scroll)$/.test(getComputedStyle(pane).overflowY))
    issues.push('Cannot scroll the main pane')
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!(el instanceof HTMLElement) || !el.clientWidth) continue
    const name = el.className || el.getAttribute('aria-label') || el.innerText?.slice(0, 32) || el.tagName
    // Editable text extends into the paper's padding to align the first letter
    // with the section label. Check its edges against the sheet itself.
    if (!el.matches('.cw-team,input,select,textarea,.cw-paper section') && el.scrollWidth > el.clientWidth + 2)
      issues.push(name + ' overflows by ' + (el.scrollWidth - el.clientWidth) + ' px')
    if (!el.matches('dialog,button,summary,textarea,select,input,canvas')) continue
    const box = rect(el)
    if (el.closest('.cw-paper')) {
      const paper = rect(el.closest('.cw-paper'))
      if (box.left < paper.left - 1 || box.right > paper.right + 1) issues.push(name + ' extends off the paper')
    }
    if (box.left < -1 || box.right > innerWidth + 1)
      issues.push(name + ' falls outside the viewport')
    if (!el.closest('.cw-content') && (box.top < -1 || box.bottom > innerHeight + 1))
      issues.push(name + ' falls above or below the viewport')
    if (el.matches('button,summary,select,textarea,input:not([type=checkbox])') && (box.width < 24 || box.height < 24))
      issues.push(name + ' has a target under 24 px')
    if (el.matches('button,summary') && el.scrollHeight > el.clientHeight + 2)
      issues.push(name + ' clips its text')
    if (el.matches('.cw-top button,.cw-bottom button,.cw-progress button,.cw-confirm button')) {
      const target = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      if (!el.contains(target)) issues.push(name + ' is obscured')
    }
  }
  const end = pane.querySelector('.cw-inner')
  pane.scrollTop = pane.scrollHeight
  if (rect(end).bottom > bounds.bottom + 2) issues.push('The bottom of the step is unreachable')
  pane.scrollTop = 0
  return issues
}

async function visit(lang) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 }, locale: 'en-GB', colorScheme: 'light',
    hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push([lang, e.message]))
  page.on('console', m => { if (m.type() === 'error') errors.push([lang, m.text().slice(0, 150)]) })
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (['blob:', 'data:'].includes(url.protocol)) return route.continue()
    if (url.origin === base && !/^\/api\/(media\/(search|generation)|jobs)(\/|$)/.test(url.pathname))
      return route.continue()
    errors.push([lang, 'Unexpected request', url.origin + url.pathname])
    return route.abort()
  })
  const modal = page.locator('dialog.cw-shell[open]')
  const next = modal.locator('.cw-bottom .cw-primary')
  const shot = name => page.screenshot({ path: out + '/' + lang + '-' + name + '.png', animations: 'disabled', caret: 'hide' })
  try {
    await page.addInitScript(locale => localStorage.setItem('social-studio.account-language', locale), lang)
    await page.goto(base + '/#create')
    await page.locator('.cw-entry').click()
    await modal.waitFor()
    assert.equal(await modal.locator('.cw-content select').first().inputValue(), lang)
    assert.equal(await modal.locator('.cw-progress [aria-current]').getAttribute('aria-label'), lang === 'fr' ? 'Sujet' : 'Brief')
    await next.click()
    await modal.getByRole('alert').waitFor()
    const warning = await modal.evaluate(audit)
    if (warning.length) errors.push([lang, 'validation', warning])
    await modal.locator('.cw-examples button').first().click()
    await modal.locator('.cw-facts input').first().fill(lang === 'fr'
      ? 'Envoyez une liste de pièces à chaque famille avant de demander les documents.'
      : 'Send each family a checklist before asking for documents.')
    await modal.locator('.cw-start').click()
    const reset = await modal.evaluate(audit)
    if (reset.length) errors.push([lang, 'reset', reset])
    await modal.locator('.cw-confirm button').first().click()
    for (let step = 0; step < 5; step++) {
      await modal.locator('.cw-inner[data-stage="' + step + '"]').waitFor()
      if (step === 1) {
        const boxes = modal.locator('.cw-formats input')
        assert.equal(await boxes.count(), 7)
        for (const box of await boxes.all()) await box.check()
      } else if (step === 2) {
        await modal.locator('.cw-options button').first().click()
        await modal.locator('.cw-prefs summary').click()
        await modal.locator('.cw-prefs input[type=checkbox]').check()
      } else if (step >= 3) {
        if(step===4)await modal.getByRole('button',{name:lang==='fr'?'Brouillon unique':'Single draft',exact:true}).click()
        const tabs = modal.locator('.cw-strip button')
        assert.equal(await tabs.count(), 7)
        await tabs.last().click()
        await modal.locator('.cw-strip').getByRole('button', { name: lang === 'fr' ? 'Carrousel' : 'Carousel', exact: true }).click()
        if (step === 4) await modal.locator('.cw-preview canvas[data-rendered]').waitFor()
        else await modal.locator('.cw-paper').waitFor()
      }
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme })
        await page.locator('html[data-theme=' + colorScheme + ']').waitFor()
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height })
          const issues = await modal.evaluate(audit)
          const name = [colorScheme, 'step' + (step + 1), width + 'x' + height].join('-')
          if (issues.length) errors.push([lang, name, issues])
          if ((issues.length && errors.length <= 5) ||
            (lang === 'fr' && colorScheme === 'dark' && width === 390) ||
            (lang === 'en' && colorScheme === 'light' && step === 4 && width === 1440)) await shot(name)
          checks++
        }
      }
      if (step < 4) {
        await page.setViewportSize({ width: 320, height: 568 })
        await next.click()
      }
    }
  } catch (e) {
    await shot('failure')
    console.error(errors.slice(0, 8))
    throw e
  } finally {
    await page.close()
  }
}

try {
  await visit('en')
  await visit('fr')
  assert.equal(checks, 5 * 2 * 2 * sizes.length)
  assert.equal(errors.length, 0, errors.length + ' issues. First cases ' + JSON.stringify(errors.slice(0, 12)))
  console.log(checks + ' wizard layouts passed across five steps, English and French, light and dark. No external traffic or browser errors.')
} finally {
  await browser.close()
}
