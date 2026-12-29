#!/usr/bin/env bash
# Turn a fresh Ubuntu 24.04 server into Verso GitHub Actions runners.
# A larger server gets several runners, so several jobs run at once.
# Run once: sudo bash setup-runner.sh. Safe to run again. See docs/ci-runner.md.
set -euo pipefail
repo_url=https://github.com/elcomware/verso
label=verso-ci
fail() { echo "$1" >&2; exit 1; }

[[ $EUID == 0 ]] || fail "Run this with sudo."
. /etc/os-release
[[ "$ID $VERSION_ID" == "ubuntu 24.04" ]] || fail "This needs Ubuntu 24.04. This server runs $PRETTY_NAME."
case "$(dpkg --print-architecture)" in
  amd64) arch=x64; deb=amd64 ;;
  arm64) arch=arm64; deb=arm64 ;;
  *) fail "This needs an x86-64 or ARM64 server." ;;
esac
memory=$(awk '/^MemTotal/ {print int($2 / 1024)}' /proc/meminfo)
[[ $memory -ge 5500 ]] || fail "This server has ${memory} MB of memory. The browser and race tests need at least 6 GB."
# Give each runner about 4 processors and 8 GB of memory, up to six runners.
count=$(($(nproc) / 4))
if [[ $count -gt $((memory / 7500)) ]]; then count=$((memory / 7500)); fi
if [[ $count -gt 6 ]]; then count=6; fi
if [[ $count -lt 1 ]]; then count=1; fi
free=$(df --output=avail -BG / | tail -1 | tr -dc 0-9)
if [[ ! -d /home/verso-ci-1/runner && $free -lt $((count * 20)) ]]; then
  fail "Only ${free} GB of disk is free. $count runners need $((count * 20)) GB."
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

echo "Installing build tools, browser libraries and fonts"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends \
  build-essential ca-certificates curl dbus-x11 ffmpeg file gh git jq python3 \
  tar unzip xauth xvfb xz-utils zip libgtk-4-1 libwebkitgtk-6.0-4 \
  libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libcairo2 \
  libcups2t64 libdbus-1-3 libdrm2 libgbm1 libglib2.0-0t64 libnspr4 libnss3 \
  libpango-1.0-0 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 \
  libxkbcommon0 libxrandr2 \
  fonts-freefont-ttf fonts-ipafont-gothic fonts-liberation fonts-noto-color-emoji \
  fonts-tlwg-loma-otf fonts-unifont fonts-wqy-zenhei xfonts-cyrillic xfonts-scalable

if ! command -v google-chrome >/dev/null; then
  echo "Installing Google Chrome for the video tests"
  curl -fsSL --retry 3 -o "$work/chrome.deb" \
    "https://dl.google.com/linux/direct/google-chrome-stable_current_$deb.deb"
  chmod 755 "$work" && chmod 644 "$work/chrome.deb"
  apt-get install -y "$work/chrome.deb"
fi

# On Ubuntu 24.04, WebKit needs a user namespace to start its sandbox.
# Scope the profile to the app that the Linux package check starts.
if [[ -d /etc/apparmor.d ]] && command -v apparmor_parser >/dev/null; then
  cat > /etc/apparmor.d/verso-ci-webkit <<EOF
abi <abi/4.0>,
include <tunables/global>
profile verso-ci-webkit "/home/verso-ci-*/runner/_work/verso/verso/bin/verso" flags=(unconfined) {
    userns,
}
EOF
  apparmor_parser -r /etc/apparmor.d/verso-ci-webkit
fi

new=()
for ((n = 1; n <= count; n++)); do
  [[ -f /home/verso-ci-$n/runner/.runner ]] || new+=("$n")
done
if [[ ${#new[@]} == 0 ]]; then
  echo "All $count runners are already registered. Tools are up to date."
  exit 0
fi

echo "Downloading the GitHub runner"
release=$(curl -fsSL --retry 3 https://api.github.com/repos/actions/runner/releases/latest)
version=$(jq -er '.tag_name | ltrimstr("v")' <<< "$release")
name=actions-runner-linux-$arch-$version.tar.gz
digest=$(jq -er --arg name "$name" '.assets[] | select(.name == $name) | .digest | ltrimstr("sha256:")' <<< "$release")
curl -fsSL --retry 3 -o "$work/$name" \
  "https://github.com/actions/runner/releases/download/v$version/$name"
echo "$digest  $work/$name" | sha256sum --check --quiet || fail "The runner download does not match GitHub's checksum."

echo
echo "Open $repo_url/settings/actions/runners/new and copy the value after --token."
read -rsp "Paste the token here (it stays hidden), then press Enter: " token
echo
[[ "$token" =~ ^[A-Z0-9]{20,}$ ]] || fail "That does not look like a runner token. Run this again."

for n in "${new[@]}"; do
  # Each runner has its own account, without sudo or a password.
  user=verso-ci-$n
  dir=/home/$user/runner
  id "$user" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$user"
  install -d -o "$user" -g "$user" "$dir"
  tar -xzf "$work/$name" -C "$dir"
  # The browser suites use this port, so jobs on other runners do not clash.
  echo "STUDIO_PORT=$((7900 + n))" > "$dir/.env"
  chown -R "$user:$user" "$dir"
  cd "$dir"
  ./bin/installdependencies.sh
  runuser -u "$user" -- ./config.sh --unattended --url "$repo_url" --token "$token" \
    --name "$(hostname)-$n" --labels "$label" --work _work --replace
  ./svc.sh install "$user"
  ./svc.sh start
done
echo
echo "Done. $repo_url/settings/actions/runners should show $count runners as Idle."
