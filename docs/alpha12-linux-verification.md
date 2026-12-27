# Linux owner build · 27 December 2026

Use the private [ss4/editor-continuation branch](https://github.com/elcomware/social-studio/tree/ss4/editor-continuation). The [source used for the archive](https://github.com/elcomware/social-studio/commit/60f04101613bda5a1ece5b68e4581e5a2fc4c283) is `60f04101613bda5a1ece5b68e4581e5a2fc4c283` at tree `3c9089ea3a89b196052bf56ae8d130ead0235432`. Later documentation and the pinned packaging recipe describe this build. Preserve any newer private work. The [earlier SS4 record](alpha12-verification.md) identifies the original handoff.

## Verify and run

The unsigned Linux x86-64 ZIP has 22,347,190 bytes. SHA-256 is `9fb11459044b2e2b142ab0d3213d9975c1c8ec6159c8c99e3956f4c8c7231377`. Extract it into a fresh folder. Open a terminal in the extracted Social-Studio folder and use the normal desktop account.

```sh
sha256sum -c SHA256SUMS
./start-test
```

Use `./start-test --web` for the local browser edition at `http://127.0.0.1:7812/#home`. Desktop and browser profiles are separate under `~/Social-Studio-alpha12-test/`. The desktop needs a graphical session, GTK 4, WebKitGTK 6.0 and a working GStreamer decoder for H.264 playback. A separate FFmpeg installation with libx264 may be needed for silent export. Follow the included start guide for portable copies and backup.

Both binaries contained the same 56 production files as a separate Vite build. Archive inspection checked 20 entries, the 19 file hashes, executable bits, module flags and the absence of private catalogue entries. Repacking the same build gave an identical archive. No credentials, company kit, supplied school PDFs, project databases or FFmpeg binaries belong in the archive. The three generated videos are original silent animations.

## Verification

- **Build and test suite.** A clean install from the lockfile, TypeScript, Vite, Go module verification, race tests, commercial server, pure Go, vet, asset inventory and board checks passed. Vite warned about a large main chunk. Go sources did not change after that run. The 100 acceptance suites passed across the integrated run and reruns. The two initial failures exercised keyboard save before the artwork mounted. Both now wait for editor readiness, preserve all original assertions and passed twice in isolation. On the last application revision, the 122 frontend tests and 25 targeted suites passed. This was a focused repeat after the drag changes.
- **Editor.** Checked 433 workspace layouts and 22 sizes each for Canvas, Video, Articles and Books, plus 33 book layouts and 76 cover panel cases. Included English, French, touch, short landscape, tablet and desktop coverage. The checks use simulated viewports. See the [screen audit](screen-audit.md).
- **Gesture.** Confirmed live pixel movement and matching hit frames, Escape, pointer cancellation, lost capture, blur, single undo, redo, saved positions and a full-resolution repaint. The regression wrote the previous document during an 870 ms drag before the fix. Now the drag makes zero automatic writes. Cancelling saves the preceding change once. Verified against the extracted server. See [timings and limits](performance.md).
- **Video.** The offline samples Crossing, Orbit and Relay each contain 72 H.264 frames over 3 seconds at 512 × 640. Trim Crossing to 0.4–1.6 s and Orbit to 1.2–2.7 s. Put Orbit first, save, reopen and export. The extracted server produced 1080 × 1350 at 30 fps. The 45 Orbit frames and 36 Crossing frames matched the expected source windows within one source frame. Worst mean RGB errors were 2.46 and 2.07 on a 0–255 scale. The accompanying MP4 came from this test.
- **Books.** Four starters in English and French saved, reopened and exported. Checked 32 interior pages and eight covers, twelve cover style and paper combinations, a 92-page A4 pagination fixture and an A5 wrap with a 13 mm spine at 309 × 210 mm. Print the interior and cover separately. Confirm spine width with the printer. Crop marks and bleed require separate preparation. Preserve the editable JSON for import. Books support 1,200 blocks, articles 200. The portable document limit remains 4 MiB.
- **Linux native.** Under Xvfb the launcher guarded against duplicate starts, isolated the test profiles and reopened saved work. Checked bilingual PNGs, Crossing insertion, Orbit playback and GTK export of School code at 1380 × 900 and 820 × 530. Both picker and in-progress cancellations passed. Retry encoded a silent 15 s portrait MP4 in 81.99 s, with 450 ordered 1080 × 1920 frames and caption changes at frames 150 and 300. The test process needed a temporary WebKit sandbox exception on this host. The archive leaves sandbox settings unchanged.
- **Artwork.** The integrated suite checked 576 bilingual background proofs, 112 pattern proofs and 720 campaign images. The private company pack stays separate. Technical evidence does not establish distribution rights.

## Reproduce privately

From the repository root at the current branch tip, supply an unused absolute output directory outside the repository. This expects the cached Node and Go dependencies, the Linux native toolchain and a configured local Chromium executable in `STUDIO_BROWSER`.

```sh
bash packaging/owner-linux/build.sh 60f04101613bda5a1ece5b68e4581e5a2fc4c283 /tmp/studio-owner-review
```

For an independent build of the same source, use an isolated checkout of the tested commit. Run the production frontend and loopback host locally before these checks. Each invocation needs an unused port and a disposable profile.

```sh
npm --prefix frontend test
bash packaging/acceptance.sh drag-preview home-memory editor-fit workspace-fit book-layout sample-clips editor-roundtrip trash
for layout in laptop phone; do
  STUDIO_BENCH_LAYOUT="$layout" bash packaging/acceptance.sh performance-home performance performance-video
done
```

## Work still open

The [board](backlog.json) retains 94 of 135 baseline stories completed, 402 of 575 points. The 41 outstanding items are 20 under review, 13 in backlog and 8 blocked. The public product list is 10 of 11 and product/device review is 23 of 33. Keep EW-041 open. Repeat the benchmarks on physical target hardware. Native Android and iOS, Safari, other desktop platforms, accessibility and participant review, rights, verified purchases and account continuity, hosted delivery and signing still need evidence. Keep checkout, publication, credentials, merging and wider distribution on hold until approved.
