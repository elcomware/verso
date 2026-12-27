#!/usr/bin/env bash
# Verify the file being handed to the tester, including dependency-added permissions.
set -euo pipefail
apk="${1:-bin/social-studio.apk}"
tools="${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/36.0.0"
report=$(mktemp -d)
trap 'rm -rf "$report"' EXIT
"$tools/apksigner" verify --verbose --print-certs "$apk"
"$tools/zipalign" -c -P 16 4 "$apk"
"$tools/aapt" dump badging "$apk" >"$report/manifest"
grep -E '^(package:|sdkVersion:|targetSdkVersion:|native-code:|application-label:|launchable-activity:|uses-permission:)' "$report/manifest"
grep -Fq "package: name='com.elcomware.socialstudio' versionCode='12' versionName='1.0.0-alpha.12'" "$report/manifest"
grep -q "^application-label:'Social Studio'" "$report/manifest"
grep -q "^launchable-activity: name='com.wails.app.MainActivity'" "$report/manifest"
if grep -q '^application-debuggable' "$report/manifest"; then
  echo 'Refusing a debuggable package.' >&2
  exit 1
fi
"$tools/aapt" dump permissions "$apk" >"$report/permissions"
if grep -E "^uses-permission[^:]*: name='android\.permission\." "$report/permissions" |
   grep -Ev "name='android\.permission\.(INTERNET|ACCESS_NETWORK_STATE)'"; then
  echo 'The merged manifest contains unexpected Android permissions.' >&2
  exit 1
fi
architectures=(armeabi-v7a arm64-v8a)
if grep -q "native-code:.*'x86_64'" "$report/manifest"; then
  echo "Unexpected emulator library in phone build." >&2
  exit 1
fi
for abi in "${architectures[@]}"; do
  case "$abi" in
    armeabi-v7a) arch=arm ;;
    arm64-v8a) arch=arm64 ;;
  esac
  unzip -p "$apk" "lib/$abi/libwails.so" >"$report/$abi.so"
  go version -m "$report/$abi.so" >"$report/$abi.txt"
  grep -E 'github.com/wailsapp/wails/v3[[:space:]]+v3\.2\.0[[:space:]]' "$report/$abi.txt"
  grep -E "GOARCH=${arch}$" "$report/$abi.txt"
  if [[ "$arch" == arm ]]; then
    grep -E "GOARM=7(,|$)" "$report/$abi.txt"
  fi
  grep -F 'GOOS=android' "$report/$abi.txt"
done
sha256sum "$apk"
