#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
target=${1:-}
case "$target" in prepare|android|ios|macos|macos-cross|windows|linux) ;; *) echo "Usage: packaging/native.sh prepare|android|ios|macos|macos-cross|windows|linux" >&2; exit 2;; esac
if [[ "$target" != prepare && ! -s frontend/dist/index.html ]]; then
  echo "Build frontend/ with npm ci and npm run build first." >&2
  exit 1
fi
mkdir -p bin
if [[ "$target" == linux ]]; then
  CGO_ENABLED=0 go build -buildvcs=false -tags production,purego -trimpath -ldflags="-s -w" -o bin/social-studio .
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
  -productname "Elcomware Social Studio" -productcompany Elcomware -productversion 1.0.0 \
  -productidentifier com.elcomware.socialstudio -productdescription "Offline social design and export" \
  -productcomments "1.0.0-alpha.1" -productcopyright "Copyright 2026 Elcomware"
cp packaging/config.yml build/config.yml
cp packaging/common.yml build/Taskfile.yml
# Generated mobile launchers and CLI helper programs are separate from ./...
echo "module github.com/elcomware/social-studio/generated" > build/go.mod
unzip -p docs/elcomware_brand_assets.zip elcomware_brand_assets/desktop_icons/dark/elcomware_app_icon_dark_1024.png > build/appicon.png
wails3 generate icons -input build/appicon.png -linuxoutputdir build/icons -linuxsizes 48,72,96,144,192
node packaging/mobile.mjs
case "$target" in
  prepare)
    wails3 android overlay:gen -out build/android/overlay.json -config build/config.yml
    wails3 ios overlay:gen -out build/ios/xcode/overlay.json -config build/config.yml
    wails3 ios xcode:gen -outdir build/ios/xcode -config build/config.yml
    ;;
  android)
    wails3 task android:package:fat PRODUCTION=true
    unzip -tq bin/social-studio.apk lib/arm64-v8a/libwails.so lib/x86_64/libwails.so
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
    CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -buildvcs=false -tags production -trimpath -ldflags="-s -w -H windowsgui" -o bin/social-studio.exe .
    ;;
  macos|macos-cross)
    dest=bin
    [[ "$target" != macos-cross ]] || dest=bin/cross
    app="$dest/Elcomware Social Studio.app"
    mkdir -p "$app/Contents/"{MacOS,Resources}
    cp build/darwin/Info.plist "$app/Contents/"
    cp build/darwin/icons.icns "$app/Contents/Resources/"
    if [[ "$target" == macos-cross ]]; then
      CGO_ENABLED=0 GOOS=darwin GOARCH=arm64 go build -buildvcs=false -tags production,purego \
        -trimpath -ldflags="-s -w" -o "$app/Contents/MacOS/social-studio" .
      (cd "$dest" && zip -qr ../social-studio-macos-arm64-unsigned.zip "Elcomware Social Studio.app")
      echo "Generated a cross-compiled bundle without distribution signing or notarization."
      exit 0
    fi
    CGO_ENABLED=1 go build -buildvcs=false -tags production -trimpath -ldflags="-s -w" -o "$app/Contents/MacOS/social-studio" .
    plutil -lint "$app/Contents/Info.plist"
    codesign --force --sign - "$app"
    codesign --verify --strict "$app"
    ditto -c -k --keepParent "$app" bin/social-studio-macos.zip
    ;;
esac
