# Social Studio native builds

The alpha uses Wails 3.2.0 with plain Go. Android and iOS are supported in the [stable Wails 3.2.0 release](https://github.com/wailsapp/wails/releases/tag/v3.2.0). Social Studio itself is a test build. The desktop and mobile apps run the editor and SQLite store on the same device. They never open a listening port. The browser target uses a separate loopback HTTP server and a separate project directory.

## Build the editor once

Run from the repository root with Go 1.26.x, Node.js 22.18+ and npm. The packaging tools also require Bash and unzip. The Social Studio S in packaging/mark.png is the shared launcher source. The original Elcomware archive is retained only for reference.

```sh
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
go mod verify
go test -race -tags server ./...
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.2.0
export PATH="$(go env GOPATH)/bin:$PATH"
wails3 version
```

A frontend change requires a fresh frontend build and a new Go binary. Each native target embeds the compiled editor. Each native job builds the editor from the same locked source revision.

## Desktop and local server

Run one command for the target you need. Package each target in a separate checkout if building concurrently. Windows builds work on a Linux host.

| Command | Result | Run requirements |
| --- | --- | --- |
| `bash packaging/native.sh linux` | `bin/social-studio` | Linux with GTK 4 and WebKitGTK 6.0 |
| `bash packaging/native.sh windows` | `bin/social-studio.exe` | Windows x64 with WebView2 |
| `bash packaging/native.sh macos` | `bin/social-studio-macos.zip` | A Mac with Xcode command-line tools. Compiles for the host architecture and signs locally |
| `bash packaging/native.sh macos-cross` | `bin/social-studio-macos-arm64-unsigned.zip` | Cross-compile on Linux with zip. Uses the experimental Wails pure-Go macOS backend for Apple Silicon |
| `go run -tags server .` | Local editor at `http://127.0.0.1:7891` | A current browser on the same device |

The Linux build uses Wails' `purego` backend. GTK and WebKit are loaded at runtime. On Ubuntu 24.04 install `libgtk-4-1` and `libwebkitgtk-6.0-4`. For a GTK 3 desktop using WebKitGTK 4.1, build with `CGO_ENABLED=0 go build -buildvcs=false -tags production,purego,gtk3 -trimpath -o bin/social-studio-gtk3 .`. The macOS CI build uses the native Cocoa backend. The unsigned cross-build is for verification only and Gatekeeper may refuse to launch it. No distribution signing, notarization, installer or store submission runs in this workflow.

## Mobile

`bash packaging/native.sh prepare` generates both Wails Go overlays, the Android Gradle project and the iOS Xcode project. The platform scripts generate the assets they need themselves. Treat `build/` as disposable. Make changes in the tracked sources under `packaging/`. The script intentionally stops if a pre-existing build directory lacks its generator marker.

### Android test APK

Use Linux or macOS, JDK 21, Android SDK command-line tools, a current Android System WebView, and an accepted SDK licence. Set `ANDROID_HOME` to the local SDK and put its platform tools and command-line tools on PATH.

```sh
sdkmanager 'platform-tools' 'platforms;android-36' 'build-tools;36.0.0' 'ndk;29.0.14206865'
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
bash packaging/native.sh android
bash packaging/verify-android.sh bin/social-studio.apk
adb install -r bin/social-studio.apk
```

One phone APK includes armeabi-v7a and arm64-v8a. The pinned Wails template is adapted to compile a 32-bit Go ARMv7 library with the Android NDK as well as the ARM64 library. The package excludes the emulator architecture. The private `[android-alpha]` checkpoint on main builds only the Android native target alongside source verification. It checks the signature, application identity, permissions, alignment and Wails version in both native libraries. It records the SHA-256 digest and keeps the APK only in an unpublished private draft to avoid duplicate Actions storage. Wails uses a development signing key when no release credentials are configured. Different ephemeral CI runners can produce incompatible signatures. Back up projects before uninstalling an earlier test build. Android uses `com.elcomware.socialstudio` as its application ID. The generated Java namespace stays compatible with Wails JNI. The custom file provider grants the chosen receiving app temporary read access to the shared export.

Before testing a phone package, run the [startup regression checks](alpha8-verification.md#checks). Wails resolves the entry point to `/index.html`. A redirect leaves the Android loader with no document.

### iOS simulator and device

Use an Apple Silicon Mac with full Xcode and a matching simulator runtime installed. With a simulator already booted, run the following.

```sh
bash packaging/native.sh ios
xcrun simctl install booted bin/social-studio-ios.app
xcrun simctl launch booted com.elcomware.socialstudio
```

The resulting `bin/social-studio-ios-simulator.zip` contains an ad-hoc signed simulator bundle. For a physical device, use the Apple team's own identity and provisioning profile for the bundle ID.

```sh
bash packaging/native.sh prepare
wails3 task ios:package IOS_PLATFORM=device PRODUCTION=true \
  CODESIGN_IDENTITY="$APPLE_DEVELOPMENT_IDENTITY" \
  PROVISIONING_PROFILE="$APPLE_PROVISIONING_PROFILE"
wails3 task ios:deploy-device
```

## Storage, export and checks

- The default desktop database lives under the OS user configuration directory at `Elcomware/SocialStudio/studio.db`. Set `STUDIO_DATA_DIR` to a fresh folder to isolate testing. Mobile uses Wails' private app storage. Browser and native databases are independent. Transfer designs with project JSON.
- The Wails bridge sends same-device project and publishing requests to the Go handlers in process. Mutation bodies are limited to 16 MiB. Existing API-specific limits also apply. The browser uses the same routes directly.
- Desktop export asks for a destination. The bridge streams chunks to a temporary file alongside the chosen destination and replaces it only after every byte arrives. Mobile prepares a private file and opens the share sheet. A share result records the handoff attempt only. It cannot confirm delivery or distinguish cancellation inside the receiving app. The next launch or export cleans private handoff folders older than 24 hours.
- Test a new design, photo import, a second page, changing languages, editing offline, closing and reopening, exporting, cancelling the file picker and reimporting a project. Verify dimensions and page order on each supported OS. Keep the app open when testing a scheduled delivery. Mobile background execution is outside this alpha.
- MP4 generation requires WebCodecs and H.264 support in the device's WebView. Test a short clip on each device. A missing encoder is a device limitation and should produce an error in the editor.

On Linux the workflow starts the packaged app with a temporary data directory under Xvfb and checks SQLite for an actual first autosave. Run `python3 packaging/smoke.py bin/social-studio` directly on a Linux desktop to repeat this check.

The workflow in `.github/workflows/alpha.yml` checks source pushes to main. Version tags, manual runs and commits marked `[alpha]` also request the native matrix. Marked main commits in the private repository upload packages to an unpublished GitHub release draft tied to that commit. Download only packages from successful jobs for the desired revision. A source checkout or a generated project does not prove a device build passed. Check the corresponding job and complete the device smoke test before distributing it.

See the Wails [Android build guide](https://github.com/wailsapp/wails/blob/v3.2.0/v3/ANDROID.md) and [iOS build guide](https://github.com/wailsapp/wails/blob/v3.2.0/v3/IOS.md) for the underlying tooling.
