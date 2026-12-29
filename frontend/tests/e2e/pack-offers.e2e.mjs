import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const app = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 7891)
const browser = await chromium.launch({ executablePath: process.env.STUDIO_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true })
page.setDefaultTimeout(6000)
const clicks = []
const out = process.env.STUDIO_RESULTS || 'test-results/pack-offers'
await mkdir(out, { recursive: true })
try {
  await page.goto(app + '/#packs')
  await page.locator('.pack-store').waitFor()
  assert.deepEqual(await (await page.request.get(app + '/api/pack-catalog')).json(), [])
  assert.equal(await page.locator('.pk-offers').count(), 0)
  // An isolated catalogue fixture. Replace window.open before the app runs.
  // Real draft IDs for the three tiers. Pack IDs, prices and checkout parameters are simulated.
  const drafts = JSON.parse(
    await readFile(new URL('../../../docs/freemius-drafts.json', import.meta.url), 'utf8'),
  )
  const terms = JSON.parse(
    await readFile(
      new URL('../../../internal/adapters/accounts/testdata/annual-simulation.json', import.meta.url),
      'utf8',
    ),
  )
  const refs = ['mini', 'max', 'ultimate'].map((key) => ({ ...drafts[key], ...terms[key] }))
  const offer = (plan) => {
    const ref = refs[plan - 11] || {
      product: 12,
      plan,
      price: plan + 40,
      annualMinor: 3500,
      currency: 'USD',
    }
    return {
      ...ref,

      uses: 'Use in posts',
      contents: 'Ten illustrations',
      refund: 'Example refund terms',
      contentsFr: 'Dix illustrations',
      usesFr: 'Publications sur les réseaux sociaux',
      refundFr: 'Conditions de test',
      url:
        'https://checkout.freemius.com/product/' +
        ref.product +
        '/plan/' +
        ref.plan +
        (ref.devices ? '/licenses/' + ref.devices : '') +
        '/currency/usd/?billing_cycle=12&sandbox=' +
        'a'.repeat(32) +
        '&s_ctx_ts=123',
    }
  }
  await page.exposeFunction('captureOpen', (url) => clicks.push(url))
  await page.addInitScript(() => {
    window.open = (url) => window.captureOpen(url)
  })
  let device = 'Web'
  let invalidQuota = false
  await page.route('**/api/**', (route) =>
    route.continue({ headers: { ...route.request().headers(), 'x-studio-workspace': undefined } }),
  )
  await page.route('**/api/billing', (route) =>
    route.fulfill({
      headers: { 'X-Studio-Workspace': 'fixture' },
      json: {
        accountEnabled: true,
        annualMode: true,
        redeem: ['mini', 'max', 'ultimate', 'pack.Product pulse'],
        accountId: 'a'.repeat(32),
        workspace: { id: 'a'.repeat(32), role: 'owner', actions: ['projects.read', 'projects.write'] },
        deviceLimit: 3,
        devicesUsed: 2,
        signedIn: true,
        email: 'creator@example.test',
        tier: 'free',
        configured: true,
        sandbox: true,
        device,
        annual: {
          mini: invalidQuota ? { ...offer(11), devices: 2 } : offer(11),
          max: offer(12),
          ultimate: offer(13),
          'pack.Product pulse': offer(14),
          'pack.WithPlanQuota': offer(11),
          'pack.Invalid': { ...offer(15), url: offer(15).url + '&cancel_url=1' },
          'pack.Missing': { ...offer(16), uses: '' },
          'pack.Mismatch': { ...offer(17), plan: 1 },
          'pack.Live': { ...offer(18), url: 'https://checkout.freemius.com/product/12/plan/18/' },
        },
      },
    }),
  )
  await page.reload()
  await page.locator('.pk-offers summary').tap()
  assert.equal(await page.locator('.pk-offers details > button').count(), 1)
  const review = async (button, id) => {
    const n = clicks.length
    await button.tap()
    const terms = page.locator('dialog[open] .pk-terms')
    await terms.waitFor()
    if (id === 11 || id === 14) await page.screenshot({ path: out + '/' + id + '.png' })
    const copy = await terms.innerText()
    for (const text of [
      [99, 249, 549, 35][id - 11].toFixed(2),
      '12 months',
      'Renews automatically',
      'email',
      'Use in posts',
      'Example refund terms',
      'Ten illustrations',
    ])
      assert.ok(copy.includes(text), text)
    if (id <= 13) assert.ok(copy.includes('One personal account · 3 devices'))
    else assert.ok(copy.includes('renews separately'))
    assert.equal(clicks.length, n)
    assert.ok(await terms.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    await terms.getByRole('button', { name: 'Test on Freemius' }).tap()
    await page.waitForTimeout(100)
    assert.equal(clicks.length, n + 1)
    assert.equal(clicks[n], offer(id).url)
    if (id <= 13)
      assert.equal(
        new URL(clicks[n]).pathname,
        '/product/51113/plan/' + [90758, 90760, 90761][id - 11] + '/licenses/3/currency/usd/',
      )
    await page.locator('dialog[open]').last().getByRole('button', { name: 'Close', exact: true }).click()
  }
  await review(page.locator('.pk-offers details > button'), 14)
  await page.goto(app + '/?license_id=100&plan_id=13#settings')
  const settings = page.locator('.ws-settings')
  await settings.getByRole('button', { name: 'Account', exact: true }).click()
  await settings.getByRole('button', { name: 'Manage account' }).click()
  await page.locator('.plan-current').getByText('Free', { exact: true }).waitFor()
  for (const [i, name] of ['Mini', 'Max', 'Ultimate'].entries()) {
    await review(
      page
        .locator('.billing article')
        .filter({ has: page.getByRole('heading', { name, exact: true }) })
        .getByRole('button', { name: /year/ }),
      11 + i,
    )
  }
  const widths = [
    [320, 640],
    [390, 844],
    [806, 360],
    [768, 1024],
    [1280, 720],
    [1920, 1080],
  ]
  const keyboardReview = async (fr) => {
    const review = page
      .locator('dialog.billing')
      .getByRole('button', { name: fr ? /Mini .*an$/ : /Mini .*year$/ })
    for (const [width, height] of widths) {
      await page.setViewportSize({ width, height })
      await review.focus()
      await page.keyboard.press('Enter')
      const dialog = page.getByRole('dialog', { name: 'Mini', exact: true })
      await dialog.waitFor()
      await dialog.getByText(fr ? '12 mois' : '12 months', { exact: true }).waitFor()
      assert.ok(
        await dialog.evaluate(
          (e) =>
            e.scrollWidth <= e.clientWidth + 1 &&
            e.getBoundingClientRect().width <= innerWidth + 1 &&
            e.getBoundingClientRect().height <= innerHeight + 1,
        ),
      )
      await dialog.getByText(fr ? 'Dix illustrations' : 'Ten illustrations', { exact: true }).waitFor()
      await dialog.getByText(fr ? /3 appareils/ : /3 devices/).waitFor()
      await page.keyboard.press('Tab')
      assert.ok(await dialog.evaluate((e) => e.contains(document.activeElement)))
      await page.screenshot({ path: out + '/' + (fr ? 'fr' : 'en') + '-' + width + '.png' })
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'detached' })
      assert.ok(await review.evaluate((e) => e === document.activeElement), 'Return focus ' + width)
    }
  }
  await keyboardReview(false)
  let request
  await page.route('**/api/billing/activate', (route) => {
    request = route.request().postDataJSON()
    return route.fulfill({
      json: {
        accountEnabled: true,
        accountId: 'a'.repeat(32),
        workspace: { id: 'a'.repeat(32), role: 'owner', actions: ['projects.read', 'projects.write'] },
        signedIn: true,
        email: 'creator@example.test',
        tier: 'free',
        configured: true,
        sandbox: true,
        device,
        annualMode: true,
        redeem: ['mini', 'pack.Product pulse'],
        matrix: { free: { 'pack.Product pulse': 0, pages: 5 } },
        packs: { 'pack.Product pulse': new Date(Date.now() + 9000).toISOString() },
      },
    })
  })
  await page.getByLabel('Annual purchase').selectOption('pack.Product pulse')
  const key = page.locator('.billing input[type=password]')
  await key.fill('fixture-only')
  await page.getByRole('button', { name: 'Link licence to account' }).click()
  await page.getByText(/Annual pack until/).waitFor()
  assert.deepEqual(request, { key: 'fixture-only', offer: 'pack.Product pulse' })
  assert.equal(await key.inputValue(), '')
  await page.locator('.plan-current').getByText('Free', { exact: true }).waitFor()
  await page.getByTitle('Close plan').click()
  await page.goto(app + '/?license_id=100&plan_id=13#packs')
  // The grant covers its own pack, never another collection or tier, and
  // must lock an open pack again when it expires.
  const status = page.locator('.creative-view .sv-preview-plan')
  const licensed = status.getByText('Licensed', { exact: true })
  await page.getByRole('button', { name: 'Preview Campus life', exact: true }).click()
  await status.locator('svg[aria-label="Locked"]').waitFor()
  assert.equal(await licensed.count(), 0)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Preview Product pulse', exact: true }).click()
  await licensed.waitFor()
  await licensed.waitFor({ state: 'detached', timeout: 12000 })
  await status.locator('svg[aria-label="Locked"]').waitFor()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.goto(app + '/?fr=1#canvas')
  await page.locator('.pe-lang select').selectOption('fr')
  await page.evaluate(() => (location.hash = 'settings'))
  await settings.getByRole('button', { name: 'Compte', exact: true }).click()
  await settings.getByRole('button', { name: 'Gérer le compte' }).click()
  await page.getByLabel('Offre annuelle').waitFor()
  const french = page.getByRole('dialog', { name: 'Offre Verso', exact: true })
  await french.getByText('Appareils connectés · 2 / 3').waitFor()
  await french.getByRole('button', { name: 'Déconnecter les autres appareils' }).click()
  await french.getByRole('button', { name: 'Annuler' }).click()
  await french.getByRole('button',{name:'Comparer les fonctionnalités'}).waitFor()
  await keyboardReview(true)
  await french.getByTitle('Fermer les offres').click()
  const guest = {
    accountEnabled: true,
    signedIn: false,
    tier: 'free',
    configured: true,
    sandbox: true,
    device,
  }
  await page.route('**/api/account/google/status', route => route.fulfill({ json: { enabled: true } }))
  await page.route('**/api/account/google/start', route =>
    route.fulfill({ json: { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=fixture' } }),
  )
  await page.route('**/api/account/google/finish', route =>
    route.fulfill({ status: 423, json: { code: 'device_limit' } }),
  )
  const signedOut = (route) =>
    route.fulfill({ headers: { 'X-Studio-Workspace': 'fixture' }, json: guest })
  await page.route('**/api/billing', signedOut)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(app + '/?guest=1#settings')
  await page.getByRole('button', { name: /^(View plans|Voir les offres)$/ }).tap()
  const language = page.locator('.billing .account-language')
  await language.selectOption('en')
  await page.getByRole('button', { name: 'Sign in with Google' }).waitFor()
  await page.getByLabel('Account and plan language').selectOption('fr')
  const startGoogle = french.getByRole('button', { name: 'Se connecter avec Google' })
  await startGoogle.waitFor()
  await page.reload()
  await settings.getByRole('button', { name: 'Compte', exact: true }).tap()
  await settings.getByRole('button', { name: 'Se connecter', exact: true }).tap()
  await startGoogle.tap()
  const code = french.getByLabel('Code de confirmation Google')
  await code.fill('12345678')
  await french.getByRole('button', { name: 'Terminer la connexion', exact: true }).tap()
  await french
    .getByRole('alert')
    .filter({ hasText: /Limite d’appareils/ })
    .waitFor()
  assert.equal(await code.count(), 0)
  await page.screenshot({ path: out + '/fr-sign-in.png' })
  assert.ok(await french.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await startGoogle.tap()
  assert.equal(await code.inputValue(), '')
  assert.equal(await french.getByRole('alert').count(), 0)
  await french.getByLabel('Langue du compte et des offres').selectOption('auto')
  await page.unroute('**/api/billing', signedOut)
  assert.equal(clicks.length, 4)
  await page.setViewportSize({ width: 1280, height: 720 })
  invalidQuota = true
  await page.goto(app + '/?badQuantity=1#canvas')
  await page.locator('.pe-lang select').selectOption('en')
  await page.evaluate(() => (location.hash = 'settings'))
  await settings.getByRole('button', { name: 'Account', exact: true }).click()
  await settings.getByRole('button', { name: 'Manage account' }).click()
  const billing = page.locator('dialog.billing')
  await billing.getByRole('button', { name: /Max .*year$/ }).waitFor()
  assert.equal(await billing.getByRole('button', { name: /Mini .*year$/ }).count(), 0)
  device = 'android'
  await page.goto(app + '/?mobile=1#packs')
  await page.locator('.pack-store').waitFor()
  assert.equal(await page.locator('.pk-offers').count(), 0)
  console.log(
    'All three annual plans and one pack reviewed. Checkout captured locally. Redirect grants nothing. Mobile hidden.',
  )
} finally {
  await browser.close()
}
