# Social Studio Scrum audit

**26 December 2026 · 1.0.0-alpha.4 · Linux testing**

Engineering has verified **15 of 135 stories** (65 of 575 points). No sprint or release has been signed off. The plan retains all 27 sprints and every original acceptance criterion.

| Snapshot | Backlog | Active | Review | Blocked | Done |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before this audit | 62 | 70 | 3 | 0 | 0 |
| Current | 99 | 13 | 1 | 7 | 15 |

The previous board counted any partial implementation as active, including work that had stopped. It also waited for team confirmation before closing stories. This made the active count grow across several milestones without showing what worked. Paused stories are back in the backlog with their original evidence. Only work being implemented or tested is active. A story closes after an engineering review checks its original criteria against the listed evidence. Sprint reviews, physical device checks, distribution rights and live provider trials remain separate.

## Verified work

| Story | Result | Evidence |
| --- | --- | --- |
| EW-002 | Recounted 89 files, including 16 SVGs with embedded bitmaps and no installable font files. Lockups include no tagline, HARDWARE & SOFTWARE TOOLS and TOOLS FOR WORK. PDF and workbook present. Rights approval remains separate. | docs/elcomware_brand_assets.zip, specification p.3 and workbook EW-002 |
| EW-006 | Fake storage round-tripped both schemas. Invalid writes and reads, stale revisions and infrastructure imports are covered by Go tests. | internal/application/studio_test.go and architecture_test.go |
| EW-024 | Opened five-page PDF and ZIP. Decoded the numbered JPEGs, checked PNG dimensions, manifest sizes, page IDs, captions and alternative text. Compared corresponding artwork. | frontend/tests/carousel.e2e.mjs |
| EW-091 | Checked twelve documented product comparisons and Studiora against the proposed design tests for editing, contrast, resizing and approval. | docs/competitive-research.md |
| EW-093 | Legacy and layered projects survived SQLite and JSON round trips. Verified locales, IDs, rich ranges and ordering, plus failed imports without replacing the project. | frontend/tests/editor-acceptance.e2e.mjs |
| EW-094 | Double click, keyboard and emulated touch. Preserved French copy through accented multiline edits, cancellation after autosave and single-step undo. | frontend/tests/editor-acceptance.e2e.mjs |
| EW-095 | Selected text retained its range through formatting controls. Non-text objects hid text tools. Number-field Enter no longer inserts unwanted line breaks. | frontend/tests/editor-acceptance.e2e.mjs |
| EW-096 | Lomé styled independently, paste stripped markup. Compared reopened PNG to PDF and decoded H.264 first frame with simulated Pro on Linux Chromium. | frontend/tests/editor-acceptance.e2e.mjs |
| EW-097 | Five object kinds passed independent move, resize, duplicate and delete checks, including restored geometry after undo. | frontend/tests/editor-acceptance.e2e.mjs |
| EW-098 | Named layer selection, stacking, hiding, locking and unlocking survived reload. Protected edits were refused. | frontend/tests/editor-acceptance.e2e.mjs |
| EW-103 | Verified Free five-page limit, Pro 6 and 20, refusal at 21, MP4 gate and intact 20-page editable backup on downgrade. Simulated Pro and provider expiry. | frontend/tests/access.e2e.mjs, studio.e2e.mjs and internal/billing/billing_test.go |
| EW-111 | Guest desk has no empty recents. Started blank and from a template and reopened the correct recent project. Plan and default settings are optional. | frontend/tests/desk.e2e.mjs and frontend/tests/carousel.e2e.mjs |
| EW-112 | French starter proof and opened canvas matched pixel for pixel at 1080 × 1350. Browsing other templates left the saved project unchanged. | frontend/tests/desk.e2e.mjs and frontend/tests/carousel.e2e.mjs |
| EW-114 | Delayed save cancelled with original focus intact. Failed write retained the draft. Retry persisted the right revision, project and page after reopen. | frontend/tests/carousel.e2e.mjs |
| EW-116 | Blocked non-loopback requests. Blank guest PNG had one uniform colour over 1080 × 1350 pixels. No brand, URL or watermark was inserted. | frontend/tests/carousel.e2e.mjs |

## Open decisions and blockers

- **EW-008** The mark, palette and two licensed font families ship locally. Record kit approval, minimum sizes and raster limits. Approved kit, font sources and usage rules are required.
- **EW-030** Chromium and a narrow viewport cover some flows. Observe three first-time users with five pages, both input modes and measured tasks. Requires three independent new testers.
- **EW-044** Local font licence files exist. Record distribution decisions for the complete brand, codec and media packs. Requires documented distribution approvals for brand, codec and each pack.
- **EW-049** Chromium has a bilingual smoke test. Compare Firefox and Safari, including software rendering. Safari and Firefox test hosts are outstanding.
- **EW-076** Build wiring and a narrow browser preview leave physical Android and iOS trials outstanding. Requires physical Android and iOS devices.
- **EW-101** monetization.md benchmarks three services. Confirm the offer, payout route and terms before launch.
- **EW-105** No provider sandbox purchase or payout has been verified. Keep checkout disabled until the owner approves launch. Requires a Freemius sandbox product and a supervised checkout.
- **EW-121** Collect rights records for the chosen photographic set before public distribution. Requires distribution clearance for the source media.

## Maintaining the plan

Edit [the decision record](backlog.json) and run `python3 packaging/scrum.py` followed by `python3 packaging/scrum.py --check`. The [workbook](Elcomware-Social-Studio-Backlog.xlsx) keeps the original formulas and separate approval sheets. Review each failed scenario before changing a status. See [testing](alpha-testing.md), [publishing](publishing.md) and [the current handover](HANDOVER.md).

Simulated payment and publishing checks cannot establish a live receipt. Keep real charges and social posts disabled until separately authorised.
