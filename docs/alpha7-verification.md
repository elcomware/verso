# Private Android, Linux and web test · 1.0.0-alpha.7

26 December 2026 · [Application revision](https://github.com/elcomware/social-studio/tree/efb6ff995b2918a0957fa546c1b8f723b02ce14c) · [Android recipe and acceptance scripts](https://github.com/elcomware/social-studio/tree/48e2dda6775e31fab0d305e403cc048855c1eb31)

## What to install

**Android** — Social-Studio-itel-P40-alpha.7.apk (26,349,864 bytes) is one signed phone package with both ARMv7 and ARM64. It uses the same local test certificate as the alpha.6 phone download. The Gradle project and Wails overlay came from Wails 3.2.0. Both Go libraries identify Wails 3.2.0 and Android. The final recipe reproduced the Gradle configuration, Android source and task file used for this build. The name refers to the requested test target.

- SHA-256 `6e72f97d04f4318da032bd9cba9ef9edf94bdc7972bd4f41614b3f7ae068834e`
- ID `com.elcomware.socialstudio`, version code 7, minimum API 21, target API 36. Checked Android 12 signature compatibility at API 31 and 32. Verified archive structure, native library bytes, alignment, launcher and permissions. No biometric permissions.
- The P662L screenshots identify Android 12, an SC9863A1 and a 720 × 1612 display. They do not reveal the Android process ABI or an installer error. A failed download alone cannot establish device compatibility. No physical phone or Android emulator was used.

**Linux x64** — Social-Studio-1.0.0-alpha.7-Linux-x64.zip includes the Wails desktop, local browser editor, isolated accounts service and a private demo launcher. Files checked against the original binaries and packaged SHA256SUMS. The unpacked app opened a 1380 × 900 WebKit window in the virtual display.

- SHA-256 `4ff859fc1a5ec1c392844da974acc7197440c56ae3d5cd9957267db6631dafa0`

## Evidence

The frontend passed 19 unit tests. Go vet, server race tests, commercial and pure-Go builds with tests passed. All 23 browser suites in packaging/acceptance.sh passed across the local runs. Several initially waited for old save wording. The shared test now waits for the previous acknowledgement to disappear before it checks a fresh one. Layout checks covered 196 cases.

| Area | Exercised | Limits |
| --- | --- | --- |
| Canvas | Eight handles on rotated objects, proportional type, alignment, live image crop with cancel, rich text, English and French, keyboard and touch. PNG, PDF and MP4 frame checks passed. | Text kerning and keyboard behaviour on the physical handset still need review. |
| Layers and pages | Duplicate, keyboard shortcuts, copy across pages, single-level folders, move, reload, delete with confirmation and undo. | Layer clipboard is scoped to the open editor. No nested folders. |
| Phone controls | 360 × 806 CSS viewport at 2×. Checked toolbar reachability, background pixels, template cover hiding, text ink and frame paint, video timeline and back control. | Browser emulation only. Native WebView keyboard, share sheet and codec support are unverified. |
| Motion | Imported six seconds of silent footage, trimmed source, adjusted speed, split, undid and restored cuts after reload. Relinked the source in a second profile. Verified 78 frames in 2.6 seconds with ffprobe. | Timing and the poster travel with the design. Original footage requires relinking and soundtracks stay local. Embedded clip audio is not imported. |
| Accounts | One isolated service and separate phone-sized and desktop browser profiles. Verified cancellation, opt-in, edits in both directions and profile isolation. Go tests exercised Android bridge calls, Linux and web profiles, offline restart, repeated retries, lost acknowledgement, conflict copies, pause and delete. | Private fixtures only. No public account host, real email, payment, social delivery or device rollout. |

## Next physical test

Run the [phone checklist](alpha-testing.md#android-phone-test). Check the actual download, installation, cold launch, keyboard, offline reopen and sharing to a private destination. Record the first failing step and exact system message. Keep EW-076 and the device release gates open until hardware evidence exists.
