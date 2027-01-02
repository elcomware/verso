# Verso native builds

The alpha uses Wails 3.2.0 with plain Go. Android and iOS are supported in the [stable Wails 3.2.0 release](https://github.com/wailsapp/wails/releases/tag/v3.2.0). Verso itself is a test build. The desktop and mobile apps run the editor and SQLite store on the same device. They never open a listening port. The browser target uses a separate loopback HTTP server and a separate project directory.

## Build the editor once

Run from the repository root with Go 1.26.x, Node.js 22.18+ and npm. The packaging tools also require Bash and unzip. The folded V in `packaging/assets/mark.png` is the shared launcher source. The original Elcomware archive is retained only for reference.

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
| `bash packaging/build/native.sh linux` | `bin/verso` | Linux with GTK 4 and WebKitGTK 6.0 |
| `bash packaging/build/native.sh windows` | `bin/verso.exe` | Windows x64 with WebView2 |
| `bash packaging/build/native.sh macos` | `bin/verso-macos.zip` | A Mac with Xcode command-line tools. Compiles for the host architecture and signs locally |
| `bash packaging/build/native.sh macos-cross` | `bin/verso-macos-arm64-unsigned.zip` | Cross-compile on Linux with zip. Uses the experimental Wails pure-Go macOS backend for Apple Silicon |
| `go run -tags server .` | Local editor at `http://127.0.0.1:7891` | A current browser on the same device |

The Linux build uses Wails' `purego` backend. GTK and WebKit are loaded at runtime. On Ubuntu 24.04 install `libgtk-4-1` and `libwebkitgtk-6.0-4`. For a GTK 3 desktop using WebKitGTK 4.1, build with `CGO_ENABLED=0 go build -buildvcs=false -tags production,purego,gtk3 -trimpath -o bin/verso-gtk3 .`. The macOS CI build uses the native Cocoa backend. The unsigned cross-build is for verification only and Gatekeeper may refuse to launch it. No distribution signing, notarization, installer or store submission runs in this workflow.

### Window behaviour

On Linux, Windows and macOS, verify one frameless window with a visible title bar after resizing. Drag the title bar and ensure buttons and text selection remain stationary. Minimise, restore and maximise. Check that page state, bounds and accessible button labels survive each change. Test the close button and OS close command. Preserve edits and keep the document open on save failure. Queue a future local reminder, cancel closing after the pause warning, then close and reopen to check the queue for duplicates.

## Mobile

`bash packaging/build/native.sh prepare` generates both Wails Go overlays, the Android Gradle project and the iOS Xcode project. The platform scripts generate the assets they need themselves. Treat `build/` as disposable. Make changes in the tracked sources under `packaging/`. The script intentionally stops if a pre-existing build directory lacks its generator marker.

### Android test APK

Use Linux or macOS, JDK 21, Android SDK command-line tools, a current Android System WebView, and an accepted SDK licence. Set `ANDROID_HOME` to the local SDK and put its platform tools and command-line tools on PATH.

```sh
sdkmanager 'platform-tools' 'platforms;android-36' 'build-tools;36.0.0' 'ndk;29.0.14206865'
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/29.0.14206865"
bash packaging/build/native.sh android
bash packaging/mobile/verify-android.sh bin/verso.apk
adb install -r bin/verso.apk
```

One phone APK includes armeabi-v7a and arm64-v8a. The pinned Wails template is adapted to compile a 32-bit Go ARMv7 library with the Android NDK as well as the ARM64 library. The package excludes the emulator architecture. The private `[android-alpha]` checkpoint on main builds only the Android native target alongside source verification. It checks the signature, application identity, permissions, alignment and Wails version in both native libraries. It records the SHA-256 digest and keeps the APK only in an unpublished private draft to avoid duplicate Actions storage. Wails uses a development signing key when no release credentials are configured. Different ephemeral CI runners can produce incompatible signatures. Back up projects before uninstalling an earlier test build. Android uses `com.elcomware.socialstudio` as its application ID. The generated Java namespace stays compatible with Wails JNI. The custom file provider grants the chosen receiving app temporary read access to the shared export.

Before testing a phone package, build the loopback server and run `go test -tags server -run TestAndroidStartupAssets ./internal/adapters/host` and `bash packaging/checks/acceptance.sh android`. Wails resolves the entry point to `/index.html`. A redirect leaves the Android loader with no document.

### iOS simulator and device

Use an Apple Silicon Mac with full Xcode and a matching simulator runtime installed. With a simulator already booted, run the following.

```sh
bash packaging/build/native.sh ios
xcrun simctl install booted bin/verso-ios.app
xcrun simctl launch booted com.elcomware.socialstudio
```

The resulting `bin/verso-ios-simulator.zip` contains an ad-hoc signed simulator bundle. For a physical device, use the Apple team's own identity and provisioning profile for the bundle ID.

```sh
bash packaging/build/native.sh prepare
wails3 task ios:package IOS_PLATFORM=device PRODUCTION=true \
  CODESIGN_IDENTITY="$APPLE_DEVELOPMENT_IDENTITY" \
  PROVISIONING_PROFILE="$APPLE_PROVISIONING_PROFILE"
wails3 task ios:deploy-device
```

## Storage, export and checks

- For a fresh install, the OS user configuration directory contains `Elcomware/Verso/studio.db` on desktop and `Elcomware/VersoWeb/studio.db` for the local web host. Existing profiles continue opening in place under `Elcomware/SocialStudio` or `Elcomware/SocialStudioWeb` if the new directory is absent. If both exist, the Verso directory takes precedence. Set `STUDIO_DATA_DIR` to a fresh folder to isolate testing. Mobile uses Wails' private app storage. Browser and native databases are independent. Transfer editable projects with .verso and collections with .versopack.
- The Wails bridge sends same-device project and publishing requests to the Go handlers in process. Mutation bodies are limited to 16 MiB. Existing API-specific limits also apply. The browser uses the same routes directly.
- Desktop export asks for a destination. The bridge streams chunks to a temporary file alongside the chosen destination and replaces it only after every byte arrives. Mobile prepares a private file and opens the share sheet. A share result records the handoff attempt only. It cannot confirm delivery or distinguish cancellation inside the receiving app. The next launch or export cleans private handoff folders older than 24 hours.
- Test a new design, photo import, a second page, changing languages, editing offline, closing and reopening, exporting, cancelling the file picker and reimporting a project. Verify dimensions and page order on each supported OS. Keep the app open when testing a scheduled delivery. Mobile background execution is outside this alpha.
- The WebView encoder needs WebCodecs with H.264. On Linux, the [desktop encoder](desktop-encoder.md) can also export silent MP4 through a compatible local FFmpeg installation. Test a short clip on each device. A missing encoder is a device limitation and should produce an error in the editor.

On Linux the workflow starts the packaged app with a temporary data directory under Xvfb and checks SQLite for an actual first autosave. Run `python3 packaging/checks/smoke.py bin/verso` directly on a Linux desktop to repeat this check.

The workflow in `.github/workflows/alpha.yml` checks source pushes to main. Version tags, manual runs and commits marked `[alpha]` also request the native matrix. Marked main commits in the private repository upload packages to an unpublished GitHub release draft tied to that commit. Download only packages from successful jobs for the desired revision. A source checkout or a generated project does not prove a device build passed. Check the corresponding job and complete the device smoke test before distributing it.

See the Wails [Android build guide](https://github.com/wailsapp/wails/blob/v3.2.0/v3/ANDROID.md) and [iOS build guide](https://github.com/wailsapp/wails/blob/v3.2.0/v3/IOS.md) for the underlying tooling.

## Private Linux keyboard, window and export checks

Use a disposable Xvfb display with Xfwm4 and the normal 100% display scale. The test sends scripted pointer and keyboard events to that display. It opens a local quick-start project in a fresh profile. Keep any custom account host unset. The runner needs Python 3 with Pillow, Xvfb, xauth, xprop, xdotool, ImageMagick's import command, Xfwm4 and a D-Bus session, plus the Linux libraries above.

```bash
npm --prefix frontend run build
unset STUDIO_ACCOUNT_URL
bash packaging/build/native.sh linux
work=$(mktemp -d)
mkdir -m 700 "$work/home"
HOME="$work/home" XDG_RUNTIME_DIR="$work" XDG_CONFIG_HOME="$work/config" \
  XDG_CACHE_HOME="$work/cache" XDG_DATA_HOME="$work/data" STUDIO_TEST_X11=isolated \
  xvfb-run -a -s "-screen 0 1760x1130x24" dbus-run-session -- bash -ec '
    xfwm4 --compositor=off &
    wm=$!
    trap "kill $wm 2>/dev/null || true" EXIT
    python3 packaging/linux/journey.py bin/verso "$1"
  ' bash "$work/proofs"
printf 'Inspect native screenshots and PNG exports in %s\n' "$work/proofs"
```

The [Linux journey](../packaging/linux/journey.py) checks native window events, two independent headlines, project revisions, close and restart, keyboard focus after cancelling the GTK picker and both exported PNGs. The default post, title bar and dialog geometry are reference fixtures. The test samples the artboard edges at 820 × 530 and compares the canvas, preview and title area with the decoded 1080 × 1350 exports. If the design changes, inspect the saved images before revising coordinates or thresholds. The elapsed milliseconds include X11 event delivery and SQLite polling. Use separate checks for physical touch, the full onboarding flow, screen readers, other OS window managers and the final extracted release build.

## Local browser acceptance

Build the editor first. For a full run install the test browser, FFmpeg, Poppler and curl. Use disposable profiles. The runner starts local services and test fixtures. Set `STUDIO_PORT` to an unused port if the default 7891 is unavailable. Use a fresh absolute `STUDIO_RESULTS` directory for each pass.

```sh
bash packaging/build/server.sh
STUDIO_RESULTS="$(mktemp -d)" bash packaging/checks/acceptance.sh
python3 packaging/release/launch-review.py --check
python3 packaging/checks/check-docs.py
```

## Browser comparison

Run from a fresh source checkout with Node, Go and Playwright's Linux system libraries. The browser downloads are a setup step. The test runs locally.

```sh
npm --prefix frontend ci
export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/verso-browsers"
(cd frontend && ./node_modules/.bin/playwright install chromium firefox)
npm --prefix frontend run build
bash packaging/build/server.sh
STUDIO_RESULTS="$(mktemp -d)"
export STUDIO_RESULTS
bash packaging/checks/acceptance.sh engine-rehearsal
printf '%s\n' "$STUDIO_RESULTS/engine-rehearsal"
```

To use a separately installed Chromium executable, set `STUDIO_BROWSER` to its absolute path. Firefox always uses the Playwright build. Both launches are mandatory. Each run saves editor screenshots, PNG downloads and `comparison.json` outside the source checkout.

The rehearsal covers bilingual content in the desktop portrait editor. Some surrounding controls still display English when the design is in French. The checks leave missing-font behaviour, other layouts and physical-device rendering unverified. EW-049 remains open until the same actions and exported results have been checked in actual Safari. Record the operating system, Safari version, layout differences and any export or font problems.

### Editable files and collections

Use **Open .verso / install .versopack** in My projects for native files. Import project creates a separate copy. Open does not overwrite a matching local project. In Writing, use Save .verso; the book/CMS ZIP is for delivery and contains a separate editable draft. Rendered media, calendar exports and Drive synchronization remain separate.

The Debian launcher and Apple bundles advertise the two Verso file types. The portable Windows build includes an optional [Open With registration script](../packaging/build/register-verso.ps1) beside the executable. Run it only if you want per-user registration; it does not change your default applications. Mobile pickers and share targets use the native filenames and MIME labels. See the [container and storage guide](../assets/schemas/versopack.md).

### Linux owner review (#13)

On the review branch run `bash packaging/build/review-linux.sh` with dependencies installed, then `./bin/verso-issue13-preview`. This builds committed HEAD, not local edits; the identifier appears in Help → About Verso. The launcher uses a separate review profile, not the installed workspace. It adds a **Verso – Packs** shortcut when the ignored local assets folder exists. It never installs a collection automatically. This is a neutral build: restricted files require a separately provisioned owner workspace.

**My projects → Open .verso / install .versopack** starts at that folder or your home directory and remembers a successful selection for this session. Use Ctrl+L to paste a path or Ctrl+H to toggle hidden folders in GTK. Choose All files to inspect other filenames; the native importer still checks file types. Portal and browser pickers may use different locations and shortcuts.

### Signed release information (manual check only)

About Verso compares the package's semantic app version, not its build
identifier, with a signed stable release announcement. The installation
operator must configure **both** `VERSO_UPDATE_MANIFEST_URL` (an exact HTTPS URL,
without credentials, queries, or redirects) and
`VERSO_UPDATE_MANIFEST_PUBLIC_KEY` (standard Base64 of the raw 32-byte Ed25519
public key). If either is absent or the key is malformed, no source is contacted.

The source serves a JSON object containing exactly two strings: `payload`
(standard Base64 of the original UTF-8 manifest bytes) and `signature`
(standard Base64 of the 64-byte Ed25519 signature over those exact payload
bytes). The payload is a JSON object with exactly these case-sensitive string
fields:

- `product`: `Verso`
- `channel`: `stable`
- `version`: canonical stable numeric semantic version (optional leading `v`)
- `publishedAt` and `expiresAt`: RFC3339 timestamps, with a maximum signed
  validity window of 90 days and no future publication beyond five minutes

Duplicate, unknown, missing, non-string, expired, malformed, oversized or
incorrectly signed manifests are rejected. The check sends no user/session
headers, never interprets installer links, and never downloads or installs
anything. Keep the private signing key offline in the release workflow; do not
store it in app environments, Git, or the announcement source. No production
key or release source is issued by this rehearsal. Artifact signatures, key
rotation, native upgrade/rollback and approved public release remain separate
gates.

The opt-in `signed-release-review` browser rehearsal starts its own disposable
server with an ephemeral TLS certificate and signing key. After building,
run `npm --prefix frontend run test:e2e -- signed-release-review` to verify
the real signed check and rejection of a tampered payload in both themes.

### Linked Go dependency notices

The server and desktop packaging scripts now generate a separate
`frontend/dist/host-notices.json` immediately before building each target,
using the actual target environment and build tags with `go list -deps`.
The generator includes module-root and linked-package ancestor license,
copying, notice and patents files, as well as available Go toolchain/package
notices. It rejects missing root license text, unreviewed module replacements,
unverified checksums, conflicting identities and oversized resources. It does
not copy machine paths or unrelated module code into the disclosure.

Packaging also compares the completed executable metadata to that inventory
and fails if they differ. The embedded host validates that the generated disclosure matches its
actual Go build information (module paths, versions, sums, Go version,
target OS/architecture, CGO setting and tags) before serving
`/host-notices.txt`. A missing or mismatched disclosure is unavailable rather
than silently borrowing another target's notices. About Verso separates
browser/font notices from linked Go notices with accessible tabs. Android
multi-ABI and iOS packaging do not reuse a desktop resource; those targets
remain separately unverified. System libraries, native platform runtimes,
third-party resources installed separately, and full downstream distribution
license review remain separate scope.

Release rehearsals may compare `go version -m -json <binary>` to the generated
module inventory, and run the settings-health browser suite against the
packaged server with `STUDIO_EXPECT_HOST_NOTICES=1`. This is disclosure
verification, not approval to distribute any binary.
