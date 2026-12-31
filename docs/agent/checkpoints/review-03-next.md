# Verso Review 03 — continuation, 31 December 2026

**After UI completion, integrate all branches into main before J01** · [J01–J15 mandatory fix and retest prompt](review-03-after-ui.md).

Resume **ss8/ui-review-03** in elcomware/verso, not main. Push verified UI increments to this branch.
The owner authorises main integration only after UI completion, before story testing.
Base: ss8/issue-13 at 06f3cbd; last checkpoint before the unfinished render changes: c663a80.
This is an ongoing redesign, **not** a completed release.

## Video export, progress and result · 06.15–17

Compared all six dialog references against video-output in both themes. The shared
summary uses the source project's thumbnail and name even when another project
opens during rendering. Checked backgrounding, cancellation, playback, focus
and dismissal. Browser uses Downloads and bitrate presets. Desktop uses the OS
picker and FFmpeg's fixed quality where available on Linux to avoid a WebKit
encoder failure. Only the receipt identifies the output to the webview.

The updated GTK 3 native build ran in a disposable virtual display. Saved A drop
of rain through the real picker in light (960 × 540) and dark (480 × 270).
FFprobe decoded 330 frames each at 30 fps over 11 seconds. Open folder launched
Thunar. Play video launched FFplay registered in the test profile. Done returned
to the editor. Physical devices and GTK 4 runtime still require testing.
TypeScript, production build, desktop-video, video-output, mp4-preflight,
subtitle-review, video-relink, ribbon-actions and caption-review passed.

## Web sign-in · 01.11, 01.12 and 01.19

Compared welcome-web captures against both reference themes. The selected template
is shown by thumbnail and name. Guest and sign-in paths both opened Coral Noir
as the selected card. Verified Back, cancellation, fresh challenge, failed code,
formatted paste, oversized paste rejection, keyboard order, loading and a failed
bootstrap followed by successful retry. Controlled account replies only. No live
Google session. TypeScript, Vite, server build and welcome-web passed. Web guest
entry also passed. Editable server coverage follows below.

## Account recovery and guest access · 01.04–10, 01.13, 01.18, 01.20

Reviewed the remaining account screens against both reference themes. The web
guest route presents Continue first and only offers server settings when the
host permits it. Device limits come from the service when available. Confirmed
Back, retry, local and guest fallbacks, simulated native handoff to Home,
401 cancellation/expiry, refusal, and offline entry. The test host simulates
provider replies. No real account or external service was used.

A server change now checks the public account status response without credentials
before replacing the stored origin. Tested invalid URLs, failure, retry, success,
and preservation of a prior setting. Startup does not require this probe.
Go accountbridge, TypeScript, Vite, server build, welcome-states and welcome-web
passed. Run guest-project as well. It uses real loopback project storage across
both themes, deleting a layer, leaving without naming, returning and saving
under a local name. The same project reopened with seven then six layers.
Naming retains the same local storage. Leaving does not erase unnamed work.

## Home · 02.01–03

Compared empty, populated and limited Home against both reference themes.
home-routes uses four editable starter copies and four manual posts in a
disposable loopback store. Membership for the planner restriction is simulated.
Tested the chooser, starters, scheduling dialog, sidebar destinations, recent
poster reopening, restricted access explanation and all four workspace links.
The actual project thumbnails, roles, status and timing reflect the test data.
Home groups filters and restores settings on empty queues. Split presentation,
date controls, sample data and queue helpers out of Agenda. TypeScript, Vite,
server build, schedule-browser (38 posts), home-routes, home-releases, planner
and account-menu passed. No real delivery. The local-spaces helper was updated in the following batch.

## Workspace switcher and client creation · 02.05–06

Compared both local-spaces dialogs against both themes. Verified cancel and focus
return, duplicate and blank names, zone and language, brand navigation and access.
The same project ID across three local stores kept distinct audio, scene edits,
uploads, brands and schedules. A simulated save failure prevented switching until
the edit was saved. The helper now confirms a reviewed upload. The organisations
test used disposable account and installation fixtures with loopback sign-in.
Local-spaces, organisations, trash, vocabulary, TypeScript and builds passed.
The broader accounts suite has updated button locators and has not run in this batch.

## Home search · 02.07

Compared both themes with the search references using one real favourite.
Checked keyboard selection, Escape focus return, settings, project navigation
at 320px, included media and an accented upload searched without accents.
A simulated restricted role had no Planner, library or image results and could
recover from empty results with the keyboard. Local searches use background
metadata. The included provider shortcuts were tested with fixtures.

