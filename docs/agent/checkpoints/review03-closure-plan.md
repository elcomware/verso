# Review 03 closure plan

**18:57 UTC:** rebuilt exact source 49e53a2 passed 81/81 mapped and adjacent browser suites with 456 current exact-dimension captures for all 228 states. The final [suite](review03-final-regression.tsv) and [pair](review03-final-captures.tsv) manifests verify that result. Native release signoff remains separate. Owner's 18:51 decision mandates the [premium readiness phase](premium-readiness.md) and every screen's [premium register](premium-screen-register.tsv) before J01; do not resume J01 on Review03 completion.

**18:30 UTC, 1 January 2027:** All 228 paired states now have scoped direct visual acceptance (zero OPEN). The final exact targeted replay passed 15 suites and 732 frontend checks. The 20-suite preceding batch also passed. This closes the remaining paired-screen queue, not the separate whole-current-build regression or native-platform sign-off. Retain the historical work order below as the record of the required final full-build gate; see the visual ledger, exact follow-up manifests and premium-reference backlog.

**Goal:** check all 228 approved states in light and dark on a current production build. J01 remains on hold. The integrated ledger identifies scenarios, not visual approvals. [Running checkpoint](review03-visual-recheck.md) · local comparison viewer (`.local/recheck/index.html`, local evidence) · per-theme review queue (`.local/recheck/acceptance.tsv`, local evidence).

## Current checkpoint

As of 14:56 UTC, 136 of the 228 pairs have scoped browser visual acceptance and 92 remain OPEN. All 456 reference-sized app captures and earlier 80 named suites are recorded; new owner rail/text sizing, actual clip rotation/fit, nested local folders, article editor, compact phone text actions and Elements gallery refinements have targeted real-browser and export proof. This is not full visual parity/native sign-off. Treat remaining rows as the queue and keep J01 paused.

## Work in order

- [x] Confirm GitHub main, build the server with production assets, verify served bytes, collect the baseline and map both references for every state.
- [ ] **04 + 06 (57 states):** compare the poster and video chrome first. Check toolbar orientation, order, overflow, focus and collapse; structure and inspector content; rulers, preview, timeline tracks, dock/resize and persisted sizes. Reuse the existing editor shell and commands. Exercise both pointer and keyboard with EN/FR and short/wide viewports.
- [ ] Check each editor tool state, picker, dialog, recording, animation, export and recovery path. Compare matched media, duration, layer and track configurations. Separate fixture differences from UI defects. Verify actual saved output, not only previews.
- [ ] **10–12 (22 states):** phone, laptop and French variants. Check touch targets, sheet bounds, menu access, safe area, long labels, keyboard input, focus return and page fit.
- [ ] **01–03 (66 states):** authentication and workspace, navigation, projects, starters, file and recovery dialogs. Use isolated local profiles and test data.
- [ ] **05, 07–09 (83 states):** writing, publishing, media, packs, brand and settings. Test local flows without sending, buying, modifying real accounts or publishing.
- [ ] Rebuild once from the reconciled branch. Recapture every state on this build. Compare against the approved PNGs; rerun affected interaction, accessibility, responsive and export checks. Review cross-screen consistency before sign-off.

## Owner feedback, 1 January 2027

- All editing workspaces share the same full-height left workspace rail on desktop. The document-specific and film-specific tools may differ, but the shell/navigation patterns must not drift.
- Preview and Export use consistent icon-only header commands with accessible localized labels and tooltips. Keep actual task-specific routing, authorization and saved-output checks.
- Numeric fields use genuine increase/decrease controls, not repeated plus/minus click targets. Owner clarified at 13:54–13:55 that the arrows must be stacked on the same vertical line, increase above decrease, just like the font-size toolbar example. Users can hold a direction to repeat, type an exact value, or use keyboard arrows. Preserve bounds, release/cancel behaviour, focus, touch targets, and real edit/undo. Semantically adding/removing objects is separate.
- Newly inserted text defaults to tight auto-width; existing explicitly authored fixed boxes remain editable and can switch between Auto and Fixed. Side handles reflow rather than scale font; corners proportionally scale.
- At 14:25–14:30 the owner required small one-line caption and audio lanes, thin panel resize marks, separated context tool groups under the common workspace modes, icon/label preference respected and flat navigation tab underlines (no rounded filled tabs). Keep ordinary mutually exclusive edit controls distinct from actual navigation. Wide context rail uses the shared dock; narrow and short windows retain the command ribbon. The separate audio-summary card is removed on wide Video, but Add Audio and actual inspector access remain. Actual manual timeline resizing and twelve-track scrolling must continue working.

- Owner further requested a compact professional inspector, more mature muted audio kinds, recognizable dots in the thin resize mark, directional panel move handle, genuine labelled/icon-only floating dock and four distinct desktop/laptop/tablet/mobile preview icons with Fit independent. Preserve content, data and touch targets.

- Owner 15:01 requests professional temporal editing, no duplicate inspector/timeline commands, mature video and audio waves. The actual timeline uses selected picture vs selected audio, two marks (including I/O and playhead), split, range removal, direct trim/move and source-aware extension. A picture-only removal closes the picture gap without silently retiming independent audio/captions; audio removal affects the selected track only. Wide timeline owns temporal commands, the ribbon owns media intake, and the inspector owns precise source settings. Audio undo/redo are session-scoped, restoring stored source/mix snapshots without overwriting library originals. Overhanging audio is visibly identified; its real right-hand trim handle only appears when the film includes the actual end. No claims of ripple-all, full frame-granular subsecond picture cuts, master DSP or unlimited source extension: current scene model retains its 1–15 second bounds and source limits. Keep these limitations explicit and make further timeline-engine changes only with cross-format/persistence/export proof.

- Genuine master gain now attenuates the full mix before final clipping, with the exact same native PCM and browser encode path, and live preview/Publish output. Selected clip gain uses the same stored source control. RMS Normalize and 80 Hz low-cut create derived full-duration WAVs through the existing atomic audio edit transaction, keep original in local My audio, preserve permissions/timing/gain and use the same source for preview and export. No general denoise, LUFS loudness, live EQ or speech-ducking claims are made.

## Repeat for each state

1. Open both pairs at reference dimensions. Record the specific differences in the queue, including any wrong scenario or fixture. Check layout, hierarchy, typography, icons, palette, clipping and control positions.
2. Reproduce the defect in the mapped acceptance scenario. Add a failing assertion where measurable. Fix the shared component or feature without rewriting working engines.
3. Rebuild, launch with disposable data and verify asset hashes. Rerun the scenario and adjacent consumers; attach capture paths and test results. Compare both themes again and note unresolved items.
4. Only accept a pair after direct inspection and interaction checks. Invalidate affected decisions when a shared component changes. Run the coverage check and quick checks; commit verified increments. No aggregate score or automated pass closes an unreviewed pair.
