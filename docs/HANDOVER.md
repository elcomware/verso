# Continuation guide · private source after 1.0.0-alpha.10

Work from a fresh checkout of **elcomware/social-studio** on **main**. The repository is private because docs contains the original brand pack. Read this file and the latest build run before changing code. Keep project data and publishing credentials out of Git. Push small tested checkpoints and update this guide as gates change.

## Decisions to preserve

- Build the desktop, web and mobile adapters together. Use Wails 3.2.0 and pure Go with package boundaries. Keep React, TypeScript and local fonts in a single editor. Core packages must stay free of Wails, HTTP and database drivers.
- Render a Social Studio title bar with the same controls on Linux, Windows and macOS. The native window is frameless. The OS handles movement, resizing and file pickers. Browsers and phones retain their own system controls.
- New projects must be neutral. Preserve old Elcomware examples and their logo assets. Keep company logos and URLs out of editable designs unless chosen by the creator. Apply the separate Studio export policy below. Keep content in English and French independently editable.
- Posting requires an explicit per-account decision for that image and copy. Never publish a real post as a verification step without the owner's express authorisation for that destination and content.

## Design, publishing and media · 27 December 2026

Resume on private main. This checkpoint supersedes the earlier editor and test counts. Maintain the hold on distribution. Keep live checkout, social and CMS delivery and public deployment disabled. The board still records 83 of 135 baseline stories done, 24 in review, 19 in backlog and 9 blocked. The Pro sprint has 9 of 11 done and 22 of 33 further checks are complete. These additions do not grant release approval.

- **Appearance and help** — `bacb23c5` starts on System and persists Light or Dark for the device. The video title track has straight ends. Use `StudioHelp` from `7230fa48` and `bef36f66` for concise contextual help. Check keyboard focus, scrolling in short windows and translated copy. Keep the artwork independent of the interface theme.
- **Attribution** — [Export watermarks](export-watermarks.md) at `07eeb669` and `6f2c1321` apply to stills, carousel pages, movies, scheduled images and shared review copies. Free keeps the Studio name and logo by default. The build can let Mini, Max and Ultimate opt out. Personal logo, name and corner defaults belong to a workspace on one device and can be replaced per project. Recreate a scheduled image if the mark changes. Never change a saved approval. See [provider marks](provider-marks.md) at `9a834700` for Google, Drive, Mastodon and the limited Bluesky placement. Check the official kits and permissions before expanding or releasing these uses.
- **Discovery** — `cf06cb94` and `fb13f87a` cover Find media, sector filters, bilingual tags and [selective media downloads](pack-download-implementation.md). Keep image-only tools specific. The 15 editable collections use 13 existing access rules. See the [catalogue review](pack-review.md) and the M28 evidence at `6570c394`. Sunday fellowship shares Summit series access and Business briefing shares Product pulse access. They are editions, with no new product or price. The downloadable sample remains separate from built-in editable packs.
- **AI** — [Provider choices](ai-providers.md) at `8792f3dc` and `4ef772da` include website handoff for Firefly, Leonardo.Ai, Runway and ElevenLabs. Studio copies a prompt only on request and imports a file after review. Provider accounts, allowances and fees stay with the user. Check terms before using a result in a client project. Local ComfyUI and Piper remain optional.
- **Articles** — [CMS handoff](cms-delivery.md) at `bd324b5d`, `5ef3ec3b`, `ba325ea8` and `d0940dcc` includes per-workspace drafts, block ordering, previews, revision approval, copy formats, editable transfers and calendar reminders. WordPress and Ghost requests are local previews. Dispatch and read-back have test transports only. A person still schedules or publishes on the site. `9977746c` refreshes both social scheduling views on reconnect. Verify a changed revision drops out of the review inbox before it can be approved.

**Verification.** All 80 named browser suites passed across these private checkpoints with focused reruns after corrections. `b9fadb84` tests the French campaign and plan controls after switching languages, and checks attribution on a blank Free PNG while preserving the neutral source. Pack proofs covered 90 designs, 142 pages, 360 sampled video frames and 720 campaign PNGs. The 87 frontend unit tests, TypeScript and Vite production build, Go module verification, server vet, race checks, commercial and pure Go tests and Scrum consistency check passed. The main browser bundle still triggers a size warning. See [Linux checks](native.md) at `14814646` for the isolated display, branded exports and accessibility limitations.