## Account menu, guest menu and plan overview · 02.08–10

Compared six screenshots with both themes. Account menu → View plan opens
the overview. Header View plans keeps direct comparison. Membership and
role determine the benefits. Guests retain appearance, language, help and
plan shortcuts. Tested Escape focus return, EN/FR, comparison, management,
failed saves and sign-out, help and guest return on disposable fixtures.
Web and desktop ran both themes, the simulated phone ran at 320px.
Go account and bridge tests cover distinct same-name devices, account
isolation and revocation. Older servers still show the count without a list.
Passed account-menu, plan-dialog, plan-routes, home-search, welcome-states,
TypeScript and production builds. Rebuilt during the first welcome test and
interrupted asset reads. The complete rerun on a stable build passed.

## File and pack intake · 02.11 and 02.14

Compared both themes against the file and pack references. Browser file-intake
covers picker retry, drag-in on the dialog and shell, rejection of multiple
files, original preservation, review, cancellation, installation and shelf
navigation, update, rollback, removal and starter installation. Reopened
recent projects at 320px and checked that dates stay below long titles.
GTK 3 under Xvfb opened the browser-generated sample project and pack via
Ctrl+L, installed the pack in a disposable store and cancelled a duplicate.
The project file checksum was unchanged across cancellation. Local evidence
in tests/file-native. OS picker on Linux, simulated drag events in Chromium.
TypeScript, Vite, server, native and purego host/native/accounts/accountbridge
checks passed. The stale host fixture now verifies offline rejection, then
simulates only the unauthenticated readiness check and restarts offline.

## Recent project actions · 02.15

Compared Home menus against both references. Home-projects now downloads
the visual project and checks its manifest. Writing-actions opens articles
and books in both themes, verifies export content, renames drafts, creates
independent copies with fresh IDs and no approval or schedule, and rejects
renaming after another editor saved a newer revision. Document details
no longer point at visual history. The seven-category project-library test,
TypeScript and builds passed. Writing and visual storage remain separate.

## Help, close and save recovery · 02.19–21 and 09.22

Compared the two Help surfaces and the two exit states with all eight
references. Search, six topics, shortcuts, return focus, mobile and French
passed. Only the support link target was checked. The mock desktop host
tested repeated close events, queue warnings and an unsaved article. Injected
save failure on Settings preserves the session for retry or cancellation.
Window, account-menu, workspace-help, workspace-guidance, home-routes,
installed-google, web-google and google-settings passed. No real account
was changed. Recheck the OS close button on physical Linux.

## Folder navigation, multiple selection and text search · 03.04–05 and 03.14

Compared both themes for three library states. Project-library exercised
Ctrl and Shift across two pages, a new folder, moving two projects,
reloading, opening an article and returning. Checked the dialog at 320px.
Opt-in text scanning reads up to 24 saved records at a time, includes EN/FR
text and shows skipped records. Verified a body-only hit opens its source.
Actual names, artwork and folder contents depend on the local collection.

## Pack library, usage and starter installs · 03.23, 08.07–09, 08.11, 10.15

Compared both themes of six states and reran pack import. File-intake
and pack-store passed with an isolated build. Previews use real catalogue
media. Built-ins open as copies. The removal summary counts linked image
originals in saved projects and reports incomplete scans. Removing a pack
retains originals. The test collection has one starter and a fixed destination.
The phone view preserves search and filters. TypeScript passed.

## Details and local history · 03.08–09

Compared details and history in both themes. Device-history passed with
file size, available author information, cancel, rename, lazy thumbnails,
320px layout, copy, restore and stale-write rejection. Browser-drafts
tested upgrading a populated v1 IndexedDB to v2, offline restore, quota
rollback and competing tabs. The browser keeps up to 20 prior versions
per project within 32 MiB. This does not create cloud history.

## Project views, reusable copies and plan comparison · 03.01–02, 03.20, 03.22

Compared four states in both themes. Project-library and device-history
covered grid and list, shared actions, .verso download, starter creation
in both languages and reopening without overwriting the original. Missing
author metadata is left blank. Starter copies keep artwork and use a new
identity. There is no automatic image placeholder substitution.
Starter-access, account-menu and plan-dialog checked all four configured
tiers, mobile width, return focus and navigation to the provider UI.
No live subscription action was taken.

## Trash dates and recovery · 03.11

Compared Trash in both themes. Trash and trash-confirm passed on desktop
and phone, including pending posts, stale confirmation, storage failure
and restore. Timestamps reflect moves to Trash. Older undated records
remain undated. Retention is manual, with explicit permanent deletion.

