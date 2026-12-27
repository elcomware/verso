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

See [private Debian packaging and rollback](linux-upgrade.md) for the offline guide, test-only upgrade procedure and limits.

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

## Private Linux keyboard, window and export checks

Use a disposable Xvfb display with Xfwm4 and the normal 100% display scale. The test sends scripted pointer and keyboard events to that display. It opens a local quick-start project in a fresh profile. Keep any custom account host unset. The runner needs Python 3 with Pillow, Xvfb, xauth, xprop, xdotool, ImageMagick's import command, Xfwm4 and a D-Bus session, plus the Linux libraries above.

```bash
npm --prefix frontend run build
unset STUDIO_ACCOUNT_URL
bash packaging/native.sh linux
work=$(mktemp -d)
mkdir -m 700 "$work/home"
HOME="$work/home" XDG_RUNTIME_DIR="$work" XDG_CONFIG_HOME="$work/config" \
  XDG_CACHE_HOME="$work/cache" XDG_DATA_HOME="$work/data" STUDIO_TEST_X11=isolated \
  xvfb-run -a -s "-screen 0 1760x1130x24" dbus-run-session -- bash -ec '
    xfwm4 --compositor=off &
    wm=$!
    trap "kill $wm 2>/dev/null || true" EXIT
    python3 packaging/linux-journey.py bin/social-studio "$1"
  ' bash "$work/proofs"
printf 'Inspect native screenshots and PNG exports in %s\n' "$work/proofs"
```

The [Linux journey](../packaging/linux-journey.py) checks native window events, two independent headlines, project revisions, close and restart, keyboard focus after cancelling the GTK picker and both exported PNGs. The default post, title bar and dialog geometry are reference fixtures. The test samples the artboard edges at 820 × 530 and compares the canvas, preview and title area with the decoded 1080 × 1350 exports. If the design changes, inspect the saved images before revising coordinates or thresholds. The elapsed milliseconds include X11 event delivery and SQLite polling. Use separate checks for physical touch, the full onboarding flow, screen readers, other OS window managers and the final extracted release build.

### 26 December 2026 verification

The Linux x64 production build at `39cc6f55` ran on an isolated Xvfb display with Xfwm4, GTK 4 and WebKitGTK 6. The title bar drag moved the window by 51 × 34 pixels. Maximise reached 1760 × 1130, restore returned to 1380 × 900, and the window minimised and reactivated. Further checks used 1600 × 1000 and 820 × 530. All three processes closed normally.

The first save created revision 1. Independent edits to “Meet the team” and “Notre collectif” survived two restarts. The final revision was 4 with French selected. One run observed English and French saves 964 ms and 724 ms after the commit shortcut. Cancelling the native save picker kept the export dialog open. Escape returned focus to Export and Enter opened it again.

| Check | English | French |
| --- | ---: | ---: |
| PNG, 1080 × 1350 | 695,966 bytes | 697,535 bytes |
| Compact canvas bounds | 339 × 424 | 339 × 424 |
| Largest mean channel difference against canvas, out of 255 | 3.52 | 4.29 |
| Largest mean channel difference against preview, out of 255 | 1.91 | 1.94 |

The measurements include scaling and selection overlays. They are local regression checks for EW-003, EW-100, EW-113, EW-115 and UX-11. The distribution hold remains in place.

### SS3 account and Drive regression

A repeat run found that the database can contain a saved revision before the reopened window has drawn anything. A fixed wait led to a click on a blank surface. The Linux journey now waits up to 30 seconds for visible detail in both the editor and close control, then keeps the existing 15-second process exit requirement. All three launches, both language edits, the 1080 × 1350 exports and the final restart passed. The last run produced the same byte counts as the table above.

The isolated environment used Xvfb, a temporary D-Bus session and a test-only WebKit configuration because the nested sandbox could not initialise in this container. The accessibility bus was unavailable. The run does not establish screen-reader support or normal installation behaviour on a physical desktop. No release code or package configuration was changed to run this check.

### 27 December 2026 · Studio branding

The production Linux x64 build with the new export controls passed two repeat journeys on the disposable Xfwm4 display. Letting the pointer enter the title strip before the press, then sending multiple small motions, produced a 60 × 24 pixel drag. The maximise, restore, minimise and reactivation checks passed. The compact save button moved below the project watermark options. Cancelling the native save dialog kept the export panel open and the keyboard could reopen it.

Both journeys preserved independent English and French titles through revision 4 and restart. The two runs produced identical PNGs per language at 1080 × 1350. English measured 698,018 bytes and French measured 699,573 bytes. The largest mean channel differences against the compact canvas were 4.65 and 5.42, with preview differences of 3.07 and 3.09. The test retains its existing visual thresholds and now checks the logo and name in the default Free export. A deliberately removed badge failed the check. These results cover the normal private test configuration with the default watermark policy. The same isolated WebKit and accessibility limitations above apply.
