// Run with: bash packaging/checks/acceptance.sh workspace-fit
// The disposable profile includes the built-in samples, not a live catalogue.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const out = process.env.STUDIO_RESULTS || 'test-results/workspace-fit'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ colorScheme: process.env.STUDIO_FIT_THEME || 'light', viewport: { width: 1366, height: 820 } })
page.setDefaultTimeout(10000)
const failures = []
page.on('pageerror', e => failures.push(e.message))

const modes = {
  create: 'Templates', posters: 'Posters', quick: 'Carousel', info: 'Infographic', diagrams: 'Diagrams',
  videos: 'Video', articles: 'Articles', books: 'Books', mockup: 'Mockups',
}
const screens = ['landing', 'home', ...Object.keys(modes), 'projects', 'media', 'brand', 'packs',
  'planner', 'settings', 'help', 'trash']
const widths = [320, 360, 420, 640, 689, 690, 720, 768, 806, 820, 821, 950, 951, 1024, 1100,
  1101, 1180, 1280, 1366, 1440, 1920, 2560]
const details = {
  create: ['Design ideas', 'Visuals'],
  projects: ['My content', 'Shared with me', 'Favourites'],
  media: ['My uploads', 'Backgrounds', 'Collections', 'Saved'],
  brand: ['Usage rules', 'Voice & copy', 'Permissions'],
  packs: ['Media packs', 'My purchases', 'Storage'],
  planner: ['Calendar'],
  settings: ['Account', 'Preferences', 'Publishing'],
}
let checked = 0
async function check(screen, width, main) {
  const height = width < 380 ? 680 : width <= 800 ? 900 : width === 806 ? 360 :
    width === 820 ? 530 : width >= 2560 ? 1440 : width > 1400 ? 1080 : 820
  await page.setViewportSize({ width, height })
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
  await page.mouse.move(1,1)
  const issues = await page.evaluate(() => {
    const report = []
    // Check these actual horizontal navigation tabs, not action buttons,
    // filter chips, Agenda segments or vertical settings/sidebar navigation.
    const topTabs='.new-modes,.kit-list,.bv-tabs,.ml-tabs,.pd-nav,.ws-project .s-tabs,.mobile-project-tabs'
    for(const tab of document.querySelectorAll(topTabs)){
      if(!tab.getClientRects().length)continue
      for(const button of tab.querySelectorAll(':scope > button:is([aria-current],[aria-pressed=true],[aria-selected=true],.sel)')){
        if(!button.getClientRects().length)continue
        const style=getComputedStyle(button)
        const underline=(parseFloat(style.borderBottomWidth)>=1.5&&parseFloat(style.borderBottomWidth)<=3&&style.borderBottomColor===style.color)||
          (style.boxShadow.includes('inset')&&style.boxShadow.includes('-2px'))
        if(parseFloat(style.borderBottomLeftRadius)!==0||parseFloat(style.borderBottomRightRadius)!==0||
          !['transparent','rgba(0, 0, 0, 0)'].includes(style.backgroundColor)||!underline)
          report.push([tab.className,button.textContent.trim(),'active navigation must be a flat unfilled underline',style.borderBottomLeftRadius,style.backgroundColor,style.borderBottomWidth,style.boxShadow])
      }
    }
    const nav = '.ss-header,.new-head,.new-modes,.ml-tabs,.s-tabs,.bv-tabs,.ag-switch,.pk-shelves,.ws-dock,.launch-head'
    const panes = 'html,body,.s-shell,.ws-stage,.ss-body,.sh-find,.ag-week,.ag-day,.ag-layout,.ag-start,.ag-main,.pack-store,.sv-help'
    const body = document.querySelector('.ss-body')
    if (body && body.scrollTop > 1) report.push('did not return to top')
    // Check the surrounding panes, not intentionally scrollable example and preview carousels.
    for (const node of document.querySelectorAll(nav + ',' + panes)) {
      if (!node.clientWidth) continue
      if (node.scrollWidth > node.clientWidth + 1)
        report.push([node.className || node.tagName, 'horizontal overflow', node.scrollWidth - node.clientWidth])
      if (node.matches('.ag-day') && node.scrollHeight > node.clientHeight + 2)
        report.push(['planner day clipped', node.scrollHeight - node.clientHeight])
    }
    // Native selects do not expose clipped option text through scrollWidth.
    for (const select of document.querySelectorAll('.ws-project .ws-controls select')) {
      if (!select.offsetWidth || !select.selectedOptions.length) continue
      const probe = select.cloneNode(false)
      probe.append(select.selectedOptions[0].cloneNode(true))
      probe.style.cssText = 'position:absolute; visibility:hidden; width:max-content; max-width:none'
      select.after(probe)
      const needed = probe.offsetWidth
      probe.remove()
      if (select.offsetWidth < needed) report.push([select.getAttribute('aria-label'), 'clipped option', needed - select.offsetWidth])
    }
    // Closed help topics can retain child geometry even though only their summaries accept clicks.
    const help = '.sv-help summary,.sv-help details[open] button,.sv-help .ws-empty button'
    for (const el of document.querySelectorAll(':is(' + nav + ') button,' + help + ',.ws-trash button,.ag-start button')) {
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height || el.disabled || getComputedStyle(el).visibility === 'hidden') continue
      if (document.querySelector('dialog[open]') && !el.closest('dialog[open]')) continue
      const id = el.innerText || el.title || el.getAttribute('aria-label')
      if (box.left < -1 || box.right > innerWidth + 1) report.push([id, 'outside viewport'])
      if (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)
        report.push([id, 'clipped'])
      // The rail and main pane can scroll vertically in a short landscape window.
      const clip = el.closest('.ss-body,.ws-dock')?.getBoundingClientRect()
      if (box.top < (clip?.top ?? 0) - 1 || box.bottom > (clip?.bottom ?? innerHeight) + 1) continue
      if (!el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)))
        report.push([id, 'covered'])
    }
    const items = Array.from(document.querySelectorAll('.new-modes button'))
    if (items.length && new Set(items.map(el => el.offsetTop)).size !==
      (innerWidth < 690 ? Math.ceil(items.length / 3) : 1))
      report.push('unexpected design row count')
    return report
  })
  checked++
  if (issues.length) failures.push({ screen, width, height, issues })
  if (issues.length || width === 320 || width === 1366 ||
    (main && (width === 768 || width === 951 || width === 2560)) || process.env.STUDIO_FIT_ALL)
    await page.screenshot({ path: out + '/' + screen + '-' + width + '.jpg', quality: 80, animations: 'disabled' })
}

