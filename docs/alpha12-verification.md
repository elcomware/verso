# SS4 private engineering checkpoint · 27 December 2026

Continue on [ss4/editor-continuation](https://github.com/elcomware/social-studio/tree/ss4/editor-continuation). The last tested source and harness revision is [9fb8783450c831e5bc81f005497a3f7c62c5f1f6](https://github.com/elcomware/social-studio/commit/9fb8783450c831e5bc81f005497a3f7c62c5f1f6), Git tree `f0e40bb8ce6b927eb7a56c5f4fababb75c7986cd`. Later SS4 commits update audits and this guide. Read the branch head before resuming. Preserve any work added since the last check.

The recovery source was [handoff/alpha12-canvas-video-20261227](https://github.com/elcomware/social-studio/commit/a5be9950e2ad9678bbe8cd8a23b4371b6f049e4a), tree `42ca6acfb2453f6a8dbe3cb4e177b72daadfd6fd`. The recovered working files matched this tree exactly. Local reconstruction has different commit metadata. Private GitHub commits use the actual remote parent and were checked against their local trees. No changes were merged into main. No CI release, invitations or external publishing were requested.

## Owner changes and acceptance

- **New design** puts Templates, Carousel, Infographic, Diagrams, Video, Articles and Books in that order in the full editor. Global search includes the writing galleries. Disabling Articles removes both the galleries and the direct routes. The browser-only offline fallback retains its smaller scope.
- **One workspace layout** puts properties on the left, artwork or manuscript in the middle and pages, scenes, layers or chapters on the right. The top menu changes with the task. Existing visual documents share a project and renderer across Canvas and Video. A writing document uses validated blocks and its own safe HTML path. There is no automatic document-to-video conversion. The [Studiora register](FROM-STUDIORA.md) records the references.
- **Writing** supports starting from a blank page or an editable starter, language selection and reopening drafts in separate galleries. The book ZIP contains an editable source plus offline, printable HTML. A two-chapter French test produced a linked contents list and exactly two A4 pages. Cover selection currently supplies a preview. The book path does not offer CMS delivery, reminders, EPUB or a separate print-cover renderer. Articles keep the existing review and export rules.
- **Trash** is a reversible list for saved visual projects, scoped to the current workspace on this device. In Projects choose the design’s options, then Move to Trash. Restore returns it with its revision intact. No file is destroyed and scheduled posts are unaffected. The empty view explains this and links back to Projects. Storage failure is visible. Startup and Home skip hidden projects. Article and book draft lists remain separate.

## Verification record

Local Linux x64, Go 1.26.3, Node 24.24.0, headless Chromium 158.0.8127.0, FFmpeg and ffprobe 7.1.6. All account, permission, publishing and offer checks used disposable local data. Google identity was simulated. Paid access and live publication were never exercised. Test output and local-only kit material stay outside the source tree.

| Area | Evidence and outcome |
| --- | --- |
| Source and build | Clean dependency install from the lockfile and locally cached packages, TypeScript and Vite production build, 116 frontend unit tests, module verification, Go race, commercial server, pure-Go and vet checks. Vite reports large chunks and mixed static and dynamic imports. |
| Browser and integrations | All 94 named entries in `packaging/acceptance.sh` passed across the sweep and targeted reruns. Each invocation used a disposable profile and isolated port. The last broad run passed 93 and caught a mobile focus bug. The fix passed article-bilingual twice, including from a fresh checkout, and passed articles, article-rich, command-bar and display-mode again. The separate reduced build and six performance profile runs also passed their functional assertions. |
| Offline and identity | Reproduced the original missing audio buffer. The fixture now loads the guest namespace before both save and read. The app kept different audio, mix, duration, active page and kits for the same project ID across Personal and two clients. A failed save prevented the switch. Re-entry, sign-out and revocation restored only the correct store. A fourth installation was refused until release. |
| Nested layouts and media | The 64-layer and eight-level limits remain. Tested single inserts, nested photo and styled list, search, keyboard disclosure, move, explicit reparent, parent visibility, descendant locks, duplicate, separate member edits, cross-page paste, undo, offline reopening and old files. Drag tests first grab a source before scrolling to the highlighted destination. |
| Typography and colour | Checked missing local fonts, fallback, rights acknowledgement, reattachment by file contents, variable faces and PNG parity. Range selections retained their styling in both languages. Verified phone paint, highlights, undo, PDF and video. Opaque default paper returns when custom fills are cleared. |
| Image and video | On the neutral two-column fixture the edited design area matched PNG pixels exactly. Each 1080 × 1350 silent MP4 decoded as 60 frames over 2 s. Headline ink counts on frames 14, 15, 44 and 45 were 0, 2343, 2343 and 0 in English and 0, 2739, 2739 and 0 in French. A separate H.264 and Opus case and its muted counterpart each lasted two seconds. Mixed 24/25 fps scenes produced 49 verified timestamps. |
| Preview regression | A null chunk duration prevented rotated proxy generation in Chromium. Each input frame now has a duration. Verified 60 frames at 30 fps and a partial last sample ending exactly at 1.1 s at 24 fps. Original-source export, trim, rotation, fallback and cancellation stayed covered. |
| Documents | English and French headings, paragraph text, a styled link, image, list and table agreed after SQLite reopen, inert WordPress and Ghost previews and HTML/ZIP export. Wrong-kind imports were rejected. Rapid style edits retained their selected range. Compact chapter navigation now distinguishes toolbar focus from an actual change of writing field. |
| Artwork and offers | Checked 576 bilingual background proofs, 112 additional pattern PNGs, 112 photographic proofs and 720 campaign PNGs. The 15 collection checks covered 90 designs and 142 pages. Local offer, quota, refund and restore cases passed. Sampled contrast, layout snapshots and test transactions do not establish rights, visual approval or real payment. |
| Native Linux | Wails and GTK/WebKit under Xvfb, with a test-process-only WebKit sandbox exception. A named local guest worked without Google. Checked window controls, language picker, restarts and 1080 × 1350 PNGs. Native article and book creation and a compact 820 × 530 chapter edit persisted. The caption test cancelled the picker and an active render, verified temporary file cleanup, then decoded 450 silent H.264 frames at 1080 × 1920 over 15 seconds. Caption changes were at 150 and 300. No install package was distributed. Keep the normal sandbox in builds. |
| Private material | An owner-only import reopened six series. Both languages produced portrait posts, three-page archives and silent 14 s vertical videos. A separate clean client had no imported cards. One automation run looked for an English button after changing language. The isolated client check was repeated independently. Separately, a disposable local account service verified denial, a temporary grant, install, six series, offline reopening, video and subsequent revocation. The archive and local kit remain separate from tester builds and screenshots. |

The owner’s five-page **Social-Studio-SS4-Editor-Review.pdf** shows the new gallery, Canvas, Video, a book and Trash using neutral test data. The raw screenshots, MP4s, temporary profiles, donor snapshot, build outputs and performance JSON are scratch material. The owner-only kit is a separate local import. Do not commit it, copy it into samples or use it as evidence of subscription access.

## Reproduce

Use a clean private checkout of the continuation branch. Check remote history before editing. Start with the four new editor and recovery cases. Run the frontend build before the Go embed step, keeping the output directory stable until that step finishes. Set `STUDIO_BROWSER` to the available Chromium executable when necessary.

```bash
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
go mod verify
go build -tags server -o bin/social-studio-server .
go test -tags server ./internal/project ./internal/kit ./internal/accountbridge .
bash packaging/acceptance.sh command-bar article-bilingual editor-roundtrip trash
bash packaging/acceptance.sh motion-audio local-spaces fonts folders clip-preview
bash packaging/acceptance.sh
go test -race -tags server ./...
go test -tags server,commercial ./...
CGO_ENABLED=0 go test -tags purego ./...
go vet -tags server ./...
node frontend/assetReview.mjs --check
python3 packaging/scrum.py --check
python3 packaging/launch-review.py --check
```

For the reduced-build check, follow the isolated checkout instructions in `frontend/tests/feature-gates.e2e.mjs`. Leave all nine features enabled in the working branch. For Linux use [the native test procedure](native.md) with a disposable display. The standard browser runner does not need private artwork.

## Open work

1. Reproduce idle browser memory and drag latency without concurrent tests. Run `STUDIO_BENCH_LAYOUT=laptop bash packaging/acceptance.sh performance-home performance performance-video` and repeat with `phone`. See [the measurements](performance.md). The test fixture uses the preview workspace’s optional watermark switch for full PNG byte equality. Free attribution remains enforced in the policy suite.
2. Continue hardware, participant and rights review in [the Scrum audit](scrum-audit.md). The 41 open baseline stories still require acceptance. Keep Safari, native Android and iOS, other desktops, screen readers, first-time users, signed upgrade paths and real-device memory and sharing distinct from these tests. The alpha.11 Android certificate mismatch still prohibits assuming upgrade continuity.
3. Keep live identity, checkout, store receipts, hosted scheduling, publishing and distribution on hold. A provider-backed sandbox result, approved prices and destinations, asset permissions, an approved build and audience, and owner decisions must be recorded separately where applicable. Keep [the private resource policy](private-resources.md) in force. Do not merge without approval.
