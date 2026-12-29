#!/usr/bin/env bash
# Optional, disposable Google Web sign-in trial for the compiled Linux ZIP.
# Only the accounts process reads the user-supplied Web client JSON.
set +x
set -euo pipefail
umask 077
unset CDPATH

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 1 ]] || fail 'Usage: bash start-google-test.sh /private/path/google-web.json'
[[ $(uname -sm) == 'Linux x86_64' ]] || fail 'Verso needs 64-bit x86 Linux.'
private_file='Use a Google Web client JSON outside the extracted package. Choose a regular file you own with chmod 600.'
[[ -f "$1" && -r "$1" && -O "$1" && ! -L "$1" ]] || fail "$private_file"
[[ $(stat -c '%a' -- "$1" 2>/dev/null) == 600 ]] || fail "$private_file"
web_file=$(realpath -e -- "$1" 2>/dev/null) || fail "$private_file"
cd -P -- "$(dirname -- "$0")"
package=$PWD
[[ "$web_file" != "$package/"* ]] || fail "$private_file"
sha256sum --check --quiet SHA256SUMS || fail 'Extract the entire ZIP again.'
app=verso-server
if [[ -f verso && ! -f verso-server ]]; then
  app=verso
  [[ -n ${DISPLAY:-} || -n ${WAYLAND_DISPLAY:-} ]] || fail 'Run the desktop test in a graphical session.'
fi
for binary in "$app" verso-accounts; do
  [[ -f $binary && ! -L $binary ]] || fail 'Extract the entire ZIP again.'
  [[ -x $binary ]] || chmod u+x "$binary"
done
command -v curl >/dev/null || fail 'This optional Google Web trial requires curl to check local startup.'
for port in 7891 7892; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
    fail "Free local port $port before starting this test."
  fi
done

trial=$(mktemp -d /tmp/verso-google.XXXXXXXX)
web_pid=''
accounts_pid=''
finish() {
  trap - EXIT
  trap '' INT TERM HUP
  if [[ -n $web_pid ]]; then kill -TERM "$web_pid" 2>/dev/null || true; fi
  if [[ -n $accounts_pid ]]; then kill -TERM "$accounts_pid" 2>/dev/null || true; fi
  wait || true
  rm -rf -- "$trial"
}
trap finish EXIT
trap 'exit 0' INT TERM HUP

# Neither process inherits account URLs, pricing, payment or publisher settings.
cd -- "$trial"
sandbox=(env -i PATH="$PATH" HOME="$trial" STUDIO_FREEMIUS_SANDBOX=true)
"${sandbox[@]}" STUDIO_GOOGLE_TEST_PLAN=mini "$package/verso-accounts" \
  -listen 127.0.0.1:7892 -data "$trial/accounts-data" \
  -google-local-test -google-local-json "$web_file" &
accounts_pid=$!

if [[ $app == verso ]]; then
  ready=false
  for ((attempt = 0; attempt < 50; ++attempt)); do
    kill -0 "$accounts_pid" 2>/dev/null || fail 'The test account service stopped during startup.'
    if env -i PATH="$PATH" HOME="$trial" curl --disable --noproxy '*' --max-time 1 --silent --fail \
        http://127.0.0.1:7892/v1/free | grep -q '"googleOnly":true'; then
      ready=true
      break
    fi
    sleep 0.1
  done
  [[ $ready == true ]] || fail 'Google-only sign-in was unavailable.'
  printf '%s\n' 'Mini test session. Google consent is real. No payments.' \
    'Only use test projects. Closing deletes temporary local data. Files sent to Drive remain there.'
  for name in "${!STUDIO_@}"; do unset "$name"; done
  export STUDIO_ACCOUNT_URL=http://127.0.0.1:7892 STUDIO_DATA_DIR="$trial/projects"
  export XDG_CONFIG_HOME="$trial/config" XDG_CACHE_HOME="$trial/cache"
  export XDG_DATA_HOME="$trial/data" XDG_STATE_HOME="$trial/state"
  "$package/verso" &
  web_pid=$!
  wait -n "$web_pid" "$accounts_pid"
  exit
fi
"${sandbox[@]}" STUDIO_ACCOUNT_URL=http://127.0.0.1:7892 \
  "$package/verso-server" -port 7891 -data "$trial/web-data" &
web_pid=$!

# Probe the local bridge only. No redirect, proxy, browser or Google request.
ready=false
for ((attempt = 0; attempt < 50; ++attempt)); do
  kill -0 "$accounts_pid" "$web_pid" 2>/dev/null || fail 'A local test service stopped during startup.'
  if state=$(env -i PATH="$PATH" HOME="$trial" curl --disable --noproxy '*' --max-time 1 --silent --fail \
      http://127.0.0.1:7891/api/billing) &&
    [[ $state == *'"googleOnly":true'* && $state == *'"accountEnabled":true'* &&
       $state == *'"configured":false'* && $state == *'"signedIn":false'* ]]; then
    ready=true
    break
  fi
  sleep 0.1
done
[[ $ready == true ]] || fail 'Google-only sign-in was unavailable. Check your Web client and the two local ports.'

printf '%s\n' \
  'Google Web test ready. Open http://127.0.0.1:7891 in a private browser window.' \
  'Google consent is real. This local Mini trial disables email login and payments.' \
  'Drive access requires separate approval. Use only disposable test projects.' \
  'Ctrl+C stops both servers and deletes the temporary local data.' \
  'Close the private window afterwards. Files sent to Drive remain there.'
wait -n "$web_pid" "$accounts_pid" || true
fail 'One of the local test services stopped.'
