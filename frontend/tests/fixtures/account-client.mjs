import assert from 'node:assert/strict'
import { googleLogin } from './google-fixture.mjs'

const header = 'x-studio-workspace'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const route = async (page, name) => {
  if (new URL(page.url()).hash !== '#' + name) await page.evaluate((key) => (location.hash = key), name)
}
async function plan(page) {
  await route(page, 'settings')
  const settings = page.locator('.ws-settings')
  const account = button(settings, 'Account')
  const manage = settings.getByRole('button', { name: /^(Sign in|Manage account)$/ })
  const back = button(settings, 'Back to settings')
  await account.or(manage).or(back).first().waitFor()
  if (!await manage.isVisible()) {
    if (await back.isVisible()) await back.click()
    await account.click()
  }
  await manage.click()
  await page.getByRole('dialog', { name: 'Verso plan' }).waitFor()
}
const planEmail = (page, email) =>
  page.locator('.billing .account-identity').getByText(email, { exact: true }).waitFor()

async function signIn(page, addressOverride = 'creator@example.test') {
  await googleLogin(page, addressOverride)
  await plan(page)
  await planEmail(page, addressOverride)
  assert.equal(await page.locator('.billing input[type=password]').count(), 0)
  const response = await page.request.get(new URL('/api/billing', page.url()).href)
  const status = await response.json()
  assert.equal(status.signedIn, true)
  assert.ok(status.accountId)
  assert.equal(status.tier, 'free')
  assert.equal(status.token, undefined)
  return status.accountId
}

async function snapshot(page, path) {
  const base = new URL('/api/', page.url())
  const plan = await page.request.get(new URL('billing', base).href)
  const response = await page.request.get(new URL(path, base).href, {
    headers: { [header]: plan.headers()[header] },
  })
  assert.ok(response.ok())
  return response.json()
}

export { button, header, plan, planEmail, route, signIn, snapshot }
