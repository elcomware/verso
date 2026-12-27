#!/usr/bin/env bash
# A disposable Google Web sign-in trial. The account process alone opens the
# private JSON. No local Studio preferences, existing databases or .env files
# are passed to either server.
set +x
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 1 ]] || fail 'Usage: bash packaging/test-google-web.sh /path/outside/repo/google-web.json'
[[ $(uname -s) == Linux ]] || fail 'This launcher requires Linux.'
private_file='Provide your own Google Web client JSON outside the project. Use a regular file with chmod 600.'
[[ -f "$1" && -r "$1" && -O "$1" && ! -L "$1" ]] || fail "$private_file"
[[ $(stat -c '%a' -- "$1" 2>/dev/null) == 600 ]] || fail "$private_file"
web_file=$(realpath -e -- "$1" 2>/dev/null) || fail "$private_file"
cd -P -- "$(dirname -- "$0")/.."
[[ "$web_file" != "$PWD/"* ]] || fail "$private_file"

# Prevent inherited payment, publisher, account and Google settings from
# affecting the build. Keep the requested release profile intact.
for setting in "${!STUDIO_@}"; do
  case "$setting" in
    STUDIO_SKIP_FRONTEND_BUILD) ;;
    *) unset "$setting" ;;
  esac
done
if [[ ${STUDIO_SKIP_FRONTEND_BUILD:-false} != true ]]; then
  npm --prefix frontend run build
fi
[[ -f frontend/dist/index.html ]] || fail 'Build the frontend first.'
node --input-type=module <<'NODE'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:net'
let disabled
try {
  disabled = JSON.parse(readFileSync('frontend/dist/features.json', 'utf8')).disabled
} catch {}
if (!Array.isArray(disabled) || disabled.some(x => x === 'google' || x === 'teams')) {
  console.error('Rebuild the frontend with both google and teams enabled.')
  process.exit(1)
}
// Never accept a stale listener as one of the two new test services.
for (const port of [7891, 7892]) {
  const server = createServer()
  server.once('error', () => {
    console.error('Free local port ' + port + ' before running this test.')
    process.exit(1)
  })
  server.listen(port, '127.0.0.1', () => server.close())
}
NODE

trial=$(mktemp -d /tmp/social-studio-google.XXXXXXXX)
web_pid=''
accounts_pid=''
finish() {
  trap - EXIT
  trap '' INT TERM HUP
  # The web server handles SIGINT, and the account service handles SIGTERM.
  if [[ -n $web_pid ]]; then kill -INT "$web_pid" 2>/dev/null || true; fi
  if [[ -n $accounts_pid ]]; then kill -TERM "$accounts_pid" 2>/dev/null || true; fi
  wait || true
  rm -rf -- "$trial"
}
trap finish EXIT
trap 'exit 0' INT TERM HUP

export GOOS=linux
GOARCH=$(go env GOHOSTARCH)
export GOARCH
go build -o "$trial/accounts" ./cmd/accounts
excluded=$(node packaging/release.mjs)
go build -tags "server${excluded:+,$excluded}" -o "$trial/studio" .
env -i PATH="$PATH" HOME="$trial" STUDIO_FREEMIUS_SANDBOX=true \
  STUDIO_ACCOUNTS_DEV_OUTBOX="$trial/outbox" "$trial/accounts" \
  -listen 127.0.0.1:7892 -data "$trial/accounts-data" \
  -google-local-test -google-local-json "$web_file" &
accounts_pid=$!
env -i PATH="$PATH" HOME="$trial" STUDIO_FREEMIUS_SANDBOX=true \
  STUDIO_ACCOUNT_URL=http://127.0.0.1:7892 "$trial/studio" -port 7891 -data "$trial/web-data" &
web_pid=$!

# Wait for the embedded release and its private bridge, without starting a
# consent request or sending anything to Google.
node --input-type=module - "$accounts_pid" "$web_pid" <<'NODE'
import { setTimeout as delay } from 'node:timers/promises'
for (let attempt = 0; attempt < 50; attempt++) {
  try {
    for (const id of process.argv.slice(2)) process.kill(Number(id), 0)
  } catch {
    console.error('A local test service stopped during startup.')
    process.exit(1)
  }
  try {
    const response = await fetch('http://127.0.0.1:7891/api/billing', {
      redirect: 'error', signal: AbortSignal.timeout(500)
    })
    const current = await response.json()
    if (response.ok && current.googleOnly === true && current.accountEnabled === true &&
        current.configured === false && current.signedIn === false) process.exit(0)
  } catch {}
  await delay(100)
}
console.error('Google-only sign-in was unavailable. Check the Web client and the two local ports.')
process.exit(1)
NODE

printf '%s\n' \
  'Google Web test ready. Open http://127.0.0.1:7891 in a private browser window.' \
  'Google consent is real. Email sign-in and payments are disabled.' \
  'Use test projects only. Ctrl+C stops both servers and deletes the temporary local data.' \
  'Close the private window afterwards. Files you send to Google Drive remain there.'
wait -n "$web_pid" "$accounts_pid" || true
fail 'One of the local test services stopped.'
