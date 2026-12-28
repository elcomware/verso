#!/usr/bin/env bash
# Integration check for the disposable launcher. Requires a built frontend
# with teams and google enabled. All HTTP traffic stays on IPv4 loopback.
set -euo pipefail
umask 077
cd -P -- "$(dirname -- "$0")/../.."
export STUDIO_SKIP_FRONTEND_BUILD=true
base=$(mktemp -d /tmp/verso-google-fixture.XXXXXXXX)
trap 'rm -rf -- "$base"' EXIT
launcher=packaging/accounts/test-google-web.sh
fixture="$base/fake client.json"
cat > "$fixture" <<'JSON'
{"web":{"client_id":"fixture.apps.googleusercontent.com","client_secret":"fake-secret-noncredential","redirect_uris":["http://127.0.0.1:7892/v1/google/callback"]}}
JSON

reject() {
  if bash "$1" "$2" >"$base/message" 2>&1 || ! grep -Fq "$3" "$base/message"; then
    echo 'Unexpected launcher response to an invalid setting.' >&2
    exit 1
  fi
}
chmod 644 "$fixture"
reject "$launcher" "$fixture" 'chmod 600'
chmod 600 "$fixture"
ln -s "$fixture" "$base/link"
reject "$launcher" "$base/link" 'chmod 600'
# Exercise reduced-release checks without touching the developer's dist.
mkdir -p "$base/check/$(dirname "$launcher")" "$base/check/frontend/dist"
cp "$launcher" "$base/check/$launcher"
touch "$base/check/frontend/dist/index.html"
for flag in google teams; do
  printf '{"disabled":["%s"]}\n' "$flag" > "$base/check/frontend/dist/features.json"
  reject "$base/check/$launcher" "$fixture" 'google and teams enabled'
done

node --input-type=module - "$launcher" "$fixture" <<'NODE'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { readFileSync } from 'node:fs'
const [launcher, path] = process.argv.slice(2)
const file = readFileSync(path, 'utf8')
const fake = JSON.parse(file).web
const app = spawn('bash', [launcher, path], { stdio: ['ignore', 'pipe', 'pipe'] })
const stopped = once(app, 'exit')
let log = ''
for (const channel of [app.stdout, app.stderr]) channel.on('data', data => { log += data })
const get = async (url, init = {}) => {
  const response = await fetch('http://127.0.0.1:7891/api/' + url, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(3000)
  })
  assert.equal(response.status, 200)
  const body = await response.text()
  assert.ok(!body.includes(fake.client_secret))
  return [JSON.parse(body), response.headers.get('X-Studio-Workspace')]
}
try {
  const deadline = Date.now() + 300000
  while (!log.includes('Google Web test ready.')) {
    assert.ok(app.exitCode === null && !app.signalCode && Date.now() < deadline, 'Launcher failed to start')
    await delay(100)
  }
  const [billing, workspace] = await get('billing')
  assert.ok(workspace && billing.googleOnly && billing.accountEnabled && !billing.signedIn)
  assert.equal(billing.configured, false)
  const headers = { 'X-Studio-Workspace': workspace, 'Content-Type': 'application/json' }
  const [status] = await get('account/google/status', {headers})
  assert.ok(status.enabled && status.googleOnly && !status.linked && !status.drive)
  const [start] = await get('account/google/start', {method: 'POST', headers, body: '{"mode":"login"}'})
  // Only inspect the URL. Never visit Google or submit a callback.
  const redirect = new URL(start.url)
  assert.equal(redirect.origin + redirect.pathname, 'https://accounts.google.com/o/oauth2/v2/auth')
  assert.equal(redirect.searchParams.get('client_id'), fake.client_id)
  assert.equal(redirect.searchParams.get('redirect_uri'), fake.redirect_uris[0])
  assert.equal(redirect.searchParams.get('scope'), 'openid email')
  assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256')
  assert.ok(redirect.searchParams.get('state'))
  app.kill('SIGINT')
  assert.deepEqual(await stopped, [0, null])
  assert.ok(![path, fake.client_id, fake.client_secret].some(value => log.includes(value)))
  assert.equal(readFileSync(path, 'utf8'), file)
  for (const port of [7891, 7892]) {
    await assert.rejects(fetch('http://127.0.0.1:' + port + '/', {redirect: 'error', signal: AbortSignal.timeout(1000)}))
  }
  console.log('Google-only billing, local login URL, private configuration and Ctrl+C cleanup passed.')
} finally {
  if (app.exitCode === null && !app.signalCode) app.kill('SIGTERM')
  await stopped
}
NODE
