# Sivora R4 · Private Linux review

27 December 2026 · Only the owner is cleared to test this build.

The [application revision](https://github.com/elcomware/social-studio/commit/9b6f4df8333f8e25733ea37e2d7d83376153ca63) has Git tree `148e47f29f8aa4614828126d81b9f1c4c36b0cc1`. Code, quickstarts and the Linux instructions are pinned together. The [rebuild script](https://github.com/elcomware/social-studio/commit/5a18463427875d7342f8827e3d738f89b31dc0df) recognises that tree. The [additional local tests](https://github.com/elcomware/social-studio/commit/ab7e12b60e00f4219cfaba824a1f6fe91154af69) do not change the app.

## Private test files and local review records

| File | Check |
| --- | --- |
| Sivora-1.0.0-alpha.12-Linux-x64-R4.zip | 23,151,954 bytes, 20 entries. SHA-256 `f604c70d6ef49752362367bc21c01c84049efd1a5109f6feafd8fa97b2d2175f` |
| Sivora-Two-Clips-R4.mp4 | Silent 5.3 s, 1080 × 1920, 159 frames. SHA-256 `00c2dd2442f871048cb955c7d10af7ff0f871879438fd37a46c3a14a8cd08821` |
| Sivora-R4-Screens.pdf | 39 numbered pages and bookmarks. SHA-256 `0daa169abe81c99ecebb7aa9c32eab0dd434aa81f895c00b946e04f1a8a2df92` |
| Sivora-R4-Screens.zip | 45 PNG files. SHA-256 `3662aacec67c779763c751d3f659b8cc3357ebc3e40b0f94c3a12f1da2a068c4` |

Send individual images in the conversation for direct annotation. The PDF and ZIP are optional reference copies only. Home and My projects occupy 01–04. New content, galleries and Build from text are 05–12. Writing and the canvas are 13–17. Articles, books and video are 18–21. Social previews and scheduling are 22–27. Resources, settings, help and recovery are 28–37. Pages 38 and 39 each have four individual phone captures. The screenshots use local examples. No private kit, user account, credential or project database is part of the handoff. Output files and test captures stay outside Git.

## How to test

Close earlier test instances. Extract the entire archive to a fresh directory. Use an ordinary graphical Linux x86-64 account with GTK 4 and WebKitGTK 6.0. Read START-HERE.txt and run the following from the extracted Sivora folder.

```sh
sha256sum -c SHA256SUMS
./start-test
```

Use `./start-test --web` for the loopback alternative. Profiles under `~/Sivora-alpha12-test/` persist across these revisions and remain separate by edition. Keep a backup of the closed profile before testing important work. The desktop package is unsigned. No installer, public channel, account connection, checkout or external delivery was activated.

## Screen and behaviour checks

- Home now uses the live local release list with All dates, Agenda and Calendar. My projects owns folders, saved work, creation shortcuts and Free images. The main gallery uses New content. Write is reached from there. The empty schedule provides actions and opt-in examples. Home does not mount a project cover gallery.
- Created 15 isolated reminders. Tested pagination, profile filtering, selecting, rescheduling, cancellation and mobile preview. Home and Planner render the same network layouts as Publish. The current JPEG passes to visual scheduling. Full video and carousel delivery use manual exports. Network previews approximate placement, cropping and text wrapping. No messages were sent. The separate book and article social introduction lasts for the current session.
- The stage bar docks on the left. Pointer movement, keyboard movement, release, Escape, Home, persistence and resizing passed. Narrow and shallow windows retain a horizontal strip. The outline and inspector follow selection. A 72 px title with 134% line spacing survived Write to Design. Tested Help search, no results, recovery to Trash and return to My projects.
- Confirmed 433 workspace layout checks per theme, 81 gallery checks per theme, 88 editor layouts and 24 cross-stage layouts. Verified the French Design and Video ribbon on short screens. A new inventory covers 50 desktop ribbon and 93 contextual observations, including repeated controls. Some French commands retain English accessible names and parts of the clip inspector remain in English.
- Books and articles share navigation, stage tools and inspector conventions. The document renderer remains specialised for pagination and printing. Video from a document creates a separate adaptation. Checked 33 book layouts, 92 printed pages, section numbering, bookmarks, rules and cover dimensions. Native Linux saved a School code book, changed the spine, previewed it at two window sizes and exported the full wrap, contents, bookmarks and article, law and point numbering.
- The extracted Linux desktop ran on a virtual display. A bilingual project survived restarts and exported both 1080 × 1350 PNGs. Window movement, resizing, minimise and restore, duplicate launch rejection and separated desktop and web profiles passed. Recovery preserved 25 bilingual projects, 25 manual jobs and their media in a disposable profile.
- The extracted desktop combined Crossing with Orbit. The second clip starts 0.1 seconds in at 1.25× speed. All 90 and 69 output frames respectively matched the expected source within the test tolerance. A separate H.264 export passed picker cancellation, cancellation while encoding, temporary file cleanup and a 450-frame retry with caption changes at frames 150 and 300.
- Both executables were checked against 71 embedded files apiece. An alternate extraction path passed checksum checks. Altered files and an unsupported launch were rejected. The source archive excludes the private brand ZIP. The editable owner kit stays separate from default content.

## Engineering results

127 frontend unit tests passed. Type checking, Vite build, Go module verification, server tests, server race tests, commercial and pure Go variants, vet, the asset inventory, launch restrictions and Scrum register passed. Vite still reports a large bundle. The ordinary native cgo invocation required development packages missing on this host. The native adapter and encoder tests passed directly with the command below. Linux packaging uses its established pure Go build.

The union of development runs and targeted reruns covers all 117 current acceptance names. Initial failures involved the toolbar, local spaces, workspace navigation and recovery wording. A gallery rerun also found the reset button being counted as a template. The corrected cases passed. This is cumulative evidence. The entire list was not repeated on every build.

A separate run against the extracted loopback executable passed workspace-guidance, home-releases, document-inspector, stage-dock, galleries, social-post, planner-preview, article-social, preview-reuse, workflow, sample-clips, book-layout, drag-preview, editor-roundtrip, home-memory, article-flow and trash. The screenshot pass repeated galleries and workspace-fit with PNG output plus editor-fit. All 39 PDF pages rendered within bounds and the 45 original PNGs decoded successfully.

The later tests exercise local fixtures. A partially staged Instagram job survived SQLite restart. Expiry and cancellation stopped submission. Reconciliation used one simulated attempt. All 11 destinations preserved manual reminders without automatically sending them. Six simulated sales profiles closed unapproved offers. The two phone profiles suppressed external checkout and licence entry. Live provider and store behaviour is unverified.

## Reproduction

Use the normal Go 1.26 toolchain with Node 24, Chromium, FFmpeg and ffprobe. Use disposable profiles. Run tests from the private branch and point the packager at the pinned application commit with a fresh absolute output path outside Git.

```sh
npm --prefix frontend ci --offline
npm --prefix frontend test
npm --prefix frontend run build
go mod verify
go test -tags server ./...
go test -race -tags server ./...
go test -tags server,commercial ./...
CGO_ENABLED=0 go test -tags purego ./...
go vet -tags server ./...
STUDIO_FFMPEG_TEST=1 go test -race -count=1 -run 'ENOSPC|TestVideoFFmpeg|TestVideoAAC|TestDismissedHandoffClearsTemporaryFileAndAllowsRetry' ./internal/adapters/ffmpeg ./internal/adapters/native
go build -tags server -o bin/social-studio-server .
bash packaging/acceptance.sh
node frontend/assetReview.mjs --check
python3 packaging/scrum.py --check
python3 packaging/launch-review.py --check
bash packaging/owner-linux/build.sh 9b6f4df8333f8e25733ea37e2d7d83376153ca63 "$PWD/../r4-owner-rebuild"
```

## Remaining work

The [performance results](performance.md) still miss the idle memory and minimum phone drag targets. The [41 remaining stories](sivora-remaining.md) include independent reviews, physical devices, browser comparisons, rights, authorisations and commercial tests. No new story has met every acceptance condition. Keep the build private. Use the owner’s direct image annotations. For the next independent code pass, align the French spoken and visible command labels, then rerun ribbon-locales, stage-access and the compact layouts.