## Import Word and text into editable drafts · 03.17

Compared the light and dark dialogs. Document-import exercised DOCX to
article and book with heading edits and a read-back of persisted text styles,
links, lists, tables and local photos. A separate python-docx fixture passed.
The mobile check covers a 201-block text file, changing targets and cancelling.
Existing .verso imports remain accessible. Project-library, article-flow,
articles, writing-flow and article-bilingual passed. The latter succeeded
alone after a concurrent browser crash. TypeScript passed. Focused builds
reused the unchanged dictionary output to limit peak build memory.
This is a content conversion. Complex layouts, unsupported objects and
non-body matter may be omitted. Conversion is local and preview precedes save.

## Starter collections and asset sources · 03.15 and 09.26

Compared both themes. Starter-shelf exercised the shared search and
format filters on personal, built-in and installed projects, including
pack import, preview, reset and 320px. Device-storage tested asset routes,
picker denial, a verified pack mirror in browser storage, original retention,
backup content and opening an independent guest copy with networking off.
Combined TypeScript, build and both suites passed. The mirror is not full
workspace relocation. Keep 09.08–10 partial until their ledger gaps close.

## Responsive navigation, French Home and poster creation · 04.01, 04.32, 10.03–04, 10.06, 11.02, 12.03

Compared seven states in light and dark. Home follows the UI language
even when the current project uses a different language. Verified schedule
switching, mobile dock routes, Escape, outside tap, Back, focus and history.
Phone Projects preserves search, category, sorting and layout after returning
from a poster. Kept direct plan access as a compact header icon. All widths
are browser emulation. Different project and schedule data changes row counts.
Verified the poster gallery and preview, editable copies, custom aspect
limits, linked dimensions, and a saved French 900 × 1600 poster. TypeScript,
Vite, server, responsive, format-chooser, starter-shelf, project-library
and home-routes passed. Starter-shelf succeeded on a serial rerun following
a concurrent browser crash. Mockup remains unwired in 03.24 and 10.07.

## Templates, media and brand controls · 04.33–34, 08.01/05/06/12/14

Both themes compared with the private references using public artwork and disposable kits. Browse templates opens the gallery. Filter drafts, cancellation, reset, locale, keyboard return and independent creation checked. Media includes image, graphics, background, fonts, local playback and a GLB preview. Import checks rights, duplicates and collection destinations. Folder matching requires an explicit user selection, checks digests locally and relinks up to 20 originals atomically. Brand kit photography stays scoped, private local photos stay out of transfers, font selection persists and the palette supports HEX, RGB, spectrum, apply and cancel.

TypeScript, Vite, server and browser checks include starter-shelf, starter-access, official, media-library, media-details, media-intake, sources and brand-library. Source filtering and failure paths used simulated providers, so 08.03 stays open awaiting live verification.

## Article media, voice excerpts and book covers · 05.01/04/05/10

Both themes reviewed against the contract, with different sample photography and an editable cover composition. Replacing or reframing an image is staged, cancel restores the caret and the original, and trimmed WAV plus an editable transcript undo together. Writing-review, book-review and document-inspector passed on the isolated build. Generated voice checks exercised consent, credits, audio transfer and reimport from history with the local engine endpoint substituted. These do not certify the live synthesizer.

## Schedule and manual delivery · 07.01–05/07–09

Light and dark references reviewed. A disposable local queue of four projects covered calendar counts, empty state, resettable filters, preview, original project, actions, time-zone aware rescheduling (including missing and ambiguous local times), cancellation without project deletion and manual completion with a timestamp. Manual completion does not claim a provider receipt. No live posts or linked account changes. Isolated TypeScript, Vite, Go server, home-releases, planner-fr, planner and agenda-review passed.

## Carousel page order, output and book contents · 04.25–26/05.11

Compared both themes using the real three-slide starter and book composition. Carousel-production checked pointer, touch controls, keyboard moves, cancel, undo/redo, selection, duplication, deletion and page bounds. Browser downloads included a two-page PDF with descriptions and a ZIP with checked image signatures, IDs and descriptions opt-out. The native file chooser remains a separate device check. Book-review checked spread navigation, title, included headings, links, numbering, appearance and .verso persistence. Logical page numbers are shared with HTML, independent of physical printer overflow. Go article validation and 18 combined native, mockup and book layout checks passed.

## Release setup, review and account status · 07.06/10–12

