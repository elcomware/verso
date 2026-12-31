# Review 03 — branch checkpoint history

**Current handoff:** [Resume Review 03](review-03-next.md). Earlier entries describe their own milestones.

Branch ss8/ui-review-03 from 06f3cbd. GitHub branch handoff authorized; no merge or deployment.
The local Review 03 brief replaces older visual direction. First owner checkpoint
is Login and Home; review before wider studio migration. Do not replace real
account capabilities, queue contents or projects with the sample workspace.

- Scoped day/night shell, local art and licensed fonts, real login, local profile,
  guest, help and appearance. Home uses workspace projects and documents, empty
  starter actions and the existing publishing queue. No new project schema.
- Applied 33 shared bilingual poster masters (66 inventory rows). Lazy payloads,
  rendered thumbnails; no private collection. Keep distribution rights review separate.
- Rebuild with `bash packaging/build/review-linux.sh ui03`; launch
  `bin/verso-ui03-preview` (isolated storage). Run the folio, home-releases
  and official acceptance suites on fresh profiles. Local visual evidence under
  `.local/design/evidence/`. Quick checks, bilingual source rendering, Home queue
  and loopback poster copy/reopen tested. Initial narrow French overflow and
  single-poster test assumptions corrected; rerun on the packaged sources.
- Pending: owner visual review, complete state matrix and offline editing/export
  coverage, then B/C contextual controls, movable panels and adjustable toolbar.
  Reference-only interactions are not delivered features.

## First owner build verification

The clean archive build of 98b5906 passed the folio checks in EN/FR,
light/dark, at 1480, 1366, 390, 360 and 320 px, including a real poster copy,
reopen, delete and undo. Home releases and official suites passed; a separate
loopback export of Coastal Forms was 1080 × 1350. The 20-start Home readiness
p95 was 1,381 ms before, 3,066 ms under concurrent load, 1,314 ms on an isolated
rerun (not a paint-only metric). Entry JS fell from 4,775,553 to about 4,498,030
bytes. See local evidence tests/final, comparison and startup03.txt. Native
WebKit exposed a full-height Login control strip, corrected in this follow-up.
Keep the existing owner launcher and issue-13 profile separate. No integration
gate, live Google account, real posting or full studio parity claimed.

### Interaction contract — staged editor checkpoint
Base 7318883. Local branch only. Keep ui03 as the Login/Home preview;
build the independent editor profile with
`bash packaging/build/review-linux.sh ui03-editor`. Run
`python3 scripts/review03-coverage.py` against the supplied ignored contract
and references. [State ledger](review-03.tsv): existing = related engine,
implemented = partial path, blocked = no complete scenario yet (not necessarily
absent), verified = every required transition and visual check, both themes.
No full-state signoff yet. Local captures in .local/design/evidence/tests.

Quick (606 frontend, Go domain), production frontend/server build, window,
public, access, video-first-use, format-chooser, folio, contextual, photo,
canvas, stage-dock, panel-dock, unified, local-spaces and trash passed during
this increment. Two-theme journeys exercise chooser → posters or four Video
filters; two pages → background → Elements drop → panel/toolbar moves → reload
→ cancel/draw → undo/redo → reopen. Each drawing is one editable line with
bounded pen points. Layout preferences are workspace-local, outside history.

Next: prove same-ID photo replacement and cancelled crop in both themes;
finish brush presets and inspector transitions, shared commands, responsive
dock parity, remaining formats, account failure fixtures and screenshot
comparisons. Mockup needs a real safe project/export implementation; no
pretend route. Non-frame checks (dock, history, brush and multiple selection)
are separate from the 228 IDs. No live accounts, posting or integration.

### Native editor review — 6ba56ede5a98
Clean archive built, isolated native Login/Home inspected (native-editor-login.png,
native-editor-home.png) and owner launcher bin/verso-ui03-editor-preview started.
Contextual now proves chair → facade changes only the target image source,
cancelled crop preserves the complete pages and previous undo step, redo/reopen
retain the replacement in both themes. Timeline edit/undo, accounts with local
fixtures and vocabulary passed. Compare chooser against create.html, not the
superseded quicknew frame: thumbnail crops and toolbar still differ. Canvas
chrome, photo dialog and brush controls still differ from reference panels.
Optional all-modules-disabled archive build stops at the existing PlanLocks
feature-boundary error (also imported and excluded at 06f3cbd). Reduced suite
not passed; audit common policy dependencies before enabling reduced builds.

