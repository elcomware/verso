#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
target=${1:-}
case "$target" in prepare|android|ios|macos|macos-cross|windows|linux) ;; *) echo "Usage: packaging/build/native.sh prepare|android|ios|macos|macos-cross|windows|linux" >&2; exit 2;; esac
if [[ "$target" != prepare && ! -s frontend/dist/index.html ]]; then
  echo "Build frontend/ with npm ci and npm run build first." >&2
  exit 1
fi
# Pass only a public HTTPS endpoint to the linker. The mobile task runner
# interpolates the value into generated commands, so restrict its alphabet.
link_flags="-s -w"
if [[ -n "${STUDIO_ACCOUNT_URL:-}" ]]; then
  if [[ ! "$STUDIO_ACCOUNT_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._/-]*)?$ || "$STUDIO_ACCOUNT_URL" == *..* ]]; then
    echo "STUDIO_ACCOUNT_URL must be a public HTTPS origin without credentials, query or fragment." >&2
    exit 2
  fi
  link_flags+=" -X main.accountURL=$STUDIO_ACCOUNT_URL"
fi
if [[ -n "${STUDIO_GOOGLE_DESKTOP_CLIENT_ID:-}" ]]; then
  if [[ ! "$STUDIO_GOOGLE_DESKTOP_CLIENT_ID" =~ ^[A-Za-z0-9-]{1,180}\.apps\.googleusercontent\.com$ ]]; then
    echo "Invalid public desktop OAuth client ID" >&2
    exit 2
  fi
  link_flags+=" -X github.com/elcomware/verso/internal/infrastructure/google/nativegoogle.clientRegistration=$STUDIO_GOOGLE_DESKTOP_CLIENT_ID"
fi
release_tag=""
case "${STUDIO_COMMERCIAL:-false}" in
  true) release_tag=",commercial" ;;
  false) ;;
  *) echo "STUDIO_COMMERCIAL must be true or false." >&2; exit 2 ;;
esac
if [[ "$target" != prepare && ! -s frontend/dist/features.json ]]; then
  echo "Rebuild the Verso frontend to select modules before packaging." >&2
  exit 1
fi
excluded_tags=$(node packaging/build/release.mjs)
if [[ -n "$excluded_tags" ]]; then
  release_tag+=",$excluded_tags"
fi
mkdir -p bin
if [[ "$target" == linux ]]; then
  case "${VERSO_LINUX_GTK:-4}" in
    4) ;;
    3) release_tag+=",gtk3" ;;
    *) echo "VERSO_LINUX_GTK must be 3 or 4" >&2; exit 2 ;;
  esac
  CGO_ENABLED=0 node packaging/build/host-notices.mjs "production,purego$release_tag" frontend/dist/host-notices.json
  CGO_ENABLED=0 go build -buildvcs=false -tags "production,purego$release_tag" -trimpath -ldflags="$link_flags" -o bin/verso .
  node packaging/build/host-notices.mjs --verify frontend/dist/host-notices.json bin/verso
  exit 0
fi
[[ "$(wails3 version 2>&1)" == "v3.2.0" ]] || { echo "Install the Wails v3.2.0 CLI." >&2; exit 1; }
if [[ -d build && ! -f build/.verso-generated && ! -f build/.studio-generated ]]; then
  echo "Existing build directory is not owned by Verso. Move it before generating assets." >&2
  exit 1
fi
mkdir -p build
touch build/.verso-generated
wails3 generate build-assets -dir build -name verso -binaryname verso \
  -productname "Verso" -productcompany Elcomware -productversion 1.0.0 \
  -productidentifier com.elcomware.socialstudio -productdescription "Verso" \
  -productcomments "1.0.0-alpha.12" -productcopyright "Copyright 2026 Elcomware"