Both themes compared with the references. The saved project and page, channel, time zone and delivery method pass into Publish. A request for changes is bound to a revision. Stale revisions are rejected and manual approval produces only a future reminder. Schedule defaults persist, and disconnected channel summaries open the account chooser. No live connections, automatic posts or OAuth grants. Isolated Vite, server, TypeScript, release-setup, planner, planner-fr, delivery-approval and schedule-browser passed.

## Mockup creation and code output · 03.24/10.07

Compared the original two frames and the revised shared format chooser, which takes precedence. format-chooser and project-library passed in both themes. mockup verified all four preset routes, saving and reopening with desktop/phone input, the frame editor, undo/redo, start frame, an unresolved link blocking export and the absence of social publishing on direct route changes. Linked three-page HTML and React archives ran offline at 320/390/768/1024/1440 with keyboard activation, Back and decoded images. The first preview attempt was blocked by the host CSP. The corrected sandboxed srcDoc preview passed without changing host policy.

Publish exports a local ZIP. Free-position artwork is rasterised per element with accessible labels, while vertical stacks, grid and flow reflow live text using system fonts. No font binaries, accounts, hosting or live forms. This verifies the chooser and the tested prototype paths, not every custom font, mask, nesting or cross-browser layout. Physical device checks remain separate.

## Unselected canvas and carousel editing · 04.06/24

Both theme references checked. Page inspector now covers size, background, safe area, grid, rulers, caption and alt text. Blank-design exercised insertion of four layer kinds, saving and reopening. Carousel-production used a three-page starter, retained the shared movable ribbon, and checked page tools. Focused viewport-rulers, command-bar and publish-from-blank also passed on the isolated build. The broader contextual suite needs separate replay after a shared memory failure.

## Native book and article print handoff · 05.12/14

Both theme captures and 11 book/article output tests passed. Browser output and an isolated GTK3 Linux guest under Xvfb were checked. Fixed a blank page and a clipped cover in the first PDFs. Print to File produced four A5 book pages and one A4 article page, with text extraction checked. In GTK choose the stock in Page Setup too. GTK can ignore CSS sheet dimensions, so exact bleed/crop marks use the portable print.html ZIP with Chromium. The native ZIP handoff was exercised. This is not a physical printer test.

## Photo adjustments, canvas tools and laptop panels · 04.04/07/13/14/17–19, 11.03

Compared all 16 references using Coastal Forms. The shared ribbon and resize controls remain. Exposure, contrast, warmth, highlights and shadows are per-image and non-destructive. Covered crop cancel/apply/one undo, editable text styles and search, returning to Layers, elements, background targeting, drawing and switching back from Publish. Laptop panels were resized. TypeScript, canvas-review, Go project validation, photo-tone and mockup tests passed. Media replacement and brand picker coverage continue separately.

## Video editing, phone clip controls and caption and recording docks · 06.01/03/04, 10.12

Compared both themes with the four references. The editor retains the shared tool ribbon, with a portrait test clip instead of the landscape example. Clip editing, frame steps, crop, sound and MP4 inspection passed at six viewports. Mixer pan, gain, solo, mute and playback were checked. Phone timeline verified Split, Crop, Speed, Audio, Copy and Delete, horizontal scrolling after zoom, 320/360/390 widths, desktop reload and persisted timing, gain and crop. Caption cues navigate to editable rows beside the synced preview. Save, invalid timing, cancel and retaining scene selection passed. The first dock capture exposed a wrapped timestamp, corrected and rerun. Recording docks beside the monitor with a compact dialog on short screens. Chromium used synthetic microphone input with the real capture, level, review, discard, insert and denial paths. Physical microphone and native device permission checks remain external, and voice synthesis and installs remain open. TypeScript, Vite, Go server, timeline-review, subtitle-review, voice-review, clip-edit, mixer-review and integrated mockup passed.

## Three-mode animated lesson and planner views · 06.06–08, 07.14/24, 10.05/14

Both themes compared using local fixtures. A three-scene project retained character direction, an approved locally synthesized speech fixture, mouth timing, keyframe, stylus reveal duration and 3D camera and lighting across modes and reload. Separate passing suites covered ordered multi-part drawing, stroke fill, frame identity, two-character animation, unsupported GPU fallback, camera, five tracks, skinned GLB, replacement, model relink and preflight. Suites include animation-review, scene-review, group-drawing, animation-engine, illustrated-cast, model-review, model-editor and stage-film. Speech here is a local FFmpeg Flite test input, not a verification of the voice installer.

