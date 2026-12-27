#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
target=${1:-}
case "$target" in prepare|android|ios|macos|macos-cross|windows|linux) ;; *) echo "Usage: packaging/native.sh prepare|android|ios|macos|macos-cross|windows|linux" >&2; exit 2;; esac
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
  link_flags+=" -X github.com/elcomware/social-studio/internal/nativegoogle.clientRegistration=$STUDIO_GOOGLE_DESKTOP_CLIENT_ID"
fi
release_tag=""
case "${STUDIO_COMMERCIAL:-false}" in
  true) release_tag=",commercial" ;;
  false) ;;
  *) echo "STUDIO_COMMERCIAL must be true or false." >&2; exit 2 ;;
esac
if [[ "$target" != prepare && ! -s frontend/dist/features.json ]]; then
  echo "Rebuild the Studio frontend to select modules before packaging." >&2
  exit 1
fi
excluded_tags=$(node packaging/release.mjs)
if [[ -n "$excluded_tags" ]]; then
  release_tag+=",$excluded_tags"
fi
mkdir -p bin
if [[ "$target" == linux ]]; then
  CGO_ENABLED=0 go build -buildvcs=false -tags "production,purego$release_tag" -trimpath -ldflags="$link_flags" -o bin/social-studio .
  exit 0
fi
[[ "$(wails3 version 2>&1)" == "v3.2.0" ]] || { echo "Install the Wails v3.2.0 CLI." >&2; exit 1; }
if [[ -d build && ! -f build/.studio-generated ]]; then
  echo "Existing build directory is not owned by Social Studio. Move it before generating assets." >&2
  exit 1
fi
mkdir -p build
touch build/.studio-generated
wails3 generate build-assets -dir build -name social-studio -binaryname social-studio \
  -productname "Social Studio" -productcompany Elcomware -productversion 1.0.0 \
  -productidentifier com.elcomware.socialstudio -productdescription "Social Studio" \
  -productcomments "1.0.0-alpha.10" -productcopyright "Copyright 2026 Elcomware"
cp packaging/config.yml build/config.yml
cp packaging/common.yml build/Taskfile.yml
# Generated mobile launchers and CLI helper programs are separate from ./...
echo "module github.com/elcomware/social-studio/generated" > build/go.mod
cp packaging/mark.png build/appicon.png
wails3 generate icons -input build/appicon.png -macfilename build/darwin/icons.icns \
  -windowsfilename build/windows/icon.ico -linuxoutputdir build/icons -linuxsizes 48,72,96,144,192,80,120,160,240,320
go run packaging/icons.go
node packaging/mobile.mjs
case "$target" in
  prepare)
    wails3 android overlay:gen -out build/android/overlay.json -config build/config.yml
    wails3 ios overlay:gen -out build/ios/xcode/overlay.json -config build/config.yml
    node packaging/icons.mjs
    ;;
  android)
    wails3 task android:package:fat PRODUCTION=true
    unzip -tq bin/social-studio.apk lib/arm64-v8a/libwails.so lib/armeabi-v7a/libwails.so
    ;;
  ios)
    wails3 task ios:package IOS_PLATFORM=simulator PRODUCTION=true
    plutil -lint bin/social-studio-ios.app/Info.plist
    codesign --verify --strict bin/social-studio-ios.app
    ditto -c -k --keepParent bin/social-studio-ios.app bin/social-studio-ios-simulator.zip
    ;;
  windows)
    if [[ -e studio_windows_amd64.syso ]]; then
      echo "Move studio_windows_amd64.syso before generating fresh Windows resources." >&2
      exit 1
    fi
    wails3 generate syso -arch amd64 -icon build/windows/icon.ico -manifest build/windows/wails.exe.manifest \
      -info build/windows/info.json -out studio_windows_amd64.syso
    trap 'rm -f studio_windows_amd64.syso' EXIT
    CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -tags "production$release_tag" -trimpath -ldflags="$link_flags -H windowsgui" -o bin/social-studio.exe .
    ;;
  macos|macos-cross)
    dest=bin
    [[ "$target" != macos-cross ]] || dest=bin/cross
    app="$dest/Social Studio.app"
    mkdir -p "$app/Contents/"{MacOS,Resources}
    cp build/darwin/Info.plist "$app/Contents/"
    cp build/darwin/icons.icns "$app/Contents/Resources/"
    if [[ "$target" == macos-cross ]]; then
      CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -buildvcs=false -tags "production,purego$release_tag" \
        -trimpath -ldflags="$link_flags" -o "$app/Contents/MacOS/social-studio" .
      (cd "$dest" && zip -qr - "Social Studio.app" > ../social-studio-macos-arm64-unsigned.zip)
      echo "Generated a cross-compiled bundle without distribution signing or notarization."
      exit 0
    fi
    CGO_ENABLED=1 go build -buildvcs=false -tags "production$release_tag" -trimpath -ldflags="$link_flags" -o "$app/Contents/MacOS/social-studio" .
    plutil -lint "$app/Contents/Info.plist"
    codesign --force --sign - "$app"
    codesign --verify --strict "$app"
    ditto -c -k --keepParent "$app" bin/social-studio-macos.zip
    ;;
esac