### Draw and format chooser follow-up
04.19: opening Draw preserves selection. Four brush presets, palette/custom
colour, size, opacity, smoothing and optional average stylus pressure feed
the existing editable line, not a baked image. Pressure adjusts one width
per stroke, not variable-width outlines. Stroke inspector opens on selection.
03.24/10.07: shared appearance preference and themed illustrated chooser;
Escape from Video returns to formats even with focus on the header controls.
Quick passed (608 frontend tests and Go domain). Production build, chooser
and contextual scenarios passed in both themes; inspect tests/contextual/
draw, draw-selected and draw-phone captures in local evidence. Actual stylus
hardware untested. The phone sheet covers the bottom of the stage; add a
compact mode. Unrelated stage tabs, Mockup, and full visual parity remain open.

Phone follow-up: the Draw sheet now collapses without leaving drawing mode.
The two-theme 390 × 844 scenario checks full page clearance, preset retention
after expanding, and unchanged stored pages. Selection changes, Inspector
and the creative library also dismiss Draw. Quick passed again (608 + domain),
as did the production TypeScript/Vite build and isolated contextual suite.
Local visual pairs: comparison/draw-{theme}-pair.png and
comparison/create-quicknew-{theme}-pair.png. No full reference signoff.

## Entry and recovery

The two welcome suites now exercise all 21 account views and five responsive
or French variants with controlled host responses and local screenshots in both
themes. Compared the pairs against the supplied frames. 13 states signed off;
the ledger records remaining recovery routes, service limitations and visual
differences. Extra profiles use isolated local spaces; naming a guest keeps the
same project store. No provider requests or deletion of unnamed guest data.
Quick: 608 JS tests and Go domain passed. Production frontend and server built.
Welcome-states, welcome-web (including corrected OTP paste), Google account,
Google settings, installed/web Google, window, folio, local-spaces passed.
Next: account navigation and sign-out guard, then remaining Home flows.

## Navigation and session safety

The desktop rail folds to icons without losing route, names or shortcuts.
Appearance routes to Preferences. A shared sign-out prompt checks permitted
automatic deliveries before the existing save/logout transactions. Cancellation,
failed saves and logout denial retain the session. Signed-in device links still
lead to plan usage and bulk release, not an individual session list.
Verified light/dark rail and sign-out captures. Frontend/server builds, folio,
account-menu, installed-google, web-google, google-settings, preferences and
private-reviews passed. The accounts suite found a fourth-device retry regression:
restored inline Billing login separately from full-screen recovery and reran the
loopback suite including slot release, replacement, isolation and revocation.

## Home project actions

Real visual-project menus expose open, rename, copy, favourites, independent
starters, native backup, details and recoverable trash. Matching clean editor
revisions adopt a rename without resetting undo or selection. Copy and starter
use validated new identities and existing asset/plan checks. The two-theme
home-projects suite verified persisted IDs, unchanged originals, cancel and
restart. Project-library and trash regressions passed; quick passed (608 JS +
Go domain) and frontend/server built. Writing-project mutations, folder targeting
and full history/details are not yet covered by this Home path.

## Trash and recovery

Scoped restore and permanent removal use live thumbnails and explicit confirmation.
Check access, pending deliveries, trash membership and project revisions; only
remove local metadata for acknowledged deletes. Both themes reviewed with
trash-confirm (isolated projects; cancellation, stale edit, queue refusal and
purge). Standard trash and home-projects passed; quick: 608 JS + Go domain.
Existing trash IDs carry no deletion date. Show last edit, not invented expiry.
The owner preview is still 1eef875; rebuild after library changes.

## Project library

Grid/list share scope, selection and eight-row pages. Added folder colours,
unique names, explicit multi-project moves, non-destructive removal, and stale
or damaged metadata protection. The library, home-projects, trash and trash-confirm
suites passed after correcting the French options locator and ambiguous preview
title. Reviewed ten paired captures; scope and visual gaps are in the ledger.
Quick passed including the two new folder-storage tests. Keep imports and Linux
navigation help accessible. Next: local version history, shared project actions.

## Device revision storage