Planner-views exercised calendar reschedule proposal and cancel, monthly totals by channel and delivery type, filtered CSV, phone calendar, filters, queue, preview and project opening. Workspace-actions, planner, planner-fr, schedule-browser, agenda-review, release-setup and TypeScript passed on its isolated build. Queue status flows remain open.

## Settings and profile · 09.01–02, 09.14 and 10.16

Compared both themes on desktop and phone. Verified category navigation, Back, profile edit and cancel, photo validation, locale, region, theme, contrast, motion and interface scale. The signed account view uses a controlled session. Changing a personal workspace label covers only part of 09.15. Settings-design and account-menu passed with type and build checks. The existing account and plan details extend beyond the first screen.

## Delivery review and receipts · 07.15–20

Matched queue actions to the two theme references. Review uses a dialog over the project, with held, manual, failed and receipt details in the queue drawer. Verified linked comments, approval and a fresh approval request after a hold, copy, exact image download and cancel/confirm. The old job stays held. Manual confirmation has no network link. 07.19 and the provider portion of 07.20 cover UI responses from controlled fixtures only (additional pubProof-provider captures). No live delivery, external approval or account mutation. Delivery-evidence, planner, planner-fr, delivery-approval, planner-views, agenda-review and release-setup passed with build and type checks.

## Device sessions · 09.16–17

The accounts --devices-only check used a disposable loopback host with three same-name clients. Both themes show the active session and confirm before revoking an individual session or all others. Verified cancel, retention of the current session, refresh, service failure, stale and cross-account rejection. Go accounts and accountbridge tests, typecheck, builds and account-menu passed. No external sessions or billing changes.

## Charts and diagram connections · 04.27–31

Verified new shared canvas objects on blank infographic and diagram projects against both themes. Reference illustrations and example typography are not included in these blank projects. Editable bars/columns support 1–12 categories and one numeric series, labels, colours, grid and a source note. Cancel preserves the data. Invalid CSV or values block updates. Connected nodes use elbow or direct paths with adjustable ends and arrows. The route resolves from page geometry, without obstacle avoidance. Data-graphics, three frontend unit tests including .verso copy remapping, Go domain project tests, typecheck and builds passed.

## Canvas media, guides, layers and phone · 04.15–16, 04.20–21 and 10.08–11

Compared both themes using Coastal Forms. Canvas-sources and canvas-phone cover real insertion and replacement, brand, saved colours and text, layer actions, cancellation, undo, pinch and pan without editing the document. The phone retains additional tools and a filmstrip. Touch tests used 390 × 844 Chromium emulation. Canvas-guides covers workspace preferences, snapped and free drags, proportional guides, keyboard layer actions, locking, reorder, grouping, deletion, undo and reload. Type and build checks, data-graphics, ribbon-actions and contextual passed. Hardware remains a separate gate.

## Channel management and diagnostics · 07.21–23, 09.11–12, 09.23–24

Verified both themes with channel-center and settings-health. Compared authorisation UI with controlled browser responses, including cancellation, stale, denied, revoked and wrong identities, and an independent host refresh. A trusted portal and approved grants are external dependencies. Native sessions use administrator setup. No live posts or account changes. Browser permission states and OS instructions only, hardware permissions pending. Diagnostics cover a redacted report, history and a 3D frame check. Update source checks use a local HTTPS test service and controlled browser outcomes. Production feed unconfigured. Type, build, settings-design, social-profiles, home-routes, release-setup and focused Go service, host, publishing and HTTP tests passed.

## Poster output and portable copies · 04.05, 04.39 and 10.13

Verified both themes with the editable Coastal Forms starter on desktop and a 390 × 844 touch viewport. The compact export dialog retains access to advanced formats and watermark controls. Read back the PDF page count, half-scale PNG dimensions and the editable layers in the .verso archive. Confirmation is required for the sharing route. A copy is saved locally with eligible dependencies, without sending to anyone. Cancel and Escape preserve source pages. The test uses the browser download adapter. Phone hardware is pending. Vite, server, typecheck and poster-output passed. Updated drag and geometry tests use the mobile crop sheet and rekeyed .verso copies. Geometry, drag-preview, viewport-rulers and folders passed.

## Workspace members and invitations · 09.03–04 and 09.15

Compared both themes and verified a disposable directory and two isolated installations. Covered role restrictions, invalid and pending invitations, cancellation, permission changes, stable IDs, unique workspace names and save failure isolation. No messages were sent to external recipients. Type, build, organisations and local-spaces checks passed.

## Text tools and colour sampling · 04.03 and 04.09–12

