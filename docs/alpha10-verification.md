# Social Studio 1.0.0-alpha.10 · 26 December 2026

[Application source](https://github.com/elcomware/social-studio/tree/da845fcc88e3901af5e758f449a084fbabbb8d91) · [Test steps](alpha-testing.md) · [Scrum board](pro-sprint.md)

Private Android, Linux x64 and local web test. The subsequent documentation and acceptance test changes do not alter the packaged application. No GitHub Actions builds, release tags, external account server, live billing or real posts were requested from the services.

## Test packages

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| Social-Studio-itel-P40-alpha.10.apk | 26409112 | c8b0d4ca2039f0d6613f583be23ecf8f06d343e5c9bd287a8df79584a6435c2d |
| Social-Studio-1.0.0-alpha.10-Linux-x64.zip | 25555630 | bd5311af0c811c468a58de682b684ad60409fc7898f670833b42ed79481bb515 |

Wails 3.2.0, Android ID com.elcomware.socialstudio, version code 10, API 21 minimum and target 36. The single APK contains armeabi-v7a and arm64-v8a. Verified package integrity, alignment, both native libraries, signing for APIs 31 and 32, and the certificate match with alpha.9. Keep existing data and choose Update. The test certificate is for private use. No physical phone was connected.

All 40 built frontend files were found in each Android library, the Linux executable and the local web server. The extracted Linux ZIP passed all 16 internal checksums. In a Linux virtual display the packaged app opened Home in a 1380 × 900 window. The extracted web server served the identical editor entry file. The Linux ZIP includes a separate opt-in local account demo. A loopback demo cannot connect a remote phone.

## Acceptance evidence

- 24 frontend unit tests and the production TypeScript build passed. Go module verification, server vet, race tests, commercial server tests and pure Go desktop tests passed. Vite reports a large bundle warning. Large packs and first load still need measurement on the phone.
- All 28 browser suites in packaging/acceptance.sh passed with isolated profiles. The artwork layout sweep reported zero issues across 196 cases. The separate destinations test measured the visible board and platform controls from 320 × 640 to 2560 × 1440 including landscape. A 360 × 806 touch viewport at double density represented 720 × 1612.
- A named platform persists independently of the frame dimensions. Templates, Quick Create, Infographics, canvas and video use the same 12 networks plus Other and seven frame sizes. We checked a 1080 × 1920 TikTok project switched to YouTube Shorts without page changes, reload, a 1200 × 630 LinkedIn preview, cancel, apply, undo and redo. Exported filenames and the carousel manifest were checked. No delivery was created.
- Two browser clients used one private local account. A 390 px client created a TikTok project and first cancelled the upload. After opt-in, a second client received the project and changed it to YouTube. The first client received the updated name and platform while retaining the same story size. The account service restart, account separation and sign-out checks passed. Local video and audio files need relinking on other devices.
- Tested folder editing and distribution with rotated bounds, locked members, numeric positions and keyboard nudges. Verified eight resizing grips, live crop, text and background colours, deletion, undo and reopening. Workspace identity changes left exported pixels unchanged. A selected-page kit on an editable copy preserved protected overrides.
- Tested five timed stills, 30 fps stepping, split, trim, crop, timed overlays, cover, dissolve, cut order and opt-in source audio. Inspected a 60-frame MP4, a separate 78-frame MP4 and audio and silent intervals using local media tools. Codec support varies by device. Current source limits are 50 MB per video and two minutes combined.
- Simulated partial and total media failures. Saved a photo, disabled provider access, reloaded the library and used it as a background. Saved image bytes and English and French credits were present. Live imports from the three unkeyed sources were checked in [alpha.9](alpha9-verification.md). No new live provider result is claimed here.
- Verified private queue operations, date navigation, time zones, account filters, approval, manual handoff, rescheduling, cancellation and rejection of stale receipts. The design platform picker does not connect accounts or enable automatic publishing.

## Seven-screen review

Compared the reference images with 1600 × 1000 browser captures and inspected 390 × 844 layouts. The references define the visual direction. Differences remain and the owner has not signed off on pixel parity.

| Screen | Observed difference or adaptation |
| --- | --- |
| Landing | Web tour and responsive menu. Installed apps open Home directly. |
| Home | A compact native title bar uses 42 px instead of 68 px. Added creation shortcuts and image search. The featured cover stays inside the panel on large screens. |
| Templates | Added separate destination and size selectors. The preview shrinks with short laptop screens. Phones use a preview dialog. |
| Canvas | Live platform preview, contextual selection controls and a sheet sized to leave artwork visible. Phones use a bottom toolbar. |
| Motion | Real clip controls, per-cut audio and frame steps replace illustrative tracks. A compact timeline sits below the preview on phones. |
| Brand kit | Selected-page application, protected edits and a separate workspace identity. On phones, settings stack under the tabs. |
| Planner | Date, account and status filters with real queue receipts. The phone agenda stacks actions and previews. Example entries are labelled. |

## Open checks

Use the itel P40 to confirm the upgrade, offline reopen, orientation, keyboard, sharing, playback, native codecs and network access. Check window movement and controls on real desktop window managers. No iOS, macOS or Windows acceptance in this round. Physical sign-off stays open.

Custom canvas dimensions, dated network rules, reviewer permissions, authenticated provider keys, external publishing, merchant approval and paid entitlement restoration still require work. Only temporary plan previews are enabled for private guests. No live sign-in endpoint was deployed. Confirm commercial rights to all artwork before public distribution.