try {
  for (const route of screens) {
    await page.goto(url + '/#' + route)
    await page.locator(route === 'landing' ? '.launch' : route === 'help' ? '.guide-quick' : '.ss-body.ss-' + route).waitFor()
    if (route in modes) {
      const tabs = page.locator('.new-modes button')
      assert.deepEqual(await tabs.allInnerTexts(), Object.values(modes))
      assert.equal(await page.locator('.new-modes button[aria-current=page]').innerText(), modes[route])
      if(route==='mockup')await page.locator('.mockup-presets [data-mockup-preset]').nth(3).waitFor()
    }
    for (const width of widths) await check(route, width, true)
    for (const title of details[route] || []) {
      if (route === 'create') {
        await page.locator('.sv-library-switch').getByRole('button',{name:title,exact:true}).click()
        if(title==='Design ideas'){
          await page.locator('.vi-controls select').first().selectOption({index:1})
          await page.locator('.vi-options>button').nth(3).waitFor()
          assert.equal(await page.locator('.vi-ideas [data-gallery-split=true] [data-gallery-preview=true]').count(),1)
          assert.equal(await page.locator('.vi-ideas [data-gallery-preview=true]').getByRole('button',{name:'Open a copy',exact:true}).count(),1)
          await page.locator('.vi-options>button').nth(1).click()
          assert.equal(await page.locator('.vi-options>button[aria-pressed=true]').count(),1)
        }else{
          const root=page.locator('.cg-library')
          const name='Step by step'
          await root.getByRole('searchbox').fill(name)
          assert.equal(await root.locator('.cg-card').count(),1)
          assert.equal(await root.locator('[data-gallery-split=true] [data-gallery-preview=true]').count(),1)
          assert.equal(await root.locator('[data-gallery-preview=true]').getByRole('button',{name:'Open a copy',exact:true}).count(),1)
        }
      }
      else await page.locator('.ss-body').getByRole('button', { name: title, exact: true }).first().click()
      const label = route + '-' + title.toLowerCase().replace(/[^a-z]+/g, '-')
      for (const width of [320, 768, 951, 1366, 2560]) await check(label, width, false)
    }
    // Exercise route changes after the previous view has been scrolled.
    await page.evaluate(() => document.querySelector('.ss-body')?.scrollTo(0, 1000))
    console.log(route, checked, 'layouts checked')
  }
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}