Compared Coastal Forms in both themes. Verified editable text and undo, filters and font library, shadow settings, on-canvas colour sampling with preview and cancel, single-step colour commit and undo, entrance timing, easing, exit and animated pixels at 30 fps. The font library and animation player retain detailed dialogs. Type, build, canvas-type and fonts checks passed.

## Publishing studio · 07.13

Verified single-page composition and channel previews in both themes, drag and keyboard panel resizing, copy and export bytes, responsive widths, named review, a future local reminder, stale-source handling and source preservation. Automated confirmation uses intercepted writes. No live publication. The preview uses real uncropped media and does not imply carousel delivery. Extracted queue, channel, layout and variant controls from Planner. Build and type, publish-studio, planner-preview, planner, delivery-approval, release-setup, delivery-evidence, social-profiles, preview-delivery, caption-workflow and brief-rehearsal checks passed.

## Plan administration · 09.19–20

Verified both themes on a disposable account service with accounts --admin-only. Checked denial to non-admins in both UI and API, draft cancellation, preserving the draft when returning from confirmation, explicit authority, versioned changes, audit actor and diff, and 320 px layout. Vite build and typecheck passed. No real subscriber or billing changes.

## Narration and voice installation · 06.11 and 06.13

Verified the UI against both themes. Fixed registration after short and resumed installations, script pickup and voice credits. Test with bash packaging/checks/acceptance.sh voice-install on POSIX with Go and FFmpeg including Flite. This optional suite exercises real Go installation handlers using a disposable local fixture, stop, invalid digest, retry, persisted registration, consent, local WAV synthesis, playback and scene placement. Flite is a test voice only. Live catalogue downloads, Piper/Kokoro ONNX inference and voice quality still require independent checks. Type, Vite, Go generation, voices and voice-review also passed.

## Arrange and multiple selection · 04.08

Compared both themes on Coastal Forms. Verified Ctrl/Cmd toggle and Ctrl+Shift ranges on canvas and in Layers, six alignments relative to the page and to a selection, both distribution axes, grouped edits, movement, locking, deletion, undo and duplicate. Additional evidence uses arrange-multiple. Build, typecheck and canvas-arrange passed.

## Media provider gallery · 08.03

Compared light and dark galleries and checked licence inspection, Escape, focus, retry after partial results, switching to audio, actual image import and digest, offline reuse and bilingual attribution. Selection kept the current project, page and background. The optional bash packaging/checks/acceptance.sh provider-search suite uses the real Go adapters against isolated provider responses. No live service availability or account change is implied. Build, typecheck, sources, generation, unified and Go media checks passed.

## Preview, recovery, view-only mode and offline access · 04.22–23, 04.35–38, 09.10

Compared fourteen references. Preview has an independent page cursor, fitted artwork and collapsible checks. Resizing retains the platform picker and confirms the copy in a dialog. Verified source preservation, page identity, keyboard focus, phone text entry, shortcut search and accessibility. A forced failed save followed by reload, cancel, reload and recovery created an independent copy. Snapshots cover save attempts on previously persisted projects and depend on IndexedDB. View-only projects use read-only controls and the existing rights checks for duplication. Review-only recipients cannot create editable copies. Tested missing-font replacement on a separate copy, rejected saves and exact reattachment. Device offline tests covered isolated guest drafts and controlled Drive responses. No real Drive or external account changes. Vite, typecheck, canvas-dialogs, editor-keyboard, brand-checks, custom-size, glyphs, fonts, canvas-font-copy, home-projects, recover-project, device-drive, device-storage and voice-review checks passed.

## Cross-group regression checks

An initial full frontend run flagged two regressions. Ordinary layer patches lost their reference identity when no links were removed. The provider-search and voice-install toolchain requirements were missing from the optional-suite registry. Fixed both issues. bash scripts/dev-check.sh quick now passes 627 frontend tests and the Go domain checks. Confirmed 442 captures across the 221 verified pairs, with differing application artwork, denser editor chrome and dedicated typography and animation dialogs. Recheck simultaneous audio and subtitles in 06.14.

## Drive, storage and simultaneous playback · 09.05, 09.07–09, 09.21, 06.14

Compared five settings states with both references. Drive folder selection persists per
workspace. The browser fixtures cover a stale selection, update checks, real transfer
history, two versions, cancel, separate copies, disconnect and retention. There is no
live Google account test. Conflict handling deliberately keeps both revisions.
The two-host test covers portable media, including all twelve audio lanes.

