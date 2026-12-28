// The fixture binary is built with go test -c. Only test identities on a
// loopback listener are accepted. No provider tab or external network is used.
import assert from 'node:assert/strict'
import { request } from 'node:http'

const installations = new Map()
export const googleHost = { STUDIO_TEST_GOOGLE: 'local-fixture', STUDIO_FREEMIUS_SANDBOX: 'true' }

export function registerInstallation(url, host) {
  if (!host) return
  assert.match(host, /^http:\/\/127\.0\.0\.1:\d+$/)
  installations.set(url, host)
}

export async function completeGoogle(installation, authURL, email) {
  const host = installations.get(new URL(installation).origin)
  assert.ok(host)
  const auth = new URL(authURL)
  assert.match(email, /^[\w.+-]+@example\.(test|org|com)$/)
  assert.equal(auth.origin, 'https://accounts.google.com')
  assert.equal(auth.searchParams.get('client_id'), 'fixture.apps.googleusercontent.com')
  assert.equal(auth.searchParams.get('redirect_uri'), 'https://studio.example.test/v1/google/callback')
  const state = auth.searchParams.get('state')
  assert.match(state, /^[0-9a-f]{64}$/)
  const query = new URLSearchParams({ state, code: email })
  const reply = await new Promise((resolve, reject) => {
    const req = request(host + '/v1/google/callback?' + query,
      { headers: { Host: 'studio.example.test' }, timeout: 8000 }, resolve)
    req.on('error', reject).on('timeout', () => req.destroy(new Error('Local callback timed out')))
    req.end()
  })
  assert.equal(reply.statusCode, 200)
  let html = ''
  for await (const part of reply) html += part
  const match = html.match(/<code>(\d{8})<\/code>/)
  assert.ok(match)
  return match[1]
}

export const signInButton = page =>
  page.locator('.billing').getByRole('button', { name: 'Sign in with Google', exact: true })

export async function googleLogin(page, email, expectLimit = false) {
  const response = page.waitForResponse(r => r.url().endsWith('/api/account/google/start'))
  await signInButton(page).click()
  const { url } = await (await response).json()
  await page.getByLabel('Google confirmation code').fill(await completeGoogle(page.url(), url, email))
  const done = expectLimit
    ? page.waitForResponse(r => r.url().endsWith('/api/account/google/finish') && r.status() === 423)
    : page.waitForEvent('load')
  await page.locator('.billing').getByRole('button', { name: 'Finish sign-in' }).click()
  await done
}
