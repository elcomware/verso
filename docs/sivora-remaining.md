# Sivora • Remaining acceptance evidence

27 December 2026 · Linux engineering review

**41 of 135 stories remain open.** The board records 20 in Review, 13 in Backlog and 8 Blocked. No status changed. The source still records 94 completed stories and 402 of 575 points.

## R4 update

The [R4 verification](sivora-r4-verification.md) adds simulated restart and withdrawal coverage for EW-071 and EW-075, isolated checkout profile checks for EW-108, EW-109 and EW-135, and French command and small-screen checks for EW-113 and EW-115. Manual delivery stays separate from automated posting. The [new benchmarks](performance.md) retain all the dips below target. Tests against local fixtures leave the live and physical gates open.

## What Linux can establish now

- **EW-073 and EW-115 gained local publishing coverage.** A local open, edit, save, preview and Planner handoff was tested for a LinkedIn caption. The destination control changes only the preview. A saved profile was exercised separately. The new image preview, carousel, video, manuscript handoff and Planner ran in an extracted Linux browser build. Hardware, installed social apps and live posting are separate checks.


- **EW-113 has new command coverage.** The basic ribbon inventory now records outcomes. Contextual controls still need a complete inventory. Selected flows and layout screenshots do not cover every control.
- **EW-041 still misses the idle memory and minimum frame-rate targets.** Keep browser overhead, whole-process memory, preview allocation and minimum drag rate separate. An emulated mobile viewport counts as a browser run.
- **EW-043 gained fault coverage.** A partial second frame write returns ENOSPC. A separate test injects ENOSPC after one PCM block and again during rendering with an actual FFmpeg process. The original destination survives both failures. MP4 and audio scratch files disappear. A retry encodes and decodes three frames. A share callback failure also removes the staged file before retry across ten file types.
- **EW-050 gained an isolated server option after the first Linux build.** The local SQL stand-in passed isolation and failure tests. The new server path still requires a real PostgreSQL run and whole-host measurements.
- No story has sufficient new evidence for closure. Unverified live delivery, purchases, rights and platform decisions remain open.

The fault tests use disposable data and temporary directories. They simulate errors at the writer, source, renderer and handoff boundaries. Kernel-level device exhaustion and failed output sync remain untested. The normal Go adapter suites passed three times. The opt-in group passed twice and again with the race detector.

```sh
go test -count=3 ./internal/adapters/ffmpeg ./internal/adapters/native
STUDIO_FFMPEG_TEST=1 go test -race -run 'ENOSPC|TestVideoFFmpeg|TestVideoAAC|TestDismissedHandoffClearsTemporaryFileAndAllowsRetry' ./internal/adapters/ffmpeg ./internal/adapters/native
```

## How to use this checklist

Each first bullet reproduces its acceptance criterion from `docs/backlog.json`. The other bullets distinguish documented or observed engineering evidence from remaining work. Older Linux runs, browser simulations and provider fixtures are identified as such. A proposed local check is a next step. It does not imply a pass. Short browser test names refer to `frontend/tests/<name>.e2e.mjs`. Keep the board, separate product checklist and release approvals distinct.

## Editor, media, packaging and server

### EW-003 · Build the shared Wails 3.2.0 window shell

S01 · Review · 5 points

- [ ] Use one frameless Elcomware shell on Linux, Windows and macOS. Drag the title bar, minimize, maximize and restore. GitHub Actions builds all six targets.
- **Engineering evidence** — The owner ZIP passed window drag, minimise, maximise, restore, close and restart in Wails on xfwm and Xvfb. See [Linux checks](sivora-verification.md).
- **Still needed** — Current build results for all six targets and interactive Windows and macOS evidence.
- **Next local step** — Compare the recorded xfwm and Xvfb run with an independent physical session. Repeat the same control sequence on Windows and macOS.

### EW-004 · Compare the shared editor on each target

S01 · Backlog · 5 points