Local storage shows usage and, on desktop, workspace location and free space.
An explicit folder change checks the destination, copies eligible assets, verifies
the bytes and switches the catalogue atomically. Retain the device copy for
disconnection and recovery. Private packs, recordings, and the project database
with account data stay in place. The interaction contract specifies moving the
asset folder. Tests cover corruption, cancellation, failed move, cache confirmation,
and source management. The browser uses a disposable filesystem. Native Go host,
sync and adapter checks passed under server and purego.

The subtitle run now observes a non-silent output and caption paint within a
quarter second of the same playhead position in both themes before scrubbing.
TypeScript, Vite, server build, Go vet, isolated device-storage, drive-files,
drive-complete and subtitle-review passed. The production inventory now checks
the actual bytes of both shell fonts, both notices and both welcome images and
rejects any unreviewed output font. Asset, hold and documentation checks passed.

Continue the backup history and restore paths in both themes before integration.
Save verified increments on the review branch. Keep main unchanged until UI completion.

All 26 suites for the historical 55 verified rows passed in the earlier recovery batch,
including two consecutive starter-shelf reruns after fixing lazy image timing.
The coverage script passed with the regenerated local evidence. This is not
a new visual sign-off. On clean machines rebuild the frontend and server,
then recreate missing evidence with this command from the repo root.

```bash
mapfile -t suites < <(awk -F '\t' '$3=="verified" {print $5}' docs/agent/checkpoints/review-03.tsv | sort -u)
STUDIO_RESULTS="$PWD/.local/design/evidence/tests" bash packaging/checks/acceptance.sh "${suites[@]}" &&
python3 scripts/review03-coverage.py
```

The default GTK 4 build compiled but could not launch on this GTK 3 host.
The compatibility build from the a73ee6a tree opened Login and entered Home
through Continue as guest in a disposable virtual display. This predates the
export-only caption switch. For a GTK 3 + WebKit 4.1 desktop use
VERSO_LINUX_GTK=3 bash packaging/build/review-linux.sh ui03-editor
then bin/verso-ui03-editor-gtk3-preview. GTK 4 remains the default.
See the newer GTK 3 export checks above.
J01–J15 stay queued until UI completion and the main integration check pass.

## Historical handoff at 8e8d791 (superseded)

Resume from the **branch tip**, not the previous checkpoint. No new build
was made. The ledger below is unchanged; do not count 06.16/17 as verified.
The latest commit includes an unfinished render/result implementation.
Read this section before the earlier roadmap below.

- Browser video-output passed both themes with actual frame progress, cancel,
  minimise/reopen with stable job ID, background completion, output playback,
  ffprobe and return. Screenshots are local. VideoJob.tsx and videoJob.css
  under frontend/src/features/video are connected through frontend/src/app/App.tsx,
  features/export/export.ts and features/video/encode.ts. Jobs are session-only.
- Go tests for ./internal/adapters/native and ./internal/adapters/host passed.
  The native exporter records an MP4 receipt after successful output. Desktop
  bridge methods TakeVideoReceipt and OpenSavedVideo(id, folder) exist.
- **Known failing test:** frontend/tests/e2e/desktop-video.e2e.mjs:127 times
  out waiting for Selected output.mp4. The desktop UI does NOT yet consume
  the receipt. Add typed wrappers in frontend/src/adapters/files.ts and expose
  via platform.ts. On successful desktop save, obtain the receipt once, verify
  it, and show its actual picker filename/size. Play and Open folder must use
  the opaque receipt ID and false/true respectively, never a caller path.
  No phantom success on missing, moved or replaced files. Keep browser Blob
  playback and mobile sharing separate. Recheck cancellation/error, background
  editing, project/workspace isolation, keyboard focus and result dismissal.
- First rerun desktop-video and video-output plus TypeScript no-emit. The
  previous tsc pass was BEFORE this WIP. Continue 06.15–17 and the full matrix
  only when assigned. No push, merge or deployment without new authorization.

## Start here

1. Check git status/branch and fetch origin once. Preserve any new local edits.
   Resume the branch tip, not the old P1 or P4 base. Read AGENTS.md,
   docs/agent/START.md, docs/architecture.md and the relevant SS8 spec sections.
   The integration index is historical for this branch. Preserve P1–P4 and
   issue #13 corrections, offline data, plan gates, installed identity and EN/FR.