**Pending verification.** Check the registered Google web client and Drive consent on real installations. Drive makes separate versioned copies. The opt-in private server handles continuing project sync. Keep customer credentials off the editor and out of Git. Verify provider permissions, asset rights, annual purchase recovery, independent operator trials, hardware and accessibility before closing the related stories or distributing a build.

## Approved extension · 26 December 2026

Continue testing the approved [media picker and AI](media-generation-design.md), [pack previews and selective downloads](media-pack-downloads.md) and [social authorisation and recurring drafts](connected-accounts-design.md). Elcomware funds no AI calls. Keep all original files local by default, preview pack contents before payment and exclude credentials from projects. No live checkout, deployment, posting or new test distribution is authorised. Keep the baseline Scrum totals separate from this extension.

## Current account scope

[Sign-in and licensing](accounts.md) uses three concurrent installation sessions per account. Customers can create personal and organisation workspaces. See [organisation setup and recovery](organisations.md). Review [the isolation migration](https://github.com/elcomware/social-studio/commit/79f75f9fc469eacf62f749a707eb83da496b6f3b) before changing old account databases. Each installation or private preview remains a single trusted user environment. The account host disables project and media transfer unless started with `-project-sync`. [Google sign-in](google-account.md) is optional and has separate Drive consent per installation. No user has been signed into a real provider for these tests. Never assume a manager's personal Drive belongs to the client.

### Resume the current implementation

- Read [the storage map](workspace-storage.md) first. The latest organisation session flow starts at `79f75f9f` and `d10be625`. Email sign-in is available on a configured host. Use `64b0a7dc`, `5056b019` and `909a5ce5` for Google identity and onboarding. A registered Google client, deliberate consent and a private trusted account host are required. Keep guest access. Local SQLite and the private account host are implemented. A public multi-user PostgreSQL application remains future work.
- [Drive copies](DRIVE-API.md) use a verified provider subject and scoped account and workspace IDs. `5ab64327` covers the adapter and bridge and `3628f6be` covers dated folders, retry and non-activating reads. Only an owner can opt a draft into personal backups. Photo transfers in `a5e84f48` preserve file bytes. Check My uploads separately from editable project copies. Originals have their own consent. Keep restricted material local. A new copy on another installation must not overwrite an existing project. The opt-in private project service handles in-place sync and conflict resolution separately.
- [Settings sync](preferences.md) at `c428f473` covers seven fields per member per workspace. The [member review flow](organisations.md) at `d97233f6` is scoped to selected still previews. A removed member loses access on the next checked request. Previously downloaded local copies cannot be withdrawn.
- [Media](local-media.md) at `d28b9ce2` includes original procedural tools and optional user-operated ComfyUI and Piper. Do not fund AI from Elcomware, add a shared key, imply a daily hosted allowance or automatically upload a prompt. [Selective pack files](pack-download-implementation.md) at `fd910c28` and `216fdb66` are separate from the built-in styles. Keep the annual plan matrix, private Elcomware pack and per-file rights gates.
- [Local profiles and recurring dates](social-profiles.md) at `0f98ae36` support several handles and require separate approval for each occurrence. Queues belong to the installation that created them. The multi-image checks for [LinkedIn](linkedin-images.md) (`a928ba49`) and [Instagram](instagram-rehearsal.md) (`6bb41e55`) use isolated fixtures. Don't register them as production senders. Keep OAuth grants, persistent media sets, interruption recovery and provider verification open.
- Use the new operator guides in [English](studio-quickstart.md) and [French](studio-quickstart-fr.md) for EW-089. Preserve the unfilled trial record for an independent first-time operator. No timed human result has been claimed.

## Next phase · annual plans and the private Elcomware pack

Read the [owner requirements](monetization.md) and [M27–M33](pro-sprint.md) before implementing. M27 is in engineering review. The old one-time offer and price comparisons are historical. The existing M24 checkout blocker and M25 device review remain open.

1. Read [owner settings](plan-policy.md) before modifying plan capabilities. M27 now uses the account host for the matrix, annual mappings and revision history. All 40 local browser suites, 34 frontend unit tests, server race tests, commercial tests and vet passed across the implementation checkpoints. The account suite covers a policy change and rollback at five widths. No real purchase, provider delivery or physical device was used. Prices and plan contents still require review.
2. Continue the M28 rights and design review. M29 is in engineering review. Run the artwork and campaigns suites for the six additional compositions and all 15 campaign series (720 PNG proofs). The series use generated geometry, editable sample copy and local fonts with notices in frontend/public/fonts (Inter, DM Sans and Liberation Serif). They contain no photographs, private marks, music or customer data. Existing photographic items still need separate rights review. Keep one Social Studio product. Read [private resources](private-resources.md) before changing legacy rendering. The three private PNGs are now outside client bundles. A server grant is required to render them for older projects. An authorised account can install the six private series from Pack store. Test offline and revocation with the isolated archive fixture.
3. M30–M31 have a private annual [Freemius adapter](freemius-adapter.md) and local fixtures. Use the existing private [dashboard draft mappings](freemius-drafts.json) for the three hidden plans. The unpriced Ultimate sandbox page opened. Both icons can be prepared privately with the merchant artwork script in the adapter guide. Dashboard upload, isolated annual pricing, independent pack products and a full paid sandbox run are pending. Simulated amounts are test data only. Keep live amounts blank. Account linking and independent expiry use provider records. [Sandbox notification handling](sandbox-events.md) passed signed local fixtures. Real delivery and durable offline purchase recovery remain open. Keep private builds free from live checkout. Complete cross-device media and screen checks in M32–M33, then continue through all remaining baseline stories and outstanding review gates.
4. Record evidence one task at a time in `docs/backlog.json`. Regenerate with `python3 packaging/scrum.py` and verify with `python3 packaging/scrum.py --check`. Preserve the distribution hold and local verification below.

## SS3 recovery · 26 December 2026

The previous account checkpoint added per-organisation workspaces and user-controlled Drive copies. See the implementation links above. All 76 named browser suites passed across development checkpoints, with focused reruns for later changes, including the frame fix at `98258e20`. The 77 frontend unit tests, Go module verification, server vet and race checks, commercial server tests and pure Go build tests passed. Browser tests use local services or fixtures. Do not treat these results as live provider, physical phone or distribution approval.

The [Linux test](native.md) at `1c1af590` waited for the editor to paint before interacting with a restored project. It used the production GTK build on a disposable Xvfb display with temporary session profiles. It checked drag, maximise, restore, minimise, reactivation, local saves, separate English and French text, preview, 1080 × 1350 exports and reopening. The test container used its own temporary WebKit environment because the nested system sandbox could not start. The installed application and release settings are unchanged. The accessibility service was unavailable. No VoiceOver or TalkBack result was obtained.

The following recovery entries describe earlier checkpoints. Current status and verification supersede their counts.

**Latest engineering tests.** [Kit versions](kits.md) are local to each profile. The new brand-manager role approves kit snapshots without acquiring scheduling or posting rights. [Video editor contrast](https://github.com/elcomware/social-studio/commit/5a00e8fdf76f4bf0f1aba9dd088b413a6c1bdcd4) passed eight layouts. The [Linux video test](../packaging/linux-video.py) verified 450 frames twice, timed caption boundaries and cleanup on cancellation. [Measurements](performance.md) flag slow startup, high memory use, editing and dragging. Investigate desktop frame transfer cost separately.

All 69 named acceptance suites have a passing run across the SS3 changes, including reruns after correcting clip, layout, sharing and stale-tab tests. These were separate runs on evolving private source. No single final release run or physical phone result is implied. On the integrated frontend, 71 Node tests, the production build, Go module verification, server vet and race tests, commercial server and pure-Go desktop tests passed. No real billing, account linkage or posting occurred.

[59968c41](https://github.com/elcomware/social-studio/commit/59968c41be3803f67f5533b8cee88a13680a077c) passed scheduled approval and receipt tests for LinkedIn organisations and Facebook Pages using in-memory responses. Keep every route disabled. [76f1c503](https://github.com/elcomware/social-studio/commit/76f1c503fe657347f8a7c88cc77fc4bba88b18c7) includes the photo and industry fixes. Keep EW-020 and EW-125 open for native comparison. Continue local approved kit history and the desktop encoder fallback.

[Mobile source 0dcbd3e7](https://github.com/elcomware/social-studio/commit/0dcbd3e703676dbc4b3209b84819d43309ae0c00) passed the Wails phone simulation and native adapter tests. The async share API confirms a request only. Native Linux results and the reusable isolated display runner are in [native.md](native.md). Keep the remaining physical and cross-platform checks open.

SS3 verified private main at `2222eb33`. The newer SS2 checkout contained 53 staged files plus a separate, uncommitted mobile handoff. The earlier checkout at `e9e7da0` is obsolete. Resume from GitHub, where the [workspace checks](https://github.com/elcomware/social-studio/commit/73aeaec10caa76f543f1acd8d01af8ca198a1fb1) and [editor changes](https://github.com/elcomware/social-studio/commit/39cc6f55a2f4a7a0fe0c3f0c09a7bff32579c0ab) are now verified. Preserve existing private files when applying changes. The local recovery copy lacks some of the original private documents.

EW-048 passed in the personal workspace pilot. An operator assigns one role per verified personal account. EW-085 remains in review for physical phone verification. The role test covers owner, editor, reviewer and revoked controls at 360 px, then reviewer layouts from 320 to 1600 px. A disconnected editor also survived a real service and installation restart. Local drafts showed pending status with uploads and scheduling unavailable. After reconnecting, both versions were retained and the old approval was refused.

The annual channel test crashed in the unfinished permission change when a test workspace had no transfer flag. An isolated reproduction without the guard failed at the original nil pointer, then the guarded version passed. Node 24.24.0, offline npm ci, 71 frontend unit tests, the production editor build, go mod verify, Go 1.26.10 server race tests and the affected private Chromium checks passed. Billing and checkout used local fixtures only.

Continue physical sharing checks and the EW-100, EW-113, EW-115 and UX-11 keyboard workflow. Keep the full acceptance runner and physical tests distinct.

## Current private checkpoint

**Distribution hold.** The owner asked to finish the entire Scrum plan before offering further test packages. Do not publish another APK, Linux ZIP, test site or release while this hold applies. The earlier [alpha.10 verification](alpha10-verification.md) is historical. Keep the package version unchanged during this source checkpoint.

Read the [current board](backlog.json), [follow-up checks M16–M33](pro-sprint.md) and [screen review](screen-audit.md). Of 135 baseline stories, 83 passed engineering acceptance, 19 remain in the backlog, 24 require review and 9 are blocked. Keep 9 of 11 public edition checks separate. Review status and acceptance criteria before marking any further item complete. Regenerate the workbook and report with `python3 packaging/scrum.py` and verify with `python3 packaging/scrum.py --check`.

**Desktop video.** The [Linux fallback](desktop-encoder.md) needs a separately installed encoder and supports only silent, constant-rate projects. Keep performance, cross-platform installation and distribution rights in review.

**Guest browser recovery.** From Project options → Offline drafts, select Save and open offline copy while connected. Bookmark the opened page. The browser saves an independent copy on this profile. Anyone sharing the profile can reopen it. Use the portable backup action to bring edits back through Projects. Reconnection never merges the two versions. Account profiles and installed apps keep their existing storage. See the [browser recovery checks](screen-audit.md#browser-drafts) for limitations.

**Portable backup.** Use Export → Portable backup for a private .ewstudio copy including local video and audio. Restore it through Import design. Existing JSON files still work. Checks on a second operating system remain pending.

**Editorial gallery.** The same 24 layouts are available from New design and Templates in Canvas. A two-slide route map can be started together from New design. Selecting a layout inside a project replaces only the active page. Confirm sample figures, dates and vacancies before use. Photographic clearance is pending.

**Latest editor changes.** One New design route, shared photographic and editorial collections, 13 industry packs, eight editable graphic inserts, independent photo crop edges and a directional feather tool. Video has an explicit Text command, eight film choices and separate timed tracks for English and French. The six new background treatments keep the old saved style IDs valid.

**Remaining boundaries.** The [checklist](publishing-readiness.md) names eleven publishing routes. Only a private simulated queue was used. The store distinguishes approved operator offers from plan installations. Keep direct sales disabled until verified customer receipts, restore, refunds, rights and sales-channel review pass. Do not grant rights on a redirect. One account host is still private and project sync does not copy media files referenced by local device IDs.

Keep this repository private. The remote branch contains the original brand archive, specification, design inputs and unresolved photography rights. Check release history and logs before any publication. Retaining a separate reviewed public snapshot is an option only after rights clearance. A private switch cannot recall earlier copies.

The owner reported over 90% Actions usage. While capacity is limited, run the checks locally, retain evidence and push to main with `[skip ci]` after the checks pass. Avoid tags, manual all-platform runs and native packaging markers. Preserve required pull request checks. The old private draft workflow still labels its drafts alpha.7. Refresh the labels before using it again.

Keep one editor. The approved artwork defines the light canvas and dark motion timeline. Both share EditorHead, project state and history. Keep project-level settings in the inspector or ToolDrawer. The retired #advanced link maps to #canvas. The quick-start desktop route enters the same canvas. Brand colours apply to artwork. Workspace and profile edit separate settings, with one editor for every user.

Use the Openverse API directly through the Go media service. Surface per-source selection, original collections and failures. See [online media](online-media.md) for supported combinations. Billing tests use private local fixtures. Do not claim live checkout, shared team storage or live delivery based on these tests.

The optional project platform is a design target. Never infer a publishing account from it. Preserve old files without this field. Keep draft changes outside the saved document until Apply and maintain the shared history across canvas and motion.

Next continue the command audit and native acceptance work under EW-113, EW-115 and UX-11. Track the hardware and commercial gates separately. Follow up on EW-073 native platform previews, EW-085 physical phone acceptance and UX-10 provider entitlements. Keep deployment and checkout private and disabled until explicitly authorised. Run all suites in packaging/acceptance.sh with separate profiles and update the [Scrum workbook](Elcomware-Social-Studio-Backlog.xlsx) from backlog.json.

## Historical private alpha.4 checkpoint

[Application source 180a56c](https://github.com/elcomware/social-studio/tree/180a56c12b871112e803c84450884d6b5efafdcf) passed [run 51894646115](https://github.com/elcomware/social-studio/actions/runs/51894646115). Only the Linux package and verification jobs ran. Both source verification and the native Wails save succeeded. Private draft 498025403 holds Linux test archives. The separate tester ZIP contains the desktop app, loopback server, local account demo, optional examples, licence files, instructions and checksums. Its SHA-256 is recorded in backlog.json. The ZIP uses a local build of the same application revision.

Read [the audit](scrum-audit.md) and [the Linux test record](linux-acceptance.md) first. Of 135 stories, 38 passed engineering acceptance for 160 points. 87 are queued, 9 blocked and one needs review. No sprint has product-owner sign-off. Move only work being undertaken to Active. Update the story evidence and run `python3 packaging/scrum.py` and `python3 packaging/scrum.py --check`. The workbook holds sprint decisions and release checks separately.

The acceptance runner starts clean local profiles. Run `bash packaging/acceptance.sh` with STUDIO_BROWSER set to a Chrome executable after building the server and frontend. The optional workflows suite adds art comparisons, measurements and a branded example check. The editorial and planner tests simulate touch and provider responses. Unknown delivery outcomes must not be retried. A paid provider receipt and live publication remain unverified.

Prioritise EW-113 and EW-115 before starting the next features. Keep the Linux bundle only for this test round. Preserve the other platform adapters. Push a normal commit for source checks, use [linux-alpha] for an explicit Linux checkpoint and reserve the all-platform marker for a future request.

## Historical private alpha.3 checkpoint

The [tested source](https://github.com/elcomware/social-studio/tree/5da139e9d3fbe2d85a0711f5d006092e52dc3d5e) is associated with [run 51888598048](https://github.com/elcomware/social-studio/actions/runs/51888598048). All seven jobs passed. Use test build **15** in the [private drafts](https://github.com/elcomware/social-studio/releases), draft ID 497987235. Build 14 was superseded. No draft was published. Use [alpha testing](alpha-testing.md) for reproduction.

- The [Social Studio identity](studio-identity.md) has its own black and white S, neutral workspace and independent customer palette. The desk separates creation and project management from editing. Existing users open the most recent design and can use the top-left mark to return to the desk.
- Portable kit files support separate heading and body fonts, preview before application and deliberate transfer. Export and reimport were exercised without changing defaults. A simulated save failure kept the editor open.
- Eight original photo layouts join six graphics. Layer controls include crop, replace, zoom and on-canvas word formatting. The layout test checked all 196 combinations of format and language. Photo slots reflow for wide and cover output. Custom positions still need review. The bundled source photos are 621 px square. For high-resolution client work, replace them with approved originals.
- All eight local browser suites passed. Go vet, server race, commercial and pure-Go tests passed. Linux and the loopback web server built locally. Windows x64 and unsigned macOS arm64 cross-builds completed. GitHub packaged the local web server, Linux, Windows, macOS, Android and iOS simulator. Linux launched on the virtual display and saved a project over Wails. The Android test signature verified and both Apple packages passed their build checks. Physical-device and distribution acceptance are open.
- The [account host](accounts.md) and [client bridge](account-host.md) are optional. Separate clients authenticated against one service in local tests. Verified email, isolated projects and queues, one shared Pro grant, device sign-out and revocation use test inboxes and simulated provider data. A production service, provider test purchase and device verification are outstanding. Session storage is a private file pending platform keychain integration.
- The extracted Linux bundle was used to create a separate project and default kit as a guest and under two different test accounts. Switching back restored the original work. All 16 generated photo starter exports matched their preview canvas bytes at 1080 × 1350.
- The roadmap, including packs and hosted sync, remains open. The saved spreadsheet's Active and Review counts describe workflow state.

## Previous private alpha.2 checkpoint

The [source build](https://github.com/elcomware/social-studio/tree/491c863613302b73823cd2d03019fad018643043) has a [dedicated Actions run](https://github.com/elcomware/social-studio/actions/runs/51882847720). Older drafts can have different capabilities under the same alpha version. Identify packages by their source revision. Review [the creator checklist](alpha-testing.md), [kits](kits.md), [sales plan](monetization.md) and [licensing switches](freemius-adapter.md).

The [Scrum audit](scrum-audit.md) now covers 135 stories and 575 points in 27 sprints. See S21–25 for identity, accounts, photo templates, distribution and pack sales. The [visual identity](studio-identity.md) is separate from customer projects. Do not declare the roadmap complete based on local tests.

## Where to continue

The [technical spec](Elcomware-Social-Studio-Specification.pdf), [Scrum workbook](Elcomware-Social-Studio-Backlog.xlsx) and [JSON](backlog.json) describe the full roadmap. A planned story is not evidence of completion.

1. Check [Actions](https://github.com/elcomware/social-studio/actions/workflows/alpha.yml) for the current code revision. Confirm each artifact and save its test evidence separately. Fix failed jobs before declaring native readiness.
2. Repeat the workflows in [native.md](native.md) on the target machines. Verify keyboard close, drag, edges, minimise, restore, quit during queued delivery, restart, offline editing, exports and sharing. Verify the final exported image in both languages. Record unsupported codecs per device.
3. Check [publishing.md](publishing.md). Keep provider tests on local fixtures until authorised accounts exist. Test a single approved image and verify its remote receipt before enabling an account. Add hosted authentication, tenant isolation and a durable always-on deployment before multi-user use.
4. Continue with accessible editing, more background variants, per-site validation, carousel and video publishing. Test account ownership and licence restoration with a sandbox product, then add verified store receipts and independent pack entitlements. Preserve working export and scheduling tests.

## Evidence at alpha.2

- Built the Linux desktop and local web service. Cross-compiled Windows x64 and a macOS Apple Silicon test bundle. Check the linked workflow for remaining platform jobs and attestations. Physical devices still need testing.
- Compared PNG output from two saved legacy projects in Chromium. Both reference files matched. Brand changes, blank canvas, appearance isolation, library import, removal, template reuse, mixed text formatting, geometry, locking and undo passed browser checks. All 84 starter layout checks passed.
- Go billing tests use simulated responses. Verified direct checkout destinations with example IDs and intercepted navigation. Free limits, Pro activation, preserving all six pages after downgrade and refusing dispatch after access loss were tested without any transaction. No seller dashboard changes or live pack delivery.


- Go SQLite and endpoint tests, publishing fixture tests, Wails binding tests, editor build and model tests passed locally.
- Chromium verified edit, save and reload, two-page PDF and ZIP, PNG, JPEG, WebP, editable JSON and silent MP4. A two-destination manual queue and single cancellation passed. The phone viewport passed resize and language changes.
- Desktop control interactions and the pending delivery prompt passed in a simulated host. A simulated host does not establish that each operating system handles window operations correctly.
- No live posts, public deployment, app-store submission or device sign-off. No data sync between installations.

