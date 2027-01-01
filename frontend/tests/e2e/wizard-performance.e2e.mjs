// CW-32. Manual only. Run bash packaging/checks/acceptance.sh wizard-performance,
// then repeat with STUDIO_BENCH_LAYOUT=phone. Use one empty loopback workspace
// per run. Compare with the R5 Home/editor controls separately.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { measure, p95, phone, rounded, rss, url, waitFrames, write } from '../helpers/bench-profile.mjs'

const idleMs = 2000
const rounds = 12
const summarize = samples => ({ count:samples.length, p95Ms:p95(samples), samplesMs:samples })
const button = (root, name) => root.getByRole('button', { name, exact:true })

await measure(async (page, browser) => {
  page.setDefaultTimeout(9000)
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  const blocked = [], dictionaries = []
  // The shared harness already denies all non-loopback browser requests.
  await page.route('**/*', route => {
    const u = new URL(route.request().url())
    const remoteService = /^\/api\/(?:media\/(?:search|generation)|jobs|ai)(?:\/|$)/.test(u.pathname)
    const changesQueue = u.pathname.startsWith('/api/deliveries') && route.request().method() !== 'GET'
    if (u.origin !== url || remoteService || changesQueue) {
      blocked.push(u.origin + u.pathname)
      return route.abort()
    }
    if (/^\/spelling\/.*\.bin$/.test(u.pathname)) dictionaries.push(u.pathname)
    return route.fallback()
  })
  const entry = page.locator('.cw-entry')
  const shell = page.locator('dialog.cw-shell[open]')
  const next = shell.locator('.cw-bottom .cw-primary')
  const topic = shell.getByLabel('Topic or idea', {exact:true})
  const click = control => phone ? control.tap() : control.click()
  const preview = '.cw-preview canvas[data-rendered]'
  const panel = '.vs-spelling-panel'
  const escape = () => page.keyboard.press('Escape')

  // Start at the actual browser input event. Wait for the requested DOM
  // change and a second animation frame. This includes a paint opportunity,
  // excluding Playwright actionability checks and host round-trip latency.
  async function timed(event, act, condition) {
    await page.evaluate(({event, condition}) => {
      const { selector, absent, value, changed, buttonText } = condition
      const before = changed && document.querySelector(selector)?.textContent
      window.sampleMs = new Promise(resolve => {
        const timer = setTimeout(() => resolve(null), 8000)
        window.addEventListener(event, () => {
          const start = performance.now()
          function check() {
            const el = document.querySelector(selector)
            const ready = absent ? !el : el &&
              (value === undefined || el.value === value) &&
              (!changed || el.textContent !== before) &&
              (!buttonText || [...el.querySelectorAll('button')].some(b => b.textContent === buttonText))
            if (!ready) return requestAnimationFrame(check)
            requestAnimationFrame(() => {
              clearTimeout(timer)
              resolve(performance.now() - start)
            })
          }
          requestAnimationFrame(check)
        }, {once:true, capture:true})
      })
    }, {event, condition})
    await act()
    const ms = await page.evaluate(() => window.sampleMs)
    assert.ok(Number.isFinite(ms), 'No rendered result for ' + event + ' on ' + condition.selector)
    return rounded(ms)
  }

  // DOM counters and heap include uncollected objects. No forced collection
  // or reload. The live element count and released bitmap checks are separate.
  async function idle() {
    await sleep(idleMs)
    await waitFrames(page)
    const { metrics } = await client.send('Performance.getMetrics')
    const heapBytes = metrics.find(m => m.name === 'JSHeapUsedSize')?.value
    assert.ok(heapBytes > 0)
    return {
      heapBytes, ...await client.send('Memory.getDOMCounters'),
      liveElements:await page.evaluate(() => document.querySelectorAll('*').length),
      ...await rss(browser),
    }
  }

  const start = performance.now()
  await page.goto(url + '/#create')
  await entry.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await waitFrames(page)
  const contentReadyMs = rounded(performance.now() - start)
  const memory = { beforeFirstOpen:await idle() }
  const topicSelector = '.cw-content textarea[aria-label="Topic or idea"]'
  const firstOpenMs = await timed('click', () => click(entry), {selector:topicSelector, value:''})
  const typing = {}, spelling = {}
  for (const [lang, text, typo, suggestion] of [
    ['fr', 'Inscriptions scolaires et pièces demandées plusieurs fois aux parents', 'Les parents devant l’ecole.', 'l’école'],
    ['en', 'School admissions, parents, duplicate document requests', 'How can we wrok together?', 'work'],
  ]) {
    await shell.getByLabel('Writing language').selectOption(lang)
    await topic.fill('')
    await topic.focus()
    const samples = []
    let expected = ''
    for (const ch of text) {
      expected += ch
      samples.push(await timed('beforeinput', () => page.keyboard.insertText(ch), {selector:topicSelector, value:expected}))
    }
    typing[lang] = summarize(samples)
    assert.equal(await topic.inputValue(), text)
    assert.ok(!dictionaries.includes('/spelling/' + lang + '.bin'), 'Typing loaded a dictionary')
    await topic.fill(typo)
    await topic.scrollIntoViewIfNeeded()
    const times = []
    for (let i = 0; i < 2; i++) {
      await topic.focus()
      times.push(await timed('keydown', () => page.keyboard.press('F7'), {selector:panel, buttonText:suggestion}))
      await escape()
      await page.locator(panel).waitFor({state:'hidden'})
      assert.equal(await topic.inputValue(), typo)
    }
    spelling[lang] = {firstSuggestionMs:times[0], cachedSuggestionMs:times[1]}
    await topic.fill(text)
  }
  assert.deepEqual(dictionaries, ['/spelling/fr.bin','/spelling/en.bin'])

  await click(next)
  for(const box of await shell.locator('.cw-formats input').all())await box.uncheck()
  await shell.getByLabel('Carousel', {exact:true}).check()
  await click(next)
  const ideas = shell.locator('.cw-options button[aria-pressed] span')
  const rerolls = [], exhaustedMs = []
  await ideas.first().waitFor()
  while (rerolls.length < 24) {
    const before = await ideas.allTextContents()
    const ms = await timed('click', () => click(button(shell,'More ideas')), {selector:'.cw-options', changed:true})
    const after = await ideas.allTextContents()
    if (!after.length) {
      // Exhausting a finite library isn't a successful reroll.
      exhaustedMs.push(ms)
      assert.ok(exhaustedMs.length <= 24, 'No fresh ideas after restoring suggestions')
      await click(button(shell,'Show previous ideas'))
      await ideas.first().waitFor()
      continue
    }
    assert.ok(after.every(title => !before.includes(title)), 'A reroll repeated its previous headline')
    rerolls.push(ms)
  }
  await click(ideas.first())
  await click(next)
  await click(button(shell.locator('.cw-strip'), 'Carousel'))
  const firstPreviewMs = await timed('click', () => click(next), {selector:preview})
  const caption = shell.locator('#cw-caption')
  const copy = 'Give every family a checklist before asking for documents.'
  await caption.fill(copy)
  const closed = [], cancelled = [], reopened = []
  let released = 0
  async function close(key) {
    await page.locator(preview).evaluate(canvas => {
      if (!canvas.width || !canvas.height) throw Error('Empty preview')
      window.departingPreview = canvas
    })
    const ms = await timed(key ? 'keydown' : 'click', key ? escape : () => click(button(shell,'Close wizard')),
      {selector:'.cw-shell', absent:true})
    assert.ok(await page.evaluate(() => {
      const canvas = window.departingPreview
      delete window.departingPreview
      return !canvas.isConnected && canvas.width === 0
    }), 'The closed preview retained a bitmap')
    released++
    return ms
  }
  await close(false)
  memory.beforeRepeats = await idle()
  for (let i = 0; i < rounds; i++) {
    reopened.push(await timed('click', () => click(entry), {selector:preview}))
    assert.equal(await caption.inputValue(), copy)
    await click(shell.locator('.cw-start'))
    const confirm = shell.locator('.cw-confirm')
    await confirm.waitFor()
    cancelled.push(await timed(i%2 ? 'keydown' : 'click', i%2 ? escape : () => click(button(confirm,'Cancel')),
      {selector:'.cw-confirm', absent:true}))
    assert.equal(await caption.inputValue(), copy)
    closed.push(await close(i%2 === 0))
  }
  memory.afterRepeats = await idle()
  assert.equal(await page.locator('.cw-shell,.cw-preview canvas').count(), 0)
  assert.deepEqual(blocked, [])
  await client.detach()
  await write('wizard', {
    browser:browser.version(), contentReadyMs, firstOpenMs, firstPreviewMs, typing, spelling, dictionaries,
    moreIdeas:summarize(rerolls), exhaustedMs, rounds, reviewReopen:summarize(reopened),
    cancelReset:summarize(cancelled), dismiss:summarize(closed), released, blocked, idleMs, memory,
    collection:'natural', elapsedMs:rounded(performance.now()-start),
  })
})
