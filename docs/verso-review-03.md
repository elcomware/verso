# Verso · Private screen review 03

28 December 2026 · After the R6 owner test

The review is a 47-page bookmarked PDF. R6 remains the test distribution. Its SHA-256 is `c09dd1461da415ff8016cfe3a8b61baf8d74104413d454bc5e024f27b32a843f`. The review used disposable local profiles. No client workspace or private Elcomware assets were added to the examples.

## Screen guide

| Pages | What to inspect |
| --- | --- |
| 2–11 | Seven gallery filters, a French category selection, compact navigation and phone and tablet layouts |
| 12–20 | Pages and Layout, the splitter at both limits, front and back matter, a 200-page book, cover artwork, barcode and book proof |
| 21–29 | Approved material, English and French clause checks, context, revision and review |
| 30–37 | Carousel, infographics, nine diagrams and three editable local MP4 sources in the Linux editor |
| 38–47 | Write, Design, platform previews, Home, Planner, My projects, a wide screen and device diagnostics |

## Verification

The registered acceptance list contains 139 browser suites. All passed across the integration pass and targeted reruns. The initial run covered 138 suites and used a pre-navigation frontend for the public landing test. The updated landing links and keyboard shortcuts passed against the rebuilt application. Diagnostics joined the registered list and passed offline in both languages. An extra manual runner label named settings was invalid. The real preferences suite, workspace-fit Settings checks and diagnostics checks passed.

The final navigation pass exercised 469 workspace layouts and 200 wizard layouts. The editor pass checked 23 sizes each for canvas, video, articles and books. The gallery filter suite tested every category and reset in both languages at widths from 320 to 2560 pixels. Book menus were pointer-tested with conventional scrollbars at both splitter limits at seven sizes through 3440 pixels. Linux desktop checks used a virtual display. Phone and tablet checks used Chromium emulation.

The artwork test rendered 550 bilingual compositions with zero measured frame collisions. The campaign suite checked 720 PNG exports. The film starter test exercised 42 bilingual scenes. Motion studies opened all three MP4 files, accepted a title edit, saved and reopened. In the separate trimming and export test, 45 frames of Orbit and 36 of Crossing matched the intended source frames. The clip generator is original, silent and local.

All 226 frontend unit tests passed. TypeScript passed with unused local and parameter checks, including a separate compilation of the agent contract. The Go server, Linux PureGo, commercial configuration, race checks and vet passed. The local inventory check covers 15 collections, one sample and 60 source files. Distribution approval remains separate. See [performance](performance.md), [the writing reference](writing-reference.md) and [the wizard board](wizard-sprint.md) for measurements and open work.

## Device diagnostics

The private data directory contains `diagnostics/events.json`. The journal is limited to seven days, 512 events and 64 KiB. The local journal records allowed event codes, times, areas and optional status numbers. It does not store raw exceptions, project names or copy, request URLs, media or account identifiers. A render error offers a recovery view. It cannot guarantee recovery of unsaved work or prevent a process failure.

The native personal profile can inspect or clear the journal under Settings → Preferences. Automatic reports default to off. No endpoint was configured for this review and no real report was sent. Delivery tests used a mock transport. A deployment can provide an approved HTTPS origin with `STUDIO_DIAGNOSTICS_ORIGIN`. A user must explicitly approve the displayed host and choose a daily or weekly interval. The app posts a counts object to `/v1/diagnostics` while running and checks overdue intervals on startup. Only eligible failure counts after consent are included. Switching off reporting cancels the pending delivery. The journal and consent are independent.

## Open evidence

Physical-device performance and the absolute memory and drag budgets remain open. Long French inputs have occasional slow runs. The spelling and grammar checks cover a bounded rule set. Platform previews are approximations. No platform publication, public deployment, paid distribution, private media transfer or AI provider was enabled. The baseline board remains at 94 of 135 done. The separate Verso Agent board is at 20 of 45 done.
