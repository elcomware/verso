# Android startup correction · 1.0.0-alpha.8

26 December 2026 · [Source 1f2da8c](https://github.com/elcomware/social-studio/tree/1f2da8cac9eb873e442c29e611811c209da8895c) · [Phone test](alpha-testing.md#android-phone-test)

## What happened on the itel P40

The tester installed alpha.7 on an itel P40 P662L running Android 12. Launch showed a WebView error for `https://wails.localhost/` with `net::ERR_CONNECTION_REFUSED`. This address identifies the embedded app. Starting Studio requires no remote account service or internet connection.

Wails 3.2.0 maps the root request to `/index.html`. The Go file server redirected this to `./` with HTTP 301 and an empty body. The Android loader only accepts HTTP 200 for local assets. Its Java path handler returned null and the WebView attempted a network load. Our previous browser test read a file from disk and missed the redirect.

The exact index route now serves the root internally. Other paths, API calls and account settings are unchanged. If the local bridge is unavailable, the generated Java path handler offers **Try again** with code SS-01. A missing subresource returns a local 404. Neither case needs a network fallback.

## Single private installer

**Social-Studio-itel-P40-alpha.8.apk** · 26,350,595 bytes · SHA-256 `6082b69a29f83b804e368de8e38ca20f4b80a6065b42f2bfe6fc98650e6f6019`

The application ID is `com.elcomware.socialstudio`, version code 8. The development certificate matches the alpha.7 tester file. The package includes ARMv7 and ARM64 with Wails 3.2.0. Both libraries contained all 40 files from the production editor byte for byte. Verified Android 12 signature compatibility at API levels 31 and 32, launcher, permissions, archive integrity and alignment. No separate distribution package was requested.

## Checks

| Test | Observed result |
| --- | --- |
| Go startup regression | Before the fix the direct index request returned HTTP 301 and zero bytes. After the fix the index and root returned HTTP 200 and the correct bytes. The test also compares every embedded file. |
| Host Java and Go loader probe | Replayed AndroidX WebViewAssetLoader 1.9.0, the generated Java path handler and Wails JNI asset-serving code with the real Go asset server. Alpha.7 failed on both root and explicit index. Alpha.8 passed all 41 requests with correct content. Simulated bridge unavailability produced a local retry page and a 404 for a missing asset. Retry returned 200 after restoring the bridge. |
| Android browser regression | With redirects forbidden, the alpha.7 server failed startup. The corrected build loaded the bundled Wails JavaScript, opened a template, saved, reloaded and handed off a 1080 × 1350 PNG to a simulated Android share destination at 360 × 806 CSS pixels and 2× scale. |
| Local verification | 19 frontend tests, TypeScript, Vite, Go vet, race tests, commercial and pure Go suites passed. |

The Java probe ran on Linux with Android OS stand-ins and an initialized Go bridge. Chromium simulated touch and Android callbacks. Neither test runs Android on a handset. The user’s phone is the source of the alpha.7 installation and launch result. Keep M07, EW-076 and the upgrade gate open until hardware evidence arrives.

For regression checks after building the frontend and loopback host, run `go test -tags server -run TestAndroidStartupAssets .` and `bash packaging/acceptance.sh android` with STUDIO_BROWSER set. See [alpha.7](alpha7-verification.md) for prior feature, Linux and browser results. The account service remains private.