- [ ] Render EN and FR at 1080 × 1350 in React and TypeScript. Check text and fallback rendering via shared Go use cases on web, desktop, Android and iOS.
- **Engineering evidence** — The Linux and Chromium runs exported both languages at 1080 × 1350 and checked the edited text after restart. See [Linux checks](sivora-verification.md).
- **Still needed** — Matched web, desktop, Android and iOS evidence with installed and fallback fonts.
- **Next local step** — Save one bilingual portrait fixture and export it with a selected font and again with fallback. Record bounds and image dimensions.

### EW-020 · Review all 24 background options

S04 · Review · 3 points

- [ ] Render 24 options across four ratios and two languages. Inspect 192 proofs for clipping and contrast, then compare selected samples on all targets.
- **Engineering evidence** — The artwork run covers the required 192 full-size PNGs within 576 comparisons. See `docs/pack-review.md` and `artwork`.
- **Still needed** — A complete clipping and contrast review plus comparisons on the other targets.
- **Next local step** — Record pass or defect for each of the 192 proofs. Retain the same sample IDs for device comparison.

### EW-028 · Transfer a complete project between computers

S06 · Review · 5 points

- [ ] Create a portable archive with relative paths and allowed assets. Import offline on another OS, identify restricted fonts, and verify corrupt-file recovery.
- **Engineering evidence** — Portable archives, separate import IDs, integrity checks, font restrictions and offline recovery are implemented. See `portable` and `portable-offline`.
- **Still needed** — An actual offline import and recovery on a second OS.
- **Next local step** — Produce a neutral valid archive, damaged copy and expected font and media list. Recheck rollback and retry against an isolated profile.

### EW-030 · Test still and carousel workflows by target

S06 · Blocked · 5 points

- [ ] Three new users each make a post and five-page set. Check touch and keyboard, phone layouts, light and dark UI, file dimensions and task times.
- **Engineering evidence** — The automated `workflows`, `display-mode` and `android` cases cover portions of the exercise.
- **Still needed** — Three independent first-time users with measured tasks, input and theme coverage.
- **Next local step** — Prepare three blank worksheets for the same brief. Record elapsed time, corrections, input, theme, viewport and exported dimensions separately.

### EW-034 · Deliver the optional FFmpeg adapter

S07 · Review · 5 points

- [ ] Install the matching FFmpeg pack per desktop. Encode 450 frames as a 15-second vertical MP4. Stills remain usable with the encoder absent.
- **Engineering evidence** — The packaged Linux binary completed the native 450-frame 1080 × 1920 fallback after two cancellation checks. See [Linux checks](sivora-verification.md).
- **Still needed** — Verified matching pack installation, applicable distribution clearance and encode checks on every desktop.
- **Next local step** — Repeat the opt-in desktop restart test and the encoder-absent still export using isolated profiles. Record the executable version.

### EW-035 · Compare frames and stress cancellation

S07 · Review · 5 points

- [ ] Check timing, seams and colour on reference frames. Stop a job mid-export, verify scratch cleanup, then restart successfully on both systems.
- **Engineering evidence** — Both native cancellations, clean retry, 450 timestamps and caption transitions passed. The trimmed two-source export matched all 159 downsampled frame references within one source frame. See [Linux checks](sivora-verification.md).
- **Still needed** — Results from the second OS and matched transition, seam and colour comparisons.
- **Next local step** — Save reference frames on either side of each cut, compare colour and timing, and record scratch files before and after cancellation.

### EW-041 · Measure performance by target

S09 · Review · 5 points

- [ ] Record start time, RAM, edit latency, PNG, PDF and video timings by device. Compare against budgets and retest regressions.
- **Engineering evidence** — Bounded previews and incremental painting passed. The two R3 browser layouts used 407 and 390.8 MB idle RSS. The repeated desktop open test peaked at 616.3 MB after a previous 956.5 MB sample. Drag medians reached 60 and 53.1 fps with dips below 50. See [Linux checks](sivora-verification.md).
- **Still needed** — Repeatable per-device results against the same budgets. A faster individual run cannot establish parity.
- **Next local step** — Run `performance-home`, `performance` and `performance-video` for both profiles on an idle host. Report process-tree RSS, cold start, latency, frame rate and all export durations alongside the empty control.

### EW-042 · Package installers and a safe rollback

S09 · Review · 5 points

