// Real settings, recovery boundary and app styles, with no server, account or collector.
// Every browser resource is fulfilled in process and all API calls end in the stub.
import { strict as assert } from 'node:assert'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const fixture = await build({
  stdin: {
    resolveDir: process.cwd(), loader: 'tsx',
    contents: `
      import { createRoot } from 'react-dom/client'
      import './src/style.css'
      import './src/app/shell.css'
      import './src/features/workspace/workspace.css'
      import './src/app/adaptive.css'
      import './src/features/workspace/displayMode.css'
      import './src/app/verso.css'
      import { Recovery, watchErrors } from './src/features/diagnostics/Recovery'
      import DiagnosticSettings from './src/features/diagnostics/DiagnosticSettings'
      watchErrors()
      const root = createRoot(document.getElementById('root'))
      function Broken() { throw new Error('private document text') }
      function render(fail) {
        root.render(<Recovery>
          {fail ? <Broken/> : <div className="ss s-shell">
            <aside className="ss-side"/>
            <section className="ss-body ss-settings"><div className="ws-settings"><div className="ws-pane">
              <DiagnosticSettings fr={window.fixture.fr}/>
            </div></div></section>
          </div>}
        </Recovery>)
      }
      window.breakView = () => render(true)
      render(false)
    `,
  },
  bundle: true, write: false, format: 'iife', outfile: 'fixture.js', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  external: ['/fonts/*', '/verso-inverse.svg'],
  plugins: [{
    name: 'diagnostic-test-device',
    setup(b) {
      b.onResolve({ filter: /\/adapters\/platform$/ }, () => ({ path: 'device', namespace: 'stub' }))
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: `
          const f = window.fixture
          export const native = f.native
          export const localNamespace = () => f.scope
          export async function studioFetch(path, init = {}) {
            const {method, cache, headers} = init
            const body = init.body && JSON.parse(init.body)
            f.calls.push({path, method, cache, headers, body})
            if (f.reject) throw Error('private failure details')
            if (path === '/api/diagnostics/events') return new Response(null,{status:204})
            if (path !== '/api/diagnostics') throw Error('unknown operation')
            const data = f.data
            if (method === 'PUT') {
              data.enabled = body.enabled
              data.periodDays = body.periodDays
              data.deliveryState = body.enabled ? 'scheduled' : 'off'
              data.nextAttemptAt = body.enabled ? '2026-01-02T00:00:00Z' : undefined
            }
            if (method === 'DELETE') data.events = []
            return Response.json(data)
          }
        `,
      }))
    },
  }],
})

const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const host = 'http://127.0.0.1'
const destinationHost = 'diagnostics.' + 'x'.repeat(54) + '.invalid'
const device = 'social-studio.device'
const sizes = [[1440, 900], [1024, 768], [820, 530], [390, 844], [320, 568]]
const unexpected = []
const api = '/api/diagnostics'