cp packaging/build/config.yml build/config.yml
cp packaging/build/common.yml build/Taskfile.yml
# Generated mobile launchers and CLI helper programs are separate from ./...
echo "module github.com/elcomware/verso/generated" > build/go.mod
cp packaging/assets/mark.png build/appicon.png
wails3 generate icons -input build/appicon.png -macfilename build/darwin/icons.icns \
  -windowsfilename build/windows/icon.ico -linuxoutputdir build/icons -linuxsizes 48,72,96,144,192,80,120,160,240,320
go run packaging/assets/icons.go
node packaging/mobile/mobile.mjs
case "$target" in
  prepare)
    wails3 android overlay:gen -out build/android/overlay.json -config build/config.yml
    wails3 ios overlay:gen -out build/ios/xcode/overlay.json -config build/config.yml
    node packaging/assets/icons.mjs
    ;;
  android)
    rm -f frontend/dist/host-notices.json
    wails3 task android:package:fat PRODUCTION=true
    unzip -tq bin/verso.apk lib/arm64-v8a/libwails.so lib/armeabi-v7a/libwails.so
    ;;
  ios)
    rm -f frontend/dist/host-notices.json
    wails3 task ios:package IOS_PLATFORM=simulator PRODUCTION=true
    plutil -lint bin/verso-ios.app/Info.plist
    codesign --verify --strict bin/verso-ios.app
    ditto -c -k --keepParent bin/verso-ios.app bin/verso-ios-simulator.zip
    ;;
  windows)
    if [[ -e verso_windows_amd64.syso || -e studio_windows_amd64.syso ]]; then
      echo "Move the existing Windows resource file before generating a new one." >&2
      exit 1
    fi
    wails3 generate syso -arch amd64 -icon build/windows/icon.ico -manifest build/windows/wails.exe.manifest \
      -info build/windows/info.json -out verso_windows_amd64.syso
    trap 'rm -f verso_windows_amd64.syso' EXIT
    CGO_ENABLED=0 GOOS=windows GOARCH=amd64 node packaging/build/host-notices.mjs "production$release_tag" frontend/dist/host-notices.json
    CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -tags "production$release_tag" -trimpath -ldflags="$link_flags -H windowsgui" -o bin/verso.exe .
    node packaging/build/host-notices.mjs --verify frontend/dist/host-notices.json bin/verso.exe
    cp packaging/build/register-verso.ps1 bin/register-verso.ps1
    ;;
  macos|macos-cross)
    dest=bin
    [[ "$target" != macos-cross ]] || dest=bin/cross
    app="$dest/Verso.app"
    mkdir -p "$app/Contents/"{MacOS,Resources}
    cp build/darwin/Info.plist "$app/Contents/"
    cp build/darwin/icons.icns "$app/Contents/Resources/"
    if [[ "$target" == macos-cross ]]; then
      CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 node packaging/build/host-notices.mjs "production,purego$release_tag" frontend/dist/host-notices.json
      CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -buildvcs=false -tags "production,purego$release_tag" \
        -trimpath -ldflags="$link_flags" -o "$app/Contents/MacOS/verso" .
      node packaging/build/host-notices.mjs --verify frontend/dist/host-notices.json "$app/Contents/MacOS/verso"
      (cd "$dest" && zip -qr - "Verso.app" > ../verso-macos-arm64-unsigned.zip)
      echo "Generated a cross-compiled bundle without distribution signing or notarization."
      exit 0
    fi
    CGO_ENABLED=1 node packaging/build/host-notices.mjs "production$release_tag" frontend/dist/host-notices.json
    CGO_ENABLED=1 go build -buildvcs=false -tags "production$release_tag" -trimpath -ldflags="$link_flags" -o "$app/Contents/MacOS/verso" .
    node packaging/build/host-notices.mjs --verify frontend/dist/host-notices.json "$app/Contents/MacOS/verso"
    plutil -lint "$app/Contents/Info.plist"
    codesign --force --sign - "$app"
    codesign --verify --strict "$app"
    ditto -c -k --keepParent "$app" bin/verso-macos.zip
    ;;
esac