2. On the owner's Linux machine the repo is /home/elcomware/Development/goland/verso.
   Read .local/design/review-03/START-HERE.md, Verso-Local-Codex.md alongside it,
   and .local/design/Verso-UI-03-Interaction-Contract.md. Review 03 supersedes older
   UI directions. Use review-03/screens.json and Reference/frames/ for both themes.
   Original ZIPs, extracted briefs, evidence, seven final packs in .local/assets/,
   profiles and binaries are local resources, not GitHub deliverables. On a fresh
   machine obtain the same private materials from the owner before visual sign-off.
3. Use [the ledger](review-03.tsv) and [branch history](ss8-ui-review-03.md),
   newest entries last. Run python3 scripts/review03-coverage.py locally.
   This checks IDs/reference availability, not app behavior. At handoff:
   226 verified, 0 implemented/partial, 0 existing needing checks, 2 blocked
   or unverified. All 2 nonverified rows still need work. Audit prior evidence
   rather than assuming a count proves fidelity. Goal: 228 real states across
   12 groups, both themes against 456 references, desktop and narrow where
   applicable. No screenshots as UI, fixture-only features or invented data.

## What to continue

Login/Home, 33 shared bilingual poster masters, contextual editing, panel docks,
toolbar controls, media, writing/books, planner handoffs and video have real
implementations of varying completeness. Follow each row's gap notes. Use the
existing shared editor/engine, media catalog, composition and history. Preserve
project IDs, migrations, selections, undo/redo, save/reopen and personal data.
Only .verso and .versopack are native; use standard individual asset formats.
Verso is for creative assembly, not specialist modeling. Do not restart SS8.

**Immediate batch: finish 06.15–17 together.** See frontend/src/app/App.tsx
(download and export dialog), features/video/{VideoOutput,VideoCheck,MissingMedia,
encode,videoSources}, features/export/export.ts, adapters/files.ts under
frontend/src, and internal/adapters/{native,host} for Wails. Output filename,
resolution, fps, cancel/retry and preflight work. Match the reference layout;
finish supported quality/audio/captions and destination options. Preserve rights
and watermark checks, other export formats, encoder fallbacks and error messages.
Add actual frame progress, cancellation and background job identity/status.
On success play the actual result, open the destination folder where supported,
and Done returns to the same project. Don't claim a browser download is on disk
or invent a path. Native output may be written by Go rather than returned as a
Blob. Preserve isolated profiles and avoid arbitrary file access. Verify failures
and cancellation never create false success. 06.18 now checks missing clip/model
keys, requires explicit clip confirmation or exact model hash and rechecks after
restoration. Audio uses separate track recovery. Test mid-render source loss too.

Then close partial video rows and continue across all remaining groups by shared
workflow. Exercise real keyboard/pointer transitions, cancel, history, navigation,
panel moves, contextual inspectors, save and reopen. Review file-picker clarity.
Never use real publishing, paid transactions or live account changes for tests.

## Verification and owner preview

- Use focused tests per batch. Do not rebuild or run all suites after each edit.
  On this machine check systemctl --user is-active verso-ui-dev31 and inspect
  /tmp/isolated31, /tmp/review-dev30 and /tmp/run-dev30 if still present. These
  are temporary local helpers, not dependencies. bash /tmp/isolated31 video-output
  mp4-preflight (one command) runs isolated cases serially; check each result in
  /tmp/dev30-results and per-suite logs (wrapper exit alone is insufficient).
  Alternatively use bash packaging/checks/acceptance.sh with explicit suite names
  against current built frontend/loopback host on disposable data. Use TypeScript
  no-emit and appropriate Go/unit tests. Never test against the owner's profile.
- Latest focused passes: video-output, mp4-preflight, video-relink, model-review,
  model-editor, subtitle-review, video-editor, mixer-review, audio-mix and tsc.
  These ran at their respective increments, not a full suite at HEAD. Check
  desktop-video, timing, clip-edit, captions and audio-mix again when success UI
  changes. Add real output checks with ffprobe and decoded frames/audio. Compare
  screenshots for each ID in both themes under .local/design/evidence/tests/,
  record gaps in the ledger, update the concise checkpoint, commit verified batches.
- After the significant video batch run broader checks per docs/agent/WORKFLOW.md,
  including bash scripts/dev-check.sh quick and affected production acceptance.
  Build committed HEAD via bash packaging/build/review-linux.sh ui03-editor.
  Test a disposable Linux profile first. The last owner preview a521e8f92a33
  predates the video work. Check systemctl --user is-active verso-editor-a521e8f;
  never kill the owner's instance or launch concurrent writers on its profile.
  Launch bin/verso-ui03-editor-preview when safe. Report exact build, checks,
  pending owner review and gaps. Follow the integration gate linked above.