- [ ] Test Linux AppImage or deb, Windows installer and macOS app. Check signatures, failed upgrade recovery and user data retention per target.
- **Engineering evidence** — Distinct alpha binaries passed a temporary Debian signature check, rejection of a truncated update, unpack, rollback and simulated removal. Revision 4 in French survived both binaries. No machine-wide installation or production signing. See docs/linux-upgrade.md.
- **Still needed** — Different actual releases, release signatures, full installation and recovery on Linux, Windows and macOS.
- **Next local step** — Test a signed build and an interrupted schema migration in a disposable operating system.

### EW-043 · Validate release media on real devices

S09 · Backlog · 5 points

- [ ] Compare A/V sync, poster, captions, muted playback and crop on two phones. Test disk-full, invalid media and missing-encoder recovery.
- **Engineering evidence** — Injected partial writes, ENOSPC, file retention, cleanup and video retry passed. Two physical phones remain outstanding. See [Linux checks](sivora-verification.md).
- **Still needed** — Two phone playback reviews, with A/V, captions, poster, mute and crop evidence. Simulated I/O failures do not prove behaviour on a full device.
- **Next local step** — Prepare a timed reference clip and compare decoded frame and audio markers with the expected cues. Include missing-encoder and corrupted media cases in the same run.

### EW-044 · Review brand, font and media distribution rights

S09 · Blocked · 3 points

- [ ] Record brand approvals, font redistribution terms, exact codec build, notices and decisions for every shipped pack. Exclude unapproved items.
- **Engineering evidence** — Asset and encoder inventories exist in `docs/asset-review.md` and `docs/desktop-encoder.md`. Distribution approval is incomplete.
- **Still needed** — Original permissions, redistribution terms and explicit approvals per asset, font, exact codec build and pack.
- **Next local step** — Compare the built file list with the public allowlist and notices. Flag any unmapped file and exclude uncleared material.

### EW-045 · Approve each desktop shell for offline use

S09 · Review · 3 points

- [ ] Run three campaigns offline in fresh profiles on Linux, Windows and macOS. Repeat all Desktop checks after upgrade. Document issues and the offline guide.
- **Engineering evidence** — Verified the isolated Linux launcher and local restart, editable documents, the bilingual editor, real clips and book ZIP. See [Linux checks](sivora-verification.md).
- **Still needed** — Fresh and post-upgrade runs on physical Linux, Windows and macOS using actual release pairs.
- **Next local step** — Repeat the Linux campaign matrix in three disposable profiles and compare saved revisions before and after upgrade. Update the offline guide with any differences.

### EW-049 · Check browser rendering on supported engines

S10 · Blocked · 3 points

- [ ] Compare EN and FR layouts and software fallback on Chromium, Firefox and Safari. Report blocking font or export differences by browser.
- **Engineering evidence** — Software Chromium passed the EN/FR 1080 × 1350 exports. Intentionally missing Montserrat Bold prevented export. Restoring it and reloading restored output. No current Firefox or Safari parity result. See docs/sivora-engines.md.
- **Still needed** — Supported Safari itself, current matched exports and any unresolved blocking differences.
- **Next local step** — Run the matched Firefox version and Safari with the same fixture. Compare font availability, fallback layout and pixel bounds to R3.

### EW-050 · Stage the Go server on a constrained host

S10 · Review · 3 points

- [ ] Run the server with a PostgreSQL adapter, a durable job queue and private media. Verify restore and record CPU, memory and disk use.
- **Engineering evidence** — The separate post-build staging option keeps manual queues and media in SQLite. Three race runs checked isolation, restart and loss of the project store against an in-memory SQL stand-in. See `docs/postgres-rehearsal.md`.
- **Still needed** — The driver and PostgreSQL binaries were unavailable. The new server path needs a real constrained restore and full resource accounting including database processes and disk.
- **Next local step** — On a prepared local PostgreSQL instance, run the documented staging build and compare project versions, queued reminders and PNG bytes after restoring both stores.

## Publishing, devices and support

### EW-067 · Connect and revoke a scoped identity

S14 · Backlog · 5 points