SQLite now archives the old head on successful revision advance, in the same
transaction. Previous saves are bounded to 20 and 32 MiB per project, newest
first; permanent deletion removes the snapshots. Migration adds no fabricated
versions. Read-only local history reuses the history port, owner checks and
revisions.read. Normal Save remains the only write. SQLite/HTTP restart, stale
write, restore, purge, access and ID reuse tested; SQLite, migrations, application,
syncservice, host and accountbridge packages passed. Not a media backup, not a
new cloud sync path; Postgres rehearsal/browser-only drafts do not gain history.

## History and project actions

Both themes: device-history exercised details, copy to a named folder, folder
navigation, independent reusable starter, immutable preview, copy from history,
cancel/restore, retained previous head and concurrent edit refusal after reload.
Shared rights checks, fresh identities and editor refresh; no queue duplication.
Home-projects, project-library, trash, TypeScript, Vite/server, quick (610 JS +
Go domain) passed. Paired references compared; remaining details and other hosts
are in the ledger. Next: unified starters and gallery filters.

## Starter collection and review build

Native 303cc6ab7a79 SHA-256 196ba6f5a397e87e0436d82b4d16daf8f9c813c1acfe05d18d02d196f5458017;
isolated native Login/Home smoke and owner launch. This preview predates this
gallery increment. All 456 reference frames rendered locally; those are targets,
not completed journeys. Starter-shelf and starter-access passed both themes:
gallery/collection, filters with cancel/reset, independent editable copy, locked
preview, compare/return, included starters only. Existing official export,
format-chooser, plan-dialog and plan-routes passed. No live purchase or publication.
Next: confirm file intake and verified pack installation before changing storage.

## File intake

Open file offers recent projects, drop, explicit copy and a platform chooser
with Linux path/hidden-folder hints. Damaged archives support retry, existing
IDs offer a fresh independent copy. General collections are validated before a
licence/scope confirmation, not installed on selection. File-intake, home-projects
and trash passed; tsc and Vite/server passed. Compared pairs for file, duplicate,
fileproblem and pack. Native chooser and pack-store integration still pending.

## Pack store

Discover keeps bundled pinning, purchases and downloads distinct from the
installed catalogue. File intake and Media share a cancellable verified review.
Local updates check identity and revision inside the transaction; rollback and
removal preserve originals. Both themes compared for six more states. TypeScript,
Vite/server, file-intake, creative-packs, pack-store (six sizes) and pack-media
passed, including stale revision rejection and saved-project isolation.
Remaining: usage counts, cover previews, list metrics, compact filters; see ledger.

## Media intake

Tunable offline pattern generation writes sanitised SVG to the shared library.
Standalone image batches are reviewed before storage; duplicate handling, rights,
cancel and matching-original relink tested in both themes. Camera and editor
pickers retain direct insertion. Media-intake, media-library, phone-image,
contextual and creative-packs passed; tsc and Vite/server passed. The nested pack
review test now waits for the inner dialog to close before reading the installed
version. Next: media details, provenance and explicit target selection.

## Media and project handoff

Native preview 071962f02c18 SHA-256 22f380dc0e63f57a65e288de444e4d02b1e9c27c3ac2406f8c0fd30db74e6b5e:
Login/Home Xvfb WebKit captures compared; existing owner session left untouched.
Seven-pack intake passed in disposable storage (38 assets, 17 starters, EN/FR
poster, five motion exports). A first runner read a changed shell script after
the test completed; the full rerun used a fixed script snapshot and exited 0.

Asset inspection, opt-in captions and explicit replacement preserve saved
projects. Choosing a page rechecks its revision and creates one undoable layer.
Both themes compared; media-details, sources (simulated providers), media-library,
media-intake, phone-image, media-preview, tsc and Vite/server passed. Includes
cancel/reopen, save, undo/redo, plan gates, asset replacement and query return.
This increment is newer than the native preview. Next: workspace brand kits.

Brand kits: workspace-scoped versioned entries, staged palette and undoable
application to an existing project. Compared four paired captures. TypeScript,
brand-library, media-details, brand-selection and 360px brand-guards passed
on isolated local data. Pickers distinguish .verso from .versopack; verify
the protected logo against its imported ID, not the source archive ID.
Scoped fonts/photography and inline RGB still need work. Next: Writing.

Writing: web preview keeps the editor mounted. Desktop, tablet, phone,
back/Escape, 360px, local relative media, HTML/Markdown ZIP and editable
.verso tested in both themes. Public packages exclude draft and CMS data.
Compared four pairs. TypeScript, 14 targeted Node tests, writing-review,
articles and article-rich passed locally. Native print not rechecked.

