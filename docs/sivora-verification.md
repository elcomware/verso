# Sivora · Linux editor verification

27 December 2026 · Owner-only alpha.12 R3

[Sivora application revision](https://github.com/elcomware/social-studio/commit/be090106094dc29f9b5b93ef229d9d2586bd9a48) on the private branch `ss4/editor-continuation` uses tree `8dae64b64ed000344016df16afa06357e6a9dc7b`. This is the application in the ZIP. The branch continues with packaging, test and evidence updates. These changes do not alter the application in the ZIP. The S mark stays. Sivora is the working display name. The repository, format, installation identifiers, account service and offer identifiers retain their existing names for compatibility. No store listing was changed.

## Owner test

Extract **Sivora-1.0.0-alpha.12-Linux-x64-R3.zip** into a fresh directory, enter Sivora and use a normal graphical Linux account. Read START-HERE.txt for GTK 4, WebKitGTK 6.0 and media prerequisites.

```sh
sha256sum -c SHA256SUMS
./start-test
```

The browser alternative is `./start-test --web` at `http://127.0.0.1:7813/#home`. Stop the loopback host with Ctrl+C. The launcher sets separate desktop and web profiles in `~/Sivora-alpha12-test/`. Use a copy when importing previous work. Do not run the underlying binaries directly if you want this isolation.

Archive SHA-256 is `524a5c878354f1f47e3570c23a39f92f987b1c4529fda3432180f7f961ed2880`. The ZIP has 20 entries and 23,127,238 bytes. The build inspected both x86-64 executables, their tags and linkage, 71 embedded assets in each, licences, the extracted checksums and permissions. The archive excludes the account service, private organisation artwork and the original brand archive. The independent extraction test exercised a changed file, unsupported arguments, a missing display, symlinks, a second launch and a prior profile. The exact archive and executable hashes matched again after testing.

## What changed

- **Home and New design** show Templates, Carousel, Infographic, Diagrams, Video, Articles and Books in the same order. Home also has Write and a Free images shortcut. The Planner has scheduled items. Article creation starts in New design.
- **Write** works on the actual text layers of visual projects, including their two language versions. It supports rich selections, alignment, source blocks, pages, continuous text and a preview. Build from text can start a new design from the current copy without replacing a saved guided draft.
- **Design and Video** share a stage bar, collapsible tool groups, search, outline on the left and inspector on the right. Desktop dividers work by pointer and keyboard. The artboard has zoom, optional rulers and a grid. Phone controls move into shorter strips and sheets.
- **Articles and Books** use the same stage navigation and ribbon system. Their editable blocks, print layout and cover spread retain a dedicated document renderer. Choosing Video produces an independent visual adaptation of up to eight sections. The original manuscript stays editable.
- **Publish** offers image, carousel, PDF, MP4 and backup output for visual designs. Visual scheduling hands the current page to Planner as a JPEG. Hand off multi-page and video exports manually. Scheduled articles appear alongside other posts. CMS publication is completed manually. No live post, payment or provider approval was attempted.
- **Trash** belongs to the current workspace and device. Move a saved design to Trash from Projects and restore it from Trash. Existing scheduled work remains in Planner. Long-form drafts have their own libraries.

## Preview a post without sending it

1. Open the five-page Coastal Forms starter and choose **Publish**. Pick **LinkedIn** above the artwork. Write a caption with a paragraph break and a hashtag. Check the text above the artwork. Use the monitor, phone and fit controls to inspect wrapping.
2. Choose **Instagram** and write a shorter version. The preview puts the artwork first. Switch back to LinkedIn to recover the earlier text. For a visual project, versions are saved per page, language and network. An unchanged version falls back to the page caption for that size. Review the alternative text separately.
3. Try **Carousel** and turn a slide without changing the caption or the active source page. Switch to **Video** and use Play, Pause, the scrubber and Rewind. The preview decodes footage locally and loads sound on demand. Full video, image sets and Snapchat use manual exports.
4. Return to **Single image** and choose **Publish or queue**. Check the JPEG, author, audience, actual destination text and custom media. Previews leave every destination unselected. Pick profiles deliberately. A change in Planner is specific to that delivery.
5. In an article or book choose **Publish → Social preview**. Copy the introduction for each network before leaving or submitting the document. These drafts live only in this editing session. The website excerpt and CMS workflow stay separate.

The 12 presets use local layout approximations. Action icons illustrate the feed. Line wrapping, cropping, visibility, link previews and final styling are controlled by the receiving service. No external feed was contacted. There are 11 Planner destinations. Snapchat is a design choice only.

## Verified behaviour

| Check | Observed result |
| --- | --- |
| Source gates | Production TypeScript/Vite build, 127 frontend tests and 23 tested Go packages passed on the packaged source. Six Go packages had no tests. The bundle size warning remains. |
| Network previews | R3 opened 12 destination designs across 72 layouts. The tests checked media pixels, caption order, expansion, saved versions, carousel paging, phone focus and video playback. Planner used the selected LinkedIn caption without selecting a recipient. Seven Planner sizes included custom text, image, alt, named profile and audience. Article and book previews included both themes and languages. |
| Reopening | The matching thumbnail path made no full reads. Changed versions forced a read and an access denial kept the editor closed. Desktop peak browser RSS dropped from 956.5 MB to 616.3 MB in the repeated design exercise. |
| Visual fit | 433 workspace layouts, 144 Home and gallery cases, 88 editor layouts, 24 additional visual Write and Publish layouts, 16 document stage layouts and 33 book layouts. The counts overlap. |
| Writer and designer | Selective italic text, whole-layer face and alignment, bilingual copy, page order, source changes, switching stages and SQLite reopen passed. Saving an imported draft kept the original guided draft. |
| Editor controls | The additional test exercises 50 English desktop ribbon commands, compact Inspector access, 12 fold and scroll controls, eight tool-search dispatches, keyboard movement, clipboard, disabled commands, video splitting and export choices. Nested selection controls and translated paths require further coverage. |
| Keyboard and text | 16 layouts with forward and reverse Tab order, keyboard activation, accessible navigation snapshots, enlarged manuscript text and preservation of the original copy. No physical screen reader was tested. |
| Actual Linux windows | Wails on a virtual X11 desktop with xfwm, GTK 4 and WebKit. Drag, minimise, maximise, restore, save, close, restart and English and French 1080 × 1350 PNG exports passed. The isolated host used software rendering and a host-only WebKit sandbox exception. The launcher does not set that exception. |
| Documents | All eight starters survived two loopback restarts. Native School code, cover spread, preview, save and offline ZIP worked at desktop and compact sizes. The browser check printed 92 A4 pages and verified a 309 × 210 mm spread. |
| Media | Three bundled silent H.264 clips decoded to 72 distinct frames each. The native editor combined Crossing with Orbit, removed the starter, trimmed 0.1 s, changed Orbit to 1.25× and kept both source references. All 159 output frames passed a downscaled colour comparison within one input frame at 1080 × 1920, 30 fps, 5.3 s. The browser check compared 81 frames in a separate edit. |
| Recovery | Native file-picker cancellation, cancellation during encoding, scratch removal and a clean 15 s retry passed. The retry contained 450 frames with caption changes at 150 and 300. Linux adapter tests injected ENOSPC on frame and audio paths and checked cleanup, original bytes and retry. The native sharing test covered ten file types. No actual disk was filled. |
| Planner and storage | Guest isolation, duplicate session prevention, local database restart and snapshot restore passed. Trash checks covered storage errors, client separation, desktop and phone layouts, restoration and launch after restart. |
| Performance | See [measured results](performance.md). Idle memory and minimum drag speed still miss the targets. |

### Regression coverage and reruns

All 111 named integration suites in the current acceptance runner passed across the R3 checks and targeted reruns. They used the extracted local host, its byte-identical packaged build or the corresponding source for tests that build a separate host. The first R3 archive run completed nine browser suites before the large duplicate check failed. The three remaining cases passed on a fresh run. The English and French exercise passed and 96 of the 97 further suites passed on the first attempt. A follow-up checked the French size override. The new 11-destination comparison completed the set. These are combined results, with the failures recorded below.

- One 4096 × 4096 duplicate check saw five designs before test shutdown. The unchanged package passed on an isolated rerun. The new check waits for the specific PUT receipt and checks its ID and first revision. Three further runs passed. Each of those databases retained six records, including the four-page duplicate. The original incident was not reproduced. Wait for the save status before closing a large project.
- A French story headline returned to its shared value on an immediate test reload after Undo. The test had used a viewport change as a delay. It now verifies the reset in storage first and requires Undo to restore the exception at a newer revision before reload. The stronger test passed twice on the same executable. Both checks reflect the 650 ms deferred autosave interval. A forced reload during that interval can discard an unsaved edit.
- The guide rehearsal exported five pages in each language and cancelled all ten manual practice jobs. The exercise paths are **Home → Infographic → Build from text** and **Publish → Export book ZIP**.
- The local preview comparison used a different caption for each of the 11 Planner destinations. The saved text, image description and every JPEG byte matched what was previewed. All 11 manual jobs were cancelled, with zero due reminders, automatic deliveries or provider receipts. The separate social-proofs run rendered 12 post layouts without creating any jobs.
- In the R3 desktop app, a keyboard edit to the LinkedIn caption appeared in Planner at 1380 × 900 and 800 × 600. The SQLite file retained that caption and the independent page version. No destination was selected. A [Debian upgrade simulation](linux-upgrade.md) preserved revision 4, local media and the French selection between distinct builds and a rollback.
- [Software rendering](sivora-engines.md) passed on Chromium with bundled fonts. Blocking a required font made rendering and export fail. Restoring the font and reloading resolved both. Firefox and Safari were unavailable for a matched R3 test.

The 16-page Linux review and four-page network comparison are private QA captures. The separate two-clip example supplied to the owner was exported from the first Sivora build. The R3 desktop independently repeated this edit and verified its own 159 output frames.

## Reproduction

Use the pinned application commit to reproduce the archive with the updated build script on the branch. The output directory must be new. The build uses a primed offline npm cache, Go dependencies, Node 24, Go 1.26.3 and a Chromium test executable.

```sh
bash packaging/owner-linux/build.sh be090106094dc29f9b5b93ef229d9d2586bd9a48 /absolute/new-output-directory
```

For development checks on the current branch, build the UI first and run with isolated test profiles. The acceptance runner creates its own temporary directories. Run the opt-in FFmpeg tests on a configured Linux test host.

```sh
npm --prefix frontend run build
npm --prefix frontend test
go test -tags server ./...
go build -tags server -o bin/social-studio-server .
bash packaging/acceptance.sh
bash packaging/acceptance.sh social-proofs
STUDIO_FFMPEG_TEST=1 go test -race -run 'ENOSPC|TestVideoFFmpeg|TestVideoAAC|TestDismissedHandoffClearsTemporaryFileAndAllowsRetry' ./internal/adapters/ffmpeg ./internal/adapters/native
python3 packaging/scrum.py --check
python3 packaging/launch-review.py --check
node frontend/assetReview.mjs --check
```

An unpacked source archive has no Git metadata. Use `GOFLAGS=-buildvcs=false` when its tests build additional Go hosts. The French caption assertion was updated to match the Sivora name and passed on rerun. The opt-in [PostgreSQL rehearsal](postgres-rehearsal.md) is isolated from normal use. Its SQL stand-in tests do not establish a production deployment or restore.

## Remaining limits

Review the [41-story checklist](sivora-remaining.md) against the [Scrum register](backlog.json). Release, merge, redistribution, public store changes and private client artwork remain separate owner decisions. This test ZIP is unsigned. Physical phones, Windows, macOS, named screen readers, commercial entitlements, real social delivery, a human onboarding trial and redistribution rights require separate evidence.