- [ ] Use approved OAuth flows. Show account and granted scopes, keep credentials server-side and stop queued deliveries when authorisation is revoked.
- **Engineering evidence** — Scoped disconnect, queue holds and grant rechecks exist in `internal/publishing/disconnect_test.go`. Google login is separate from social publishing.
- **Still needed** — Registered provider flows, real consent and scope evidence, server credential custody and remote revocation.
- **Next local step** — Exercise the approved-flow interface against a local fixture for scope reduction, expiry and revocation during queued work. Verify unrelated identities are unaffected.

### EW-071 · Schedule Instagram carousel delivery

S15 · Review · 5 points

- [ ] For an eligible account, validate media, wait for processing, publish on schedule and verify the remote post ID. Remove temporary upload access.
- **Engineering evidence** — The SQLite poll, retry and temporary-access lifecycle is simulated in `internal/publishing/instagram_queue_test.go`. The app offers manual Instagram handoff.
- **Still needed** — A connected live adapter, eligible authorised account, temporary host, timed post, independent remote ID check and access removal.
- **Next local step** — Rehearse a restart between processing and receipt collection. Assert one submission and cleanup after success, timeout and cancellation.

### EW-073 · Test manual profiles on representative devices

S15 · Backlog · 3 points

- [ ] Check TikTok, YouTube, Pinterest, X, Threads and WhatsApp Status files in native previews where available. Mark untested rules and record dates.
- **Engineering evidence** — 12 local interface simulations checked across 72 layouts. All 11 Planner handoffs matched the text, JPEG and description in the local queue. No external action or receiving-app checks. See docs/sivora-verification.md.
- **Still needed** — Dated previews on representative devices for each named service, with unsupported or untested rules clearly marked.
- **Next local step** — Generate six neutral handoff samples. Attach expected crop, dimensions and duration and leave native preview results blank.

### EW-075 · Approve live scheduling per channel

S15 · Backlog · 3 points

- [ ] Record access, owner, cost, account consent and live test evidence per network. Disable unapproved routes. Show manual fallback and a review date.
- **Engineering evidence** — The hold register covers 11 destinations. Manual fallbacks and eligibility checks exist in `docs/launch-review.md` and `internal/publishing/eligibility_test.go`.
- **Still needed** — Named owners, exact scope, consent, cost, live pilot evidence and separate acceptance per network.
- **Next local step** — Re-run the unapproved-route cases and verify each manual fallback. Retain the proposed review date separately from actual assignments.

### EW-076 · Verify the Wails mobile builds on physical devices

S16 · Blocked · 5 points

- [ ] Check launch, memory, offline recovery, playback and native sharing on Android and iOS devices. Compare browser behaviour on the same hardware.
- **Engineering evidence** — An earlier Android launch fault has a loader fix and host tests. `android` uses a simulated bridge. See `docs/alpha8-verification.md`.
- **Still needed** — Physical Android and iOS results and equivalent browser runs on those devices.
- **Next local step** — Check cold start assets, local storage, offline recovery and handoff on the current bridge fixture. Prepare one shared test project for both phones.

### EW-080 · Check accessibility and weak connections

S16 · Backlog · 3 points

- [ ] Verify VoiceOver and TalkBack labels, focus, large text, interrupted playback and resumed sync on named test devices.
- **Engineering evidence** — Tested 16 keyboard layouts, navigation labels, text magnification and copy retention in Chromium. Real TalkBack and VoiceOver remain outstanding. See [Linux checks](sivora-verification.md).
- **Still needed** — Named hardware with VoiceOver and TalkBack, large text, interrupted playback and resumed sync.
- **Next local step** — Use the stage-access script as a rehearsal. Record focus order in VoiceOver and TalkBack on named devices, then try interruption during playback and sync.

### EW-084 · Export a still and hand off to installed apps

S17 · Review · 5 points

- [ ] Create a JPEG or PNG locally and open the native share sheet. Distinguish cancelled, handed off and manually confirmed publication states.
- **Engineering evidence** — Local PNG/JPEG and distinct cancellation, handoff and manual confirmation paths exist in `android` and `internal/adapters/native/adapter_test.go`.
- **Still needed** — Physical Android and iOS share sheets and resulting states.
- **Next local step** — Retest denial, cancellation, no space and retry. Confirm that a successful share request leaves publication unconfirmed.