Writing media: staged project/library/upload and voice history/generator
entry. Shared timeline waveform and WAV renderer; inserted clips store only
the chosen range. Paired captures, caret split, undo/redo, 200ms playback
metadata, cancellation, bilingual and rich writing, generation, TypeScript
and 14 audio tests passed. No live provider calls. See ledger for gaps.

New project → Open wizard: brief, local text/photo intake, suggested formats,
reorderable outlines and review use the shared agent and typed editor handoff.
Both themes compared; brief-review, format-chooser, wizard-documents and
TypeScript passed. Cancel wrote nothing; returning retained edits and saving
created one article with the expected media, headings and text. The original
multi-format wizard remains available. Other guided output types need sampling.

Review writing: inspector uses the real workspace lexicon and grammar engine,
12 blocks at a time. EN/light and FR/dark accepted corrections, ignore, caret,
undo/redo, save and reopening passed. Compared screenshots; TypeScript passed.
The first dev dictionary request builds both lexicons; tested after warmup.

Translation review: local versioned approvals, stale-source checks and explicit
save as a separate draft without CMS or publication state. Paired captures
compared; writing-language, writing-flow (200-page navigation), TypeScript and
six translation/grammar tests passed. Development typing p95 was 287 ms over
two frames; remeasure in production. Next: book and caption surfaces.

Books: editable facing pages, cover return with selection/undo, chapter jumps,
range printing preserving original folios, EPUB export (not a native format).
Compared five light/dark pairs. Both EPUBs passed EPUBCheck. Chromium A5
range proofs, book-review, book-layout (33 layouts, 92 printed pages),
article-social, 17 focused tests, native adapter tests and TypeScript passed.
Remaining: cover media picker, docked contents, bleed/font checks and native print.

Caption workspace: per-network versions, layer picker, clipboard, live social
preview and linked planner handoff/cancel passed in both themes; no posts sent.
Rechecked writing-review and caption-workflow, TypeScript and 6 audio tests.
Book checkpoint quick checks passed (614 frontend + Go domain). Native build
flagged the static WAV URL prefix; switched to FileReader without weakening
the audio approval check. Next: native retry and video workspace.

Linux preview a521e8f92a33 built, isolated native Login/Home inspected and
owner preview launched (verso-editor-a521e8f). Does not include video changes.
Video: Add scene chooses insertion point, duration, title and mode without
replacing quick New scene. Both themes tested cancel, invalid duration, insertion
and selection, shared timeline, save and model readback; TypeScript passed.
Compared five pairs. Remaining mode interactions tracked separately in TSV.

Trim: local filmstrip, independent playback, draggable and keyboard cut points,
reset/cancel and one validated edit. Both themes compared. Source and trim
readback passed, plus clip-edit (six viewports and MP4/audio inspection).
TypeScript passed before the final playback cleanup and handle clamp.

Timed captions: isolated composition monitor uses the film clock and draft
cues, with cue selection, scrub/play and no editor seek. Fixed 320px layout.
Paired subtitle-review, TypeScript and captions passed (5 sizes, SRT/VTT,
60 frames each for burned and clean MP4). Docked layout remains outstanding.

Voiceover → Voice studio: Generate / Record / Import use existing track storage;
voice downloads show size and licensing before installation. Both themes compared.
voice-review verified deliberate fake-mic permission, stop/review/discard/insert,
denial and cancel. voices passed using simulated APIs; TypeScript passed. No
live provider, real microphone, voice download or native permission test.

06.05 Mixer: real track meters, waveforms, gain, stereo balance, mute and
preview-only solo. Both themes compared; mixer-review and audio-mix passed
(reopen, backup and decoded channel levels using test FFmpeg fixture).
15 focused unit tests, TypeScript, Drive and projectsync passed. Native
audio-device output and rendering still need owner-platform verification.

06.14 Preview uses the live composition and soundtrack clock, hides guides,
and restores the editor at the scrubbed frame. Both themes compared.
subtitle-review passed caption playback, scrub, Back and Escape; video-editor
passed eight layouts, editing, undo and separate Focus controls.

06.09 GLB/glTF: inspect and render a candidate, choose clip and camera,
then explicitly commit the current scene only. Both themes compared.
model-review passed cancel, malformed input, replace, undo/redo and save;
model-editor passed reload, derived images, poses and narrow layout.
Next: 06.15–18 video export, job controls, results and relink.

