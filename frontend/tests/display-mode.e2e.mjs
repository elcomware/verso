// Device preference, independent of signed-in accounts and project colours.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/display-mode'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const context = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: 'light' })
const page = await context.newPage()
page.setDefaultTimeout(7000)
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const expectMode = async (mode, theme) => {
  await page.waitForSelector('html[data-display-mode=' + mode + '][data-theme=' + theme + ']')
  if (await page.locator('.studio-mode').count())
    assert.equal((await page.locator('.studio-mode [aria-pressed=true]').innerText()).toLowerCase(), mode)
}
const snap = (name) => page.screenshot({ path: out + '/' + name + '.png' })
const contrast = async (field, dark) => {
  const { fg, bg } = await field.first().evaluate(async (node) => {
    await Promise.allSettled(node.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished))
    const luminance = (color) => {
      const [r, g, b] = color.match(/[\d.]+/g).map((v) => +v / 255)
        .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      return r * 0.2126 + g * 0.7152 + b * 0.0722
    }
    let panel = node
    while (getComputedStyle(panel).backgroundColor === 'rgba(0, 0, 0, 0)') panel = panel.parentElement
    return { fg: luminance(getComputedStyle(node).color), bg: luminance(getComputedStyle(panel).backgroundColor) }
  })
  assert.equal(bg < 0.2, dark, field + ' background ' + bg)
  assert.ok((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 4.5, field + ' contrast')
}
const open = async (route) => {
  await page.goto(base + '/#' + route)
  await page.reload()
}

try {
  await open('settings')
  await button('Preferences').click()
  await expectMode('system', 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectMode('system', 'dark')
  await button('Light').click()
  await page.reload()
  await button('Preferences').click()
  await expectMode('light', 'light')
  await button('Dark').click()
  await page.emulateMedia({ colorScheme: 'light' })
  await expectMode('dark', 'dark')
  await page.reload()
  await button('Preferences').click()
  await expectMode('dark', 'dark')
  for (const mode of ['System', 'Light', 'Dark']) {
    const box = await button(mode).boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= 360, mode + ' fits a phone')
  }
  await contrast(page.locator('.studio-mode small'), true)
  await snap('settings-360-dark')
  await open('planner')
  await page.locator('.ss-planner').waitFor()
  assert.equal(await page.locator('.ss-planner').getByRole('button', {name:'Articles',exact:true}).count(),0)
  await open('articles')
  await button('New article').click()
  const article = page.locator('dialog.studio-articles')
  await article.locator('.ar-scroll[aria-busy="false"]').waitFor()
  const paragraph = article.getByRole('textbox', { name: 'Paragraph 1', exact: true })
  await paragraph.fill('Check the first paragraph in dark mode.')
  await contrast(paragraph, true)
  await snap('articles-360-dark')
  await page.setViewportSize({ width: 1280, height: 840 })
  await open('settings')
  await button('Preferences').click()
  await button('System').click()
  await expectMode('system', 'light')
  await open('motion')
  await page.waitForSelector('.pm-title')
  await contrast(page.locator('.pm-title'), false)
  await snap('motion-light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectMode('system', 'dark')
  await contrast(page.locator('.pm-title'), true)
  await open('canvas')
  const board = page.locator('.pe-board canvas').first()
  await board.waitFor()
  await page.evaluate(() => document.fonts.ready)
  const before = await board.evaluateHandle((canvas) => canvas.toDataURL())
  await page.emulateMedia({ colorScheme: 'light' })
  await expectMode('system', 'light')
  assert.ok(await board.evaluate((canvas, original) => original === canvas.toDataURL(), before), 'Theme must not recolour the canvas')
  await before.dispose()
  await page.evaluate(() => localStorage.setItem('social-studio.account-language', 'fr'))
  const french = await context.newPage()
  french.setDefaultTimeout(7000)
  await french.goto(base + '/#settings')
  await french.getByRole('button', { name: 'Préférences', exact: true }).click()
  const choices = french.locator('.studio-mode button')
  assert.deepEqual((await choices.allTextContents()).map((name) => name.trim()), ['Système', 'Clair', 'Sombre'])
  await choices.last().click()
  await expectMode('dark', 'dark')
  await french.close()
  assert.deepEqual(errors, [])
  console.log('Appearance follows the OS, remembers overrides and preserves artwork.')
} finally {
  await browser.close()
}