### EW-086 · Validate mobile video output and fallback

S18 · Review · 5 points

- [ ] Share a previously rendered MP4 offline. Test native encoding or approved worker rendering for edits. Queue or defer gracefully on unsupported devices.
- **Engineering evidence** — The simulated phone covers offline MP4 sharing, a Chromium derivative and original-file fallback. See `android` and `RenderedVideo.tsx`.
- **Still needed** — Native encoder or approved worker evidence and actual offline sharing and playback on devices.
- **Next local step** — Disable the local encoder, verify that edits are deferred or excluded with consent, and compare shared bytes with the saved original.

### EW-087 · Test one campaign across all targets

S18 · Backlog · 5 points

- [ ] Check text, page order, versions, approvals, access, media and receipts across the Go server, Wails desktops and both native phone builds.
- **Engineering evidence** — Local clients exchange edits and relink media in `project_sync_test.go`, `accounts` and `timing`.
- **Still needed** — A single matched campaign on the server, all three Wails desktops and both phones, including approvals and receipts.
- **Next local step** — Create a neutral campaign manifest with expected revision, order, text, media, access and approval state. Compare after conflict and relink in two local profiles.

### EW-088 · Sign mobile packages and rehearse an upgrade

S18 · Backlog · 5 points

- [ ] Use GitHub Actions to test Android and iOS upgrades. Verify signatures, privacy declarations and recovery. Record store review separately.
- **Engineering evidence** — An Android development signature and version-code rehearsal exists. See `docs/alpha9-verification.md` and `.github/workflows/alpha.yml`.
- **Still needed** — Current signed Android and iOS upgrades, privacy declarations, data recovery and separate store review records.
- **Next local step** — Compare package IDs, versions, entitlements and privacy manifests across two candidate builds. Record recovery checks independently of store status.

### EW-089 · Train marketing and document support

S18 · Review · 3 points

- [ ] A new team member completes the reference brief from the guide. Capture time, correction count and unresolved support issues.
- **Engineering evidence** — The English and French reference exercises each produced a five-page PDF with four manual reviews plus an immediate reminder. All ten jobs were cancelled. The human trial remains outstanding. See [Linux checks](sivora-verification.md).
- **Still needed** — An unassisted new marketing user, elapsed time, correction count and unresolved support issues.
- **Next local step** — Have a new team member follow the revised campaign brief without assistance. Record time, corrections and support questions.

### EW-090 · Review launch evidence and next priorities

S18 · Backlog · 3 points

- [ ] Record release decisions by surface and channel, assign monthly rule checks and rerank additional features using adoption and failure data.
- **Engineering evidence** — The register in `docs/launch-review.md` records holds across six surfaces and 11 destinations and a proposed rule check on 26 January 2027.
- **Still needed** — An assigned recurring reviewer, actual release decisions and adoption and failure evidence for reprioritisation.
- **Next local step** — Reconcile the register with current test results. Keep simulated failures separate from actual user adoption and support reports.

## Cross-platform editing, billing and usability

### EW-100 · Test the complete editing workflow

S02B · Review · 3 points

- [ ] Run a keyboard and touch workflow in Chromium, a Wails desktop and a phone. Compare exports, image bounds, focus and edit latency against the baseline.
- **Engineering evidence** — The shared four-stage flow, native bilingual round trip, keyboard interaction, video assembly and book export passed on Linux. See [Linux checks](sivora-verification.md).
- **Still needed** — Physical phone evidence and comparable current focus, image-bound and latency results across all three environments.
- **Next local step** — Run a common bilingual edit and export in Linux GTK and Chromium. Store bounds, focus return and interaction time with each output.

### EW-101 · Approve the four-tier offer and payout route

S19 · Review · 3 points

- [ ] Review Free, Mini, Max and Ultimate feature and pack access, prices, fees, refund terms and a supported payout route in Togo. Keep shared team sales deferred.
- **Engineering evidence** — Four plan previews and a local annual plan matrix exist in `internal/accounts/annual_test.go`. Commercial terms are drafts.
- **Still needed** — Owner-approved access, prices, fees, refund terms and a verified payout route for Togo. Shared team sales stay deferred.
- **Next local step** — Diff the four plan and pack previews against the server matrix in both languages. Flag draft commercial values for review.

