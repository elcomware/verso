# Social Studio 1.0.0-alpha.11 · 27 December 2026

[Application source](https://github.com/elcomware/social-studio/tree/73edce4b0a496d4a88a5f733ea51005e14312f03) · [Scrum audit](scrum-audit.md) · [Google setup](google-account.md)

The owner requested this round of Linux and Android testing. All nine modules are enabled. These are development packages. No Play release, hosted service, real social or CMS delivery, live checkout, or paid provider call was made.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| Social-Studio-1.0.0-alpha.11-Linux-x64.zip | 26826642 | `6fa93b8061eb21b7f9bd4b1a76fc271e4df409191b7958ab05bcd989edaa97c5` |
| Social-Studio-1.0.0-alpha.11-First-Install.apk | 28102290 | `a38a52e4bcf7b00910230ceaa55ba62c2248582b935565850b1382396ca98ed1` |

## Linux x64

Extract the ZIP and open a terminal in its Social-Studio folder. GTK 4 and WebKitGTK 6.0 are required for the desktop. Run the launcher each time to reopen the isolated test profile in `~/Social-Studio-alpha11-test`.

```sh
sha256sum -c SHA256SUMS
./start-test
```

If execute permissions were lost during extraction, run `chmod +x start-test social-studio social-studio-server social-studio-accounts try-shared-account`. For the separate browser edition, run `./social-studio-server -data "$HOME/Social-Studio-alpha11-web" -port 7891` and visit http://127.0.0.1:7891 on the same computer. Press Ctrl+C to stop. Read START-HERE.txt for optional examples and the private developer account trial.

The ZIP contains 25 files. Verified every checksum after extraction, executable permissions, the separate profile and the exact loopback editor entry point. The extracted desktop executable has SHA-256 `b0014314b812147954a551cbb95f3007fc26860b20d77c71eeab56471ed6d288`.

The GTK 4 and WebKitGTK 6.0 tests ran on an isolated X11 display. Nested WebKit sandboxing was unavailable in this environment, so the QA harness disabled it for that process only. The package makes no such change.

- Fixed and verified Welcome controls, including drag, compact window, minimise, maximise, restore and close. Checked guest access, SQLite integrity and first autosave.
- Verified English and French changes, two restarts, revision 4, keyboard save, file chooser cancellation, retry, and 1080 × 1350 PNGs. WebKit intermittently reported a URI-scheme assertion on close. Restart and saved revisions passed. Watch this on a physical desktop.
- Cancelled the video file picker and stopped an active render. No partial output remained. The retry produced a 15-second silent 1080 × 1920 H.264 MP4. Verified 450 timestamps at 30 fps and caption transitions at frames 150 and 300.

## Android first installations

**Never uninstall an earlier alpha to install this file.** Keep existing work on the original phone and export editable copies independently. The signing certificate used by alpha.10 is known, but its private signing key was unavailable here. Alpha.11 has the same application ID and a different test certificate. Android cannot install it over alpha.10 or run the two together under that ID. Use a device without Social Studio installed. A separate application ID and separate data storage would be needed for a side-by-side edition.

- Wails 3.2.0, `com.elcomware.socialstudio`, version code 11, minimum API 21, target 36. The non-debuggable release includes ARMv7 and ARM64. Each contains all 47 final editor files byte for byte. Checked the ZIP, 16 KiB alignment, ARM64 ELF alignment, disabled backup and cleartext, file-provider authority, network permissions and app-local signature permission.
- Verified signing schemes v1, v2 and v3 and signature acceptance for API 21, 31, 32 and 36. Certificate SHA-256 is `D6:35:DB:66:5C:50:BD:FA:8A:01:4C:87:14:E0:BA:CD:A4:36:82:3D:29:2A:8D:34:CF:C2:96:1A:BC:14:1B:3D`. Keep the matching private testing key outside the source tree and any distribution. A durable owner-controlled backup still needs arranging.
- Registered the corresponding Android OAuth client separately in the existing project, leaving the earlier client in place. Live consent, Google Drive access and verification on a physical phone remain open.
- Uploaded the APK alone to the owner's Drive. Drive reported the same size and SHA-256. The file was owner-only at verification time. No public download or Play listing. Confirm the permitted testing audience before widening access to the [bundled assets](asset-review.md).

### Phone check

Choose guest access, create a two-page design, edit a headline and save. Close the app, disconnect the network, reopen it and verify both pages. Rotate the display, try the keyboard, share a PNG privately and export an editable project. Record any failure with the model, Android and WebView versions. Never put real account credentials or client information in a report.

## Shared checks

Passed module verification, the production editor build, 104 frontend tests, Go vet for the server, Go tests for server, pure Go and commercial server configurations, the Scrum and launch-register consistency checks and 13 selected browser suites. Android bridge, Google callbacks, provider behaviour and Drive in these suites used simulations. The inventory check establishes source identity only.

```sh
bash packaging/acceptance.sh pack-media android installed-google portable phone-image display-mode watermarks social-profiles article-rich planner-fr drive-files generation window
```

A new regression check reproduced the previous audio URL briefly reaching a new video element. Each preview now owns its state for the current release, item and format. The repaired test passed in four independent runs. No physical-device or commercial clearance follows from these checks.