06.18 Export checks all clip/model keys before encoding. Locate previews
a candidate; duration-only clip matches require explicit consent, models
require the original digest. Both themes compared. video-relink, model-review,
mp4-preflight and TypeScript passed, including cancel, bad candidates, reload
and playback. Missing audio still uses the existing track-specific recovery.

06.15 partial: MP4 filename validation, resolution and frame-rate overrides
apply only to the output. video-output compared both themes, cancelled and
retried, verified each downloaded H.264 file with ffprobe (540×960, 24 fps,
120 frames), then reopened at original settings. mp4-preflight and tsc passed.
No full rebuild or suite for this increment. Continue via review-03-next.md.

Desktop receipt integration 8768d9b and browser video-output follow-up.
The previous timeout was reproduced before connecting the native bridge.
Both browser themes passed export, playback, background and return tests.
Missing and malformed receipts cannot produce success. Moved-file opening
reports an error. Go native and host tests and TypeScript passed. 06.16–17
are implemented in part. No new visual sign-offs. See review-03-next.md.

06.16–17 follow-up after ede8fb5. First rendered frame supplies a bounded
thumbnail shared by the progress and result panels. Elapsed time and frame
progress supply the estimate after sampling. Result focus defaults to Done.
TypeScript, desktop-video and both themes of video-output passed, including
retained thumbnail, focus, H.264 file checks and playback. The integration
check rejected an unmerged branch and dirty checkout, then passed on clean
integrated main in a disposable repository. Real integration remains pending.

06.15 caption inclusion is scoped to the render and active language. The
subtitle-review scenario toggled the option and checked reset and persisted
project data in both themes. TypeScript and mp4-preflight passed. Native
GTK 3 compatibility preview smoke tested from Login to guest Home. This
does not verify native export or full visual compliance.

Evidence recovery. Ran 26 distinct suites backing the original 55 rows across
the video batches. Starter shelf failed decoding a lazy cover on navigation.
Wait for all loaded images with nonzero dimensions before requiring decode.
Two consecutive reruns passed both themes. The other 25 suites passed.
Coverage script now passes with 228 IDs, 456 frames and earlier evidence
regenerated locally. No additional fidelity claims or J01 executions.

06.15–17 after 4eea915. Export settings include sound and WebCodecs bitrate
targets. Preflight and rendering use the same settings, cleared on reopening.
Device fallback shows the fixed native setting. Desktop bridge exercise
verified silent frames without PCM, permission rechecks and restoration of
stereo audio. TypeScript, mp4-preflight, subtitle-review and desktop-video
passed. Two consecutive video-output runs passed in both themes after fixing
a race when backgrounding the cancellation test. Checked H.264 stream size,
rate and frame count, audio presence, decoded caption pixels during and after
the cue, and playback. Native picker and dialog fidelity remain open.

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
entry also passed. Keep 01.13 partial pending editable server coverage.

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
and account-menu passed. No real delivery. The separate local-spaces scenario
needs its media import and video helper brought up to date.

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

## Backup history and restore · 09.06, 09.13

Compared both themes to the four reference states. The settings flow lists actual
local revisions. Schedules run while Verso is open. The in-app backup folder
holds eligible saved projects as individual .verso archives, separate from Drive.
Manual backups are retained. Only expired automatic copies of the same document
are pruned on a successful automatic save. This is project recovery, excluding
account settings, unused media and private packs. Restore validates the selected
archive, creates new identities and leaves the current revision intact.

TypeScript, production Vite, server build, backup-history and device-history
passed. Downloaded and opened the archive, checked cancellation, refused save
and retry, visual copy identity, book and article recovery as unscheduled drafts,
retention after reload, automatic backup and the phone dialog. All 456 distinct
captures have been reviewed against the paired references. Visual comparison
and interaction checks permit live data, different project art and safer flows.
This is not a pixel identity claim or a physical device test.

## Desktop storage follow-up

The GTK 3 application on a disposable virtual Linux desktop exercised native
Cancel, folder choice, relocation and restart. Verified an external pack and two
images, including a new multi-chunk upload. Renaming the temporary drive simulated
loss. A second restart offered a retry on reconnection and use of the device copy
on a repeated loss. Fixed unavailable-drive guidance and clipped paths, display
scale and language controls. Device storage, design settings, TypeScript, native
and server builds and native volume tests passed. No physical media removal.