### EW-102 · Activate and release a Pro installation

S19 · Blocked · 5 points

- [ ] Validate the product, plan and environment. Restart without consuming another slot. Deactivate and reclaim the slot. Keep keys out of logs.
- **Engineering evidence** — The simulated installation lifecycle covers activation, scope, restart and release in `internal/billing/billing_test.go`.
- **Still needed** — Provider-backed sandbox proof of unchanged slot count after restart and a reclaimed slot after deactivation.
- **Next local step** — Rerun wrong-product, plan and environment tests with synthetic records. Review logs for redaction using only disposable values.

### EW-105 · Test Freemius checkout and recovery

S19 · Blocked · 5 points

- [ ] Test annual Freemius sandbox checkout for Mini, Max and Ultimate in English and French. Verify receipts, quota, rejected payments, refund and expiry. Prevent pilot access in paid builds.
- **Engineering evidence** — The annual plan and checkout gates have local simulation coverage in `internal/billing` and `internal/accounts`.
- **Still needed** — Supervised annual sandbox transactions for three plans in EN and FR, with decline, receipt, quota, refund and expiry evidence.
- **Next local step** — Run the six plan-language combinations against fixtures. Confirm production configurations exclude pilot access and collect no live payment data.

### EW-106 · Use one Studio account for Pro

S20 · Blocked · 5 points

- [ ] Sign in with Google and keep guest work separate. Link one verified annual purchase to one Studio account. Restore access on a second device and clear it on sign-out.
- **Engineering evidence** — Google fixtures, guest isolation and multi-installation access checks exist in `internal/accounts/google_installation_test.go`, `accounts` and `google-account`.
- **Still needed** — One verified annual sandbox purchase linked to a real approved account, restored on a second device and cleared on sign-out.
- **Next local step** — Repeat a two-profile sign-in, restoration, sign-out and stale-tab sequence against the fixture. Compare visible projects and access after each transition.

### EW-107 · Reconcile Freemius subscriptions

S20 · Review · 5 points

- [ ] Verify webhook signatures. Replay duplicate and delayed events. Reconcile renewals, paid-through cancellations and refunds against provider records.
- **Engineering evidence** — The opt-in event handler validates signed payloads and reconciles duplicate, delayed, cancelled and refunded cases in `internal/accounts/events_test.go`.
- **Still needed** — Actual provider sandbox delivery and independent matching provider records.
- **Next local step** — Repeat delayed-event, race, restart and duplicate tests. Compare the final local entitlement and paid-through date with the fixture ledger.

### EW-108 · Restore Pro with StoreKit

S20 · Backlog · 5 points

- [ ] Purchase and restore Pro in the Apple sandbox. Verify transactions on the server. Remove licence entry and direct checkout from App Store builds.
- **Engineering evidence** — The account and entitlement layer exists. No implemented StoreKit purchase path or Apple transaction verifier was found.
- **Still needed** — Native Apple integration, server validation, App Store purchase UI restrictions and sandbox purchase and restore evidence.
- **Next local step** — Define the store transaction-to-entitlement contract and test the App Store build profile for absent licence fields and checkout links.

### EW-109 · Restore Pro through Play Billing

S20 · Backlog · 5 points

- [ ] Purchase and restore with a Play test account. Verify tokens on the server. Test revocation and exclude external checkout prompts from the Play build.
- **Engineering evidence** — The shared entitlement layer exists. No implemented Play Billing client or Play token verifier was found.
- **Still needed** — Play product configuration, native purchase and restore, server token validation and provider revocation evidence.
- **Next local step** — Add a Play-specific build-profile test that excludes external checkout prompts. Define a simulated purchase, restore and revoke sequence for the entitlement layer.

### EW-110 · Verify Pro continuity on every target

S20 · Backlog · 3 points

