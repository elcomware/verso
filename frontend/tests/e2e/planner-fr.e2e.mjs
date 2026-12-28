// EW-085. Run with packaging/checks/acceptance.sh planner-fr on a fresh, local host.
// Simulate only delivery responses. Never send a post or open an external site.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
try {
  // Pick French inside Studio. Browser defaults must not decide the planner locale.
  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 }, locale: 'en-GB', timezoneId: 'Africa/Lome',
    hasTouch: true, serviceWorkers: 'block',
  })
  page.setDefaultTimeout(12000)
  const errors = []
  const writes = []
  page.on('pageerror', e => errors.push(e.message))
  const board = page.locator('.agenda')
  const sheet = board.getByRole('dialog')
  const tap = (name, root = board) => root.getByRole('button', { name, exact: true }).tap()
  const see = (text, root = board) => root.getByText(text, { exact: true }).first().waitFor()
  const fits = async node => {
    await page.evaluate(() => document.fonts.ready)
    assert.ok(await node.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'French controls fit at 320 px')
  }

  const job = {
    id: 'studio-fr', project: 'Workshop 17', caption: 'Original caption', alt: 'Affiche',
    channel: 'linkedin', account: 'Équipe Togo', auto: false, status: 'queued',
    scheduledAt: '2038-09-14T17:15:00Z',
  }
  let deliveries = []
  let fail = false
  await page.route('**/*', async route => {
    const request = route.request()
    const { origin, pathname } = new URL(request.url())
    if (origin !== url) {
      errors.push('Unexpected external request')
      return route.abort()
    }
    if (pathname === '/api/deliveries' && request.method() === 'GET') {
      if (fail) return route.fulfill({ status: 503, json: { code: 'storage', error: 'Private failure detail' } })
      return route.fulfill({ json: deliveries })
    }
    if (pathname === '/api/deliveries/due') return route.fulfill({ json: { due: 0 } })
    if (!pathname.startsWith('/api/deliveries/')) return route.continue()
    if (pathname.endsWith('/media')) return route.fulfill({ status: 404, json: { code: 'missing' } })
    writes.push([request.method(), pathname])
    if (pathname === '/api/deliveries/studio-fr/replace') {
      const changes = request.postDataJSON()
      deliveries = [{ ...job, ...changes }]
      return route.fulfill({ json: deliveries[0] })
    }
    if (request.method() === 'DELETE' && pathname === '/api/deliveries/' + deliveries[0].id) {
      if (writes.length === 2) return route.fulfill({ json: { id: 'other', status: 'cancelled' } })
      deliveries[0].status = 'cancelled'
      return route.fulfill({ json: deliveries[0] })
    }
    return route.fulfill({ status: 400, json: { code: 'invalid' } })
  })

  await page.goto(url + '/#canvas')
  await page.locator('.pe-lang select').selectOption('fr')
  await page.setViewportSize({ width: 320, height: 680 })
  await page.evaluate(() => { location.hash = 'planner' })
  await see('Planning')
  await see('Formes du littoral')
  await fits(board)
  await board.locator('.ag-pick').first().tap()
  await see('Aperçu de la publication', sheet)
  await sheet.getByText(/La soie, l’air marin/).waitFor()
  await tap('Page suivante', sheet)
  await tap('Page précédente', sheet)
  await fits(sheet)
  await tap('Fermer', sheet)
  await tap('Paramètres de publication')
  await see('Comptes associés', sheet)
  await tap('Fermer', sheet)

  const reload = () => page.evaluate(() => window.dispatchEvent(new Event('studio:queuechange')))
  deliveries = [job]
  fail = true
  await reload()
  await board.getByText(/Impossible d’accéder à la file de publication/).waitFor()
  assert.doesNotMatch(await board.innerText(), /Private failure detail/)
  fail = false
  await tap('Réessayer')
  await see(job.project)
  const choose = (name, value) => board.getByLabel(name, { exact: true }).selectOption(value)
  await choose('Statut de l’envoi', 'scheduled')
  await choose('Réseau', 'linkedin')
  await see('1 publication')
  await see('Rappel')
  await tap('Calendrier')
  assert.equal(await board.locator('.ag-day').count(), 42)
  await board.getByRole('button', { name: /14 septembre, 1 publication$/ }).waitFor()
  await fits(board)
  await tap('Agenda')
  await choose('Fuseau horaire affiché', 'Asia/Tokyo')
  await see('02:15')
  await tap('Actions pour ' + job.project)
  await sheet.getByText(/Sur cet appareil.*17:15/).waitFor()
  await see(job.caption, sheet)
  await tap('Replanifier', sheet)
  await sheet.getByLabel(/Nouvelle date et heure pour Africa\/Lome/).fill('2038-09-20T17:30')
  await fits(sheet)
  await tap('Enregistrer l’horaire', sheet)
  await board.getByText(/Nouvel horaire enregistré/).waitFor()
  assert.equal(deliveries[0].scheduledAt, '2038-09-20T17:30:00.000Z')
  await see('02:30')
  await tap('Actions pour ' + job.project)
  await tap('Annuler l’envoi', sheet)
  await tap('Confirmer l’annulation', sheet)
  await sheet.getByText(/Modification non confirmée/).waitFor()
  assert.equal(deliveries[0].status, 'queued')
  await tap('Confirmer l’annulation', sheet)
  await board.getByText(/Envoi annulé/).waitFor()
  await see('Annulée')
  await choose('Statut de l’envoi', 'scheduled')
  await tap('Effacer les filtres')
  await see('Annulée')
  assert.deepEqual(writes, [
    ['POST', '/api/deliveries/studio-fr/replace'],
    ['DELETE', '/api/deliveries/' + deliveries[0].id],
    ['DELETE', '/api/deliveries/' + deliveries[0].id],
  ])
  assert.deepEqual(errors, [])
  console.log('French touch planner passed. Demo, local time, filters, rescheduling, mismatched receipt and cancellation verified.')
} finally {
  await browser.close()
}