async function open({ fr = false, native = true, scope = device, configured = true } = {}) {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', locale: fr ? 'fr-FR' : 'en-GB' })
  page.setDefaultTimeout(3500)
  page.on('pageerror', e => unexpected.push(e.message))
  const data = {
    available: true, enabled: false, periodDays: 7, deliveryAvailable: configured,
    destinationHost: configured ? destinationHost : undefined, deliveryState: configured ? 'off' : 'unavailable',
    retentionDays: 7, maxBytes: 65536,
    events: Array.from({ length: 32 }, (_, i) => ({
      at: new Date(Date.UTC(2026, 0, 1, i % 24, i)).toISOString(),
      code: i === 31 ? 'export.finish_failed' : 'request.failed', area: i === 31 ? 'native' : 'projects',
      status: i === 31 ? undefined : 500,
    })),
  }
  await page.addInitScript(f => { window.fixture = f }, { fr, native, scope, data, calls: [] })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === host) {
      if (url.pathname === '/') return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html lang="en" data-theme="${fr ? 'dark' : 'light'}">
          <link rel="icon" href="data:,"><link rel="stylesheet" href="/fixture.css">
          <body style="margin:0"><div id="root"></div><script src="/fixture.js"></script></body></html>`,
      })
      if (/^\/fonts\/[a-zA-Z0-9_-]+\.ttf$/.test(url.pathname))
        return route.fulfill({ path: 'public' + url.pathname })
      if (/^\/fixture\.(js|css)$/.test(url.pathname))
        return route.fulfill({ contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
          body: fixture.outputFiles.find(f => f.path.endsWith(url.pathname)).text })
    }
    unexpected.push(url.href)
    return route.abort()
  })
  await page.goto(host + '/#settings')
  await page.locator('.ws-pane').waitFor({ state: 'attached' })
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function fits(page) {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const overflow = await page.evaluate(() => {
      const nodes = document.querySelectorAll('html, .ss-body, .sv-log, .sv-log-actions, .sv-log ol, .sv-log label, button, .sv-recover')
      return [...nodes].filter(n => n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > innerWidth + 1)
        .map(n => [n.className || n.nodeName, n.scrollWidth, n.clientWidth])
    })
    assert.deepEqual(overflow, [], 'horizontal overflow at ' + width + 'px: ' + JSON.stringify(overflow))
  }
}

const calls = (page, method) => page.evaluate(m => fixture.calls.filter(c => !m || c.method === m), method)
const button = (page, name) => page.getByRole('button', { name, exact: true })
const faults = page => page.evaluate(() => {
  for (let i = 0; i < 4; i++) {
    window.dispatchEvent(new ErrorEvent('error', { message: 'private name', filename: '/private/file' }))
    window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { reason: 'private caption', promise: Promise.resolve() }))
  }
})

async function settings(fr) {
  const page = await open({ fr })
  const named = (en, french) => button(page, fr ? french : en)
  const save = named('Save reporting schedule', 'Enregistrer la fréquence')
  const check = page.getByRole('checkbox')
  const frequency = page.getByRole('combobox')
  const clear = named('Clear history', 'Effacer l’historique')
  assert.deepEqual(await calls(page), [])
  await page.getByText(fr ? 'Diagnostic de l’appareil' : 'Device diagnostics', { exact: true }).click()
  await check.waitFor()
  assert.equal(await check.isChecked(), false)
  assert.equal(await frequency.count(), 0)
  assert.equal(await save.count(), 0)
  assert.equal(await page.locator('.sv-log li').count(), 32)
  assert.match(await page.locator('.sv-log li').first().innerText(), /export.finish_failed/)
  assert.equal(await page.locator('.sv-log ol').evaluate(n => n.scrollHeight > n.clientHeight && n.clientHeight <= 200), true)
  assert.equal(await page.locator('.sv-log b').textContent(), destinationHost)
  await check.check()
  assert.equal(await frequency.inputValue(), '7')
  await frequency.selectOption('1')
  assert.deepEqual((await calls(page)).map(c => c.method), ['GET'])
  await fits(page)
  await save.click()
  await page.getByText(fr ? /Prochain rapport/ : /Next report/).waitFor()
  const put = (await calls(page, 'PUT'))[0]
  assert.equal(put.path, api)
  assert.equal(put.headers['Content-Type'], 'application/json')
  assert.deepEqual(put.body, { enabled: true, periodDays: 1, confirmHost: destinationHost })
  await frequency.selectOption('7')
  await save.click()
  await save.waitFor({ state: 'hidden' })
  assert.deepEqual((await calls(page, 'PUT'))[1].body, { enabled: true, periodDays: 7, confirmHost: destinationHost })
  await clear.click()
  await fits(page)
  await named('Cancel', 'Annuler').click()
  assert.equal((await calls(page, 'DELETE')).length, 0)
  await clear.click()
  await named('Confirm deletion', 'Confirmer la suppression').click()
  await page.getByText(fr ? 'Aucun événement enregistré.' : 'No events recorded.').waitFor()
  assert.equal((await calls(page, 'DELETE')).length, 1)
  assert.equal(await check.isChecked(), true)
  assert.equal(await clear.count(), 0)
  await check.uncheck()
  assert.equal((await calls(page, 'PUT')).length, 2)
  await named('Stop reporting', 'Arrêter les envois').click()
  await page.getByText(fr ? /Rapports automatiques · Désactivé/ : /Automatic reports · Off/).waitFor()
  assert.deepEqual((await calls(page, 'PUT'))[2].body, { enabled: false, periodDays: 7 })
  await page.evaluate(() => { fixture.reject = true })
  await named('Refresh', 'Actualiser').click()
  await page.getByRole('alert').waitFor()
  assert.equal(await check.count(), 0, 'failed refresh left stale reporting controls visible')
  assert.doesNotMatch(await page.locator('body').innerText(), /private/)
  await page.close()
}

async function recovery(fr) {
  const page = await open({ fr, configured: false })
  await page.locator('summary').click()
  await page.getByText(fr ? /Stockage local/ : /Local only/).waitFor()
  assert.equal(await page.getByRole('checkbox').count(), 0)
  await page.evaluate(() => { localStorage.setItem('saved-draft', 'preserve'); fixture.reject = true })
  await faults(page)
  await page.evaluate(() => window.breakView())
  const alert = page.getByRole('alert')
  await alert.waitFor()
  assert.match(await alert.innerText(), fr ? /Impossible d’afficher cette vue/ : /This view couldn’t open/)
  assert.doesNotMatch(await alert.innerText(), /private/)
  assert.deepEqual((await calls(page, 'POST')).map(c => [c.path, c.body]), [
    [api + '/events', { code: 'ui.error' }], [api + '/events', { code: 'ui.rejection' }],
    [api + '/events', { code: 'ui.render_failed' }],
  ])
  await fits(page)
  await button(page, fr ? 'Ouvrir mes projets' : 'Open My projects').click()
  await page.waitForURL('**/#projects')
  await page.locator('.ws-pane').waitFor({ state: 'attached' })
  assert.equal(await page.evaluate(() => localStorage.getItem('saved-draft')), 'preserve')
  await page.close()
}

try {
  for (const fr of [false, true]) {
    await settings(fr)
    await recovery(fr)
  }
  for (const options of [{ native: false }, { scope: device + '.organisation.fixture' }, { scope: 'social-studio.account.fixture' }]) {
    const page = await open(options)
    assert.equal(await page.locator('.sv-log').count(), 0)
    await faults(page)
    await page.evaluate(() => {
      localStorage.setItem('social-studio.account-language', 'fr')
      window.breakView()
    })
    await page.getByRole('alert').waitFor()
    assert.equal(await page.getByRole('alert').getAttribute('lang'), 'fr', 'explicit language should override browser locale')
    assert.deepEqual(await calls(page), [])
    await page.close()
  }
  assert.deepEqual(unexpected, [])
  console.log('Offline diagnostics passed in English and French at five sizes, including owner isolation, consent, deletion and recovery.')
} finally {
  await browser.close()
}