- [ ] Sign in on Linux, Windows, macOS, web, Android and iOS. Confirm one charge. Test offline recovery, account changes and expiry. Record each build, receipt and decision.
- **Engineering evidence** — Multi-installation, expiry and account fixtures exist in `internal/accounts/devices_test.go`. No verified all-target purchase exists.
- **Still needed** — One charge and independent build, receipt, offline, account-switching and expiry evidence on all six targets.
- **Next local step** — Prepare six result rows linked to one synthetic purchase and exercise account changes and offline expiry in isolated clients.

### EW-113 · Give each editor command one home

S21 · Review · 3 points

- [ ] Keep file actions in the header. Show relevant tools on selection and detailed properties in one inspector. Test every visible action and remove repeated or inert controls.
- **Engineering evidence** — Exercised 50 desktop commands across four stages, compact Inspector access, ribbon folding and scrolling and eight search dispatches. Nested controls remain under review. See [Linux checks](sivora-verification.md).
- **Still needed** — A complete action-by-action inventory across selection types, with observable outcomes and duplicate or inert controls resolved.
- **Next local step** — Extend the command inventory to translated labels and nested tools for text, images, groups, clips and book blocks. Compare disabled and selection-dependent states.

### EW-115 · Check the whole creation path

S21 · Review · 3 points

- [ ] Run first use, edit, preview, export and return with keyboard and touch in both languages. Check focus, narrow screens and custom window controls on each desktop.
- **Engineering evidence** — Verified responsive fit, both themes, project reopen, desktop window controls, EN/FR manual publishing practice and real sample video export. See [Linux checks](sivora-verification.md).
- **Still needed** — Equivalent current bilingual runs and actual window-control checks on Linux, Windows and macOS.
- **Next local step** — Repeat `workflow`, `window`, `workspace-fit` and `editor-fit` with both inputs in EN and FR, then verify physical Linux controls.

## Photo rights and pack sales

### EW-121 · Clear a varied photo collection

S23 · Blocked · 3 points

- [ ] Cover people, places, food, services, products and events. Record origin, permitted edits, distribution and release evidence per asset. Exclude uncleared private files.
- **Engineering evidence** — An inventory exists in `docs/asset-review.md`. It is a starting point for clearance only.
- **Still needed** — Original source, permitted edits, distribution and any necessary releases per image, covering all six subject groups.
- **Next local step** — Audit the public asset manifest by category and approval state. Exclude all unverified items from distributable packs.

### EW-125 · Review a complete photographic campaign

S23 · Review · 5 points

- [ ] Test six briefs in seven sizes and two languages. Review 84 proofs on a phone. Check a still, ordered carousel and video frame for clipping and legibility.
- **Engineering evidence** — `photo-proofs` covers 112 simulated proofs across eight briefs, seven sizes and two languages, plus ordered ZIP and MP4 comparisons.
- **Still needed** — Physical phone inspection of the required proof set, clipping and legibility decisions, and photo clearance.
- **Next local step** — Group the required 84 proofs by brief and size. Pair each with a still, ordered sequence and video frame for a consistent phone review.

### EW-132 · Grant a pack only on verified payment

S25 · Review · 5 points

- [ ] Verify a Freemius sandbox receipt for the account, product and pack version. Reject duplicate claims. A local pack ID or Pro plan alone cannot establish ownership.
- **Engineering evidence** — Local account and pack tests check product, version, manifest, cross-account claims and refunds in `internal/accounts/pack_delivery_test.go`.
- **Still needed** — A verified Freemius sandbox purchase for the exact account, mapped product and released pack version.
- **Next local step** — Replay duplicate and mismatched claims including an unrelated Pro plan. Verify the entitlement remains unchanged until the matching simulated receipt arrives.

### EW-135 · Approve each pack sales channel

S25 · Backlog · 5 points

- [ ] Check receipt, restore and refund on all six targets. Test native store products or keep sales off. Record asset rights, redacted evidence and a decision per channel.
- **Engineering evidence** — Sales remain disabled. Pack-specific purchase and refund fixtures exist. Store-specific purchase and restore paths remain absent.
- **Still needed** — Receipt, restore, refund, rights and explicit sales decisions per target. Native store products require independent evidence before enabling sales.
- **Next local step** — Verify all six build profiles keep unapproved sales hidden. Prepare separate evidence rows for purchase, restoration, refund, rights and approval.
