# Social Studio 1.0.0-alpha.9 · 26 December 2026

[Application source](https://github.com/elcomware/social-studio/tree/61f5fcaceb1d94c37811f8c124af035031d929b3) · [Test steps](alpha-testing.md) · [Scrum review](pro-sprint.md)

## Private delivery

One Android APK contains ARMv7 and ARM64. The Linux x64 ZIP includes desktop, loopback web, the private account demo and instructions. No public releases, hosted account service, store checkout or live social posts.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| Social-Studio-itel-P40-alpha.9.apk | 26372948 | 23230607fb527e6c768867333430ac11e279807f04eb16a5e03df9694d9bdb83 |
| Social-Studio-1.0.0-alpha.9-Linux-x64.zip | 25519816 | e15efe6f4c65835ee54579ba3d04fc96a9f0f04627fe1e3b22e1709df75e81b1 |

Wails 3.2.0. Android application ID `com.elcomware.socialstudio`, version code 9, minimum API 21 and target 36. The development certificate matches the alpha.8 download. APK integrity, alignment, both native builds and signing for Android 12 API levels 31 and 32 passed. Choose Update and keep the existing app. All 40 frontend files matched the data embedded in each native library, the Linux app and the web server. The Linux build is unsigned.

## Evidence

- Local npm tests passed 19 of 19. TypeScript, production build, module checks, Go vet, race tests with server tags, commercial server tests and pure Go desktop tests passed.
- All 24 local browser suites passed on the packaged web build. The layout sweep reported zero issues in 196 checks. The responsive suite used 320 × 650, 360 × 806, 768 × 1024, 806 × 360 and 1024 × 768 for tier changes, locked pack access, guided preview and category selection. Android startup and share tests use a simulated bridge.
- The phone has bottom navigation, a compact plan sheet, two-column guided choices and artwork controls outside the canvas. Tablets have a navigation rail and a guided preview beside the inputs. Landscape phones pair the timeline with the preview. Desktop and Android enter Home. The web retains its landing page.
- All 16 internal Linux checksums passed. The extracted Wails desktop opened Home at 1380 × 900 in a virtual Linux display. The extracted server delivered the expected web entry file.
- An independent search for beach using the extracted server returned 10 Openverse, 5 Wikimedia Commons and 10 Art Institute of Chicago previews with no warnings. The first import from each succeeded at 1024 × 768, 1920 × 1532 and 1686 × 1246 respectively. A previous native handler run returned 9 Openverse previews. Provider results vary. Fixtures exercised mixed failures, complete failure, attribution and persistence.
- Guest plan previews cover Free, Mini, Max and Ultimate. The unconfigured private pilot starts in Ultimate preview. There is no charge or persistent grant. Test accounts exercised project consent, cross-client edits, return sync, account separation and recovery. Live cross-device use needs a private HTTPS account host.
- To conserve the owner's remaining Actions allowance, builds ran locally. The source checkpoint requested no CI and GitHub reported no push run. The existing automatic workflows and account billing settings are unchanged.

## Open checks

On the physical itel P40 confirm update, offline reopen, keyboard and orientation behaviour, image imports, sharing and video codec support. Production signing, real payments and store restoration, publishing provider approval, image rights clearance and final visual acceptance remain open. Private status was confirmed after a temporary visibility change. Any previous copies remain outside that verification.
