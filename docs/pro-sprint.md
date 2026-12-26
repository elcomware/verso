# Public edition sprint · 2026-12-26

Deliver one adaptive editor with direct native Home, a web landing page, guided creation, reliable photo imports and four account plans.

These checks extend the [135-story baseline](scrum-audit.md). Product review and engineering checks are separate. Test Android, Linux x64 and web privately.

| Story | Deliverable | State | Acceptance criteria | Evidence and remaining checks |
| --- | --- | --- | --- | --- |
| UX-01 | Design references | Done | Restore seven approved screens and render the 20 supporting views and dialogs before building each feature. | Seven 3200 × 2000 originals and 20 supplemental PNGs inventoried. See design-input.md for the design study. |
| UX-02 | Public landing page | Done | Check the tour, navigation, keyboard access and editable campaign against 01-Landing at 1600 × 1000 and on mobile. | Navigation, keyboard and tour checks passed. The 1600 × 1000 web capture and Linux first launch were compared with the reference. Mobile width passed. |
| UX-03 | Home and templates | Done | Find a tool, template or online image from the same Home. Import a photo or design. Reopen projects after restart. Compare Home and Templates with the references. | Same workspace for guest and account sessions. Checked search, favourites, blank brand defaults, imports, failed saves and reloads. See M16–M26 for subsequent source checks. |
| UX-04 | Canvas and carousels | Done | Use one editor for all entry points, including old bookmarks. Edit text in place, change layers and page order, undo and export. Compare with 04-Canvas. | Retired the second editor. In-place drawers, old links, rich text, Enter in number fields, touch cancellation, imports and carousel output passed. Checked the unpacked Linux app. See M16–M26 for subsequent source checks. |
| UX-05 | Motion editor | Done | Trim a clip, edit titles, adjust audio and compare timing, sound and output with the 05-Motion preview. | Compared the motion workspace with reference 05 and checked video cuts, title timing, cover, sound and exported frames. Device codec support remains a release check. See M16–M26 for subsequent source checks. |
| UX-06 | Reusable brand kits | Done | Apply a logo, colours and type to selected pages. Check the result against 06-Brand-Kit and verify neutral defaults in blank projects. | Reviewed reference 06. Selected pages on an editable copy get the kit. Protected overrides and unselected pages survive. Neutral projects stay independent of workspace identity. |
| UX-07 | Planner and reminders | Done | Compare 07-Planner, preview by channel, switch dates and filters, reschedule, cancel and confirm a manual handoff. Require approval before posting. | Reviewed reference 07. Tested account and status filters, date jump, previews, schedule changes, cancellation, manual handoff and approval checks using local services. No external posts. See M16–M26 for subsequent source checks. |
| UX-08 | Guided creation and packs | Done | Try 10 starters, 8 categories, Infographic and Carousel. Turn steps into editable procedures and workflows. Filter packs by industry and speciality. | All eight groups and twelve entry points worked. Saved all nine diagrams. Tested Education and Admissions filtering, workflow generation and a reordered four-step carousel with owner details. See M16–M26 for subsequent source checks. |
| UX-09 | Stock image imports | Done | Choose one, several or all available APIs. See result counts, origin, licence and failures for each. Verify offline reuse and credits after restart. | Verified individual and combined searches, per-provider reporting, failure controls, credit and licence details. Reused a saved photo after reload with provider access blocked and verified both caption languages. Alpha.9 checked live imports from Openverse, Commons and the Art Institute. Keyed providers need operator credentials. |
| UX-10 | Shared subscription access | Blocked | Restore Free, Mini, Max and Ultimate template and feature access across desktop, web and mobile. Confirm downgrade, cancellation and recovery. | Private preview, account mapping, legacy Pro compatibility, plan gates and local handoff exercised. Live receipt verification, storefront purchase and physical restoration remain blocked. |
| UX-11 | Linux and web acceptance | Review | Compare all seven screens at 1600 × 1000 and on small screens. Run the Linux x64 ZIP and web server, then record test results and remaining differences. | Reviewed all seven 1600 × 1000 screens and small layouts. The extracted Linux app opened Home and its local server served the expected editor. 28 browser suites and 196 artwork cases passed. See alpha10-verification.md for visual differences. Owner approval and physical testing remain. |

## Private Android, Linux and web follow-up

[Screen review and evidence](screen-audit.md) · [Previous alpha.10 record](alpha10-verification.md). Keep new test packages on hold until the full Scrum plan is complete. See the [annual plan and pack requirements](monetization.md) for M27–M33. These checks extend the existing stories without changing baseline points.

| Ref | Task | Baseline stories | State | Acceptance or evidence |
| --- | --- | --- | --- | --- |
| M01 | Layer editing and folders | EW-011, EW-093 | Done | Duplicate, copy and paste between pages. Group, rename, move together, ungroup and undo. |
| M02 | Frame geometry and crop | EW-011, EW-012 | Done | Drag eight handles on rotated text and photos. Crop interactively. Check alignment and export. |
| M03 | Page, type and layer paint | EW-017, EW-113 | Done | Find Backgrounds, use hex colours and apply to text, frame, shape, page or all pages. |
| M04 | Navigation and pages | EW-113, EW-115 | Done | Check back controls and phone actions. Delete from the page strip, confirm, undo, protect last page. |
| M05 | Video tools | EW-031, EW-037, UX-05 | Done | Add a real clip, trim, preview, split, reopen and export. Verify narrow screens. |
| M06 | Shared account projects | EW-051, EW-053, EW-087 | Done | Keep projects private by default. Sign in to multiple clients, sync by choice, handle offline edits and conflicts. |
| M07 | Private test build | EW-076, EW-088, UX-11 | Review | One APK verified for ARMv7 and ARM64, same signing certificate as alpha.9. Confirm in-place update, keyboard, offline reopen and device sharing on the itel P40. |
| M08 | Recover online image results | UX-09 | Done | Imported one real image from each unkeyed source. Added fallbacks, failed-source retry, provider controls and offline choices. Physical mobile networking stays in M07. |
| M09 | Home and plan comparison | UX-01, UX-10 | Done | Open native Home directly and keep the web landing. Compare Free, Mini, Max and Ultimate. Test guest previews, pack gates and downgrade. Live purchases remain in UX-10. |
| M10 | Phone and tablet layouts | EW-113, EW-115, UX-11 | Review | Measured artwork and tool bounds on phone, tablet, landscape, laptop and desktop. Check native rotation, keyboard and playback on physical hardware. |
| M11 | Platform and size | EW-022, EW-051, EW-053 | Done | Pick a platform independently of the dimensions. Tested Templates, Quick Create, Infographics, carousel, video, cancel, undo and a same-size change returned from desktop to a simulated phone through private sync. |
| M12 | Compact desktop shell and responsive panels | EW-092, EW-113 | Done | 42 px native bar. Artwork stays visible during selection. Laptop actions and large desktop cover geometry checked from 1280 to 2560 px. |
| M13 | Layer distribution and exact clip edits | EW-011, EW-032, EW-037 | Done | Verified group movement, equal spacing, split, trim, cover and timed overlays. Inspected MP4 frames and audio. |
| M14 | Workspace appearance and selected pages | EW-118, UX-06 | Done | Separate local studio appearance from export branding. Check neutral defaults and apply a brand to a chosen page subset. |
| M15 | Planner account receipts | EW-085, UX-07 | Done | Checked account filters, reschedule and cancel receipts, stale responses and handoff in a private queue. No live delivery. |
| M16 | One creation path | EW-113, UX-03 | Done | Templates, Carousel, Infographic, Diagrams and Video share New design. A page can be replaced from the same collection without changing neighbouring pages. |
| M17 | Photo tools | EW-014 | Done | Drag from transparent to solid. Independent edges, feather strength, fit, fill, masks, focal point, flips and reset checked in preview and export. |
| M18 | Inspector controls | EW-012, EW-113 | Done | Steppers, direct typing, arrow keys, Shift increments, bounds and Escape checked. Font coverage and overflow diagnostics link to the affected layer. |
| M19 | Editable graphics | EW-011, UX-04 | Done | Eight inserts form editable named groups. Tested 672 format, language, theme and placement combinations, invalid data, save and a single undo. |
| M20 | Video continuity | EW-040, UX-05 | Done | A title tap selects its scene. Explicit Text opens editing. Canvas and Video share the project and undo history. Reopen a saved film directly in Video. |
| M21 | Timed captions | EW-039 | Done | Import, edit, validate and export distinct English and French tracks. Checked 120 decoded MP4 frames and separate SRT and VTT files. |
| M22 | Editorial collections and backgrounds | EW-017–020, EW-099, EW-124 | Done | Eight new layouts and six adjustable designs passed 224 editorial and 192 background proof checks in the browser. Native review is tracked separately. |
| M23 | Industry store | EW-131, UX-08 | Done | Thirteen packs with six items apiece. Checked education, NGO search, offline technology artwork, plan changes, per-profile installation and draft preservation. |
| M24 | Purchase and activation | EW-132–135 | Blocked | No approved sandbox receipt or store product. Test purchase, independent ownership, installation, restoration and refund in order. No live checkout. |
| M25 | Screen review | EW-113, EW-115, UX-11 | Review | Reviewed narrow and wide workspace, canvas and video views. Continue native rendering, accessible focus, real keyboard and hardware checks. |
| M26 | Delivery reconciliation | EW-069 | Done | Verified retry holds, account cooldown and receipt checks against private fixtures. No posts sent. |
| M27 | Owner-managed plan settings | EW-101, EW-103, EW-104 | Review | Edit Free, Mini, Max and Ultimate tools, controls, limits, packs, destinations, posting and schedules without a code change. Validate, preview, publish and roll back policy with audit history. Check server enforcement, role isolation and offline fallback. Account host now stores validated revisions and annual mappings. Private Go fixtures cover owner isolation, preview, stale writes, rollback, offline editing expiry, queue capacity and scheduled revocation. English and French operator settings, subscriber confirmation and history are wired into Account. Two local clients, five viewport widths, refusal of a disabled destination, editor control changes, annual ID mapping and rollback passed in accounts.e2e.mjs. Synced-project limits protect older drafts. See plan-policy.md. Verify final plan contents and pricing separately. Local files and standalone defaults remain available. |
| M28 | Premium backgrounds and industry collections | EW-016, EW-017, EW-020, EW-044, EW-099 | Active | Redesign all 24 backgrounds across six families. Approve distinct editable examples, licensed assets, legibility and exports across aspect ratios. Review the 13 industry packs with real posts, carousels, diagrams and motion examples. The Studio tab adds six original, editable compositions without replacing existing IDs. All 288 browser proofs passed at four ratios, two tones and two languages. Go tests cover legacy policy migration. Campaign series, full pack review and usage rights remain open. |
| M29 | Private Elcomware pack | EW-002, EW-008, EW-044, EW-059, EW-133 | Backlog | Use one shared app. Verify approved Elcomware logos, colours and service templates on authorised accounts only. Check optional install, offline reopening, legacy migration, sign-out, revocation and absence from public bundles, search and APIs. |
| M30 | Annual Freemius checkout by offer | EW-101, EW-102, EW-105, EW-131, EW-135 | Backlog | Each paid plan and separately sold pack maps to its own validated annual offer. Check annual disclosures, correct checkout destination, emailed key handling and closed sales on unapproved channels. No activation from a redirect. |
| M31 | Account activation and expiry | EW-106, EW-107, EW-110, EW-132, EW-133, EW-134 | Backlog | Verify account ownership, product, paid term and environment server-side. Restore plan and individual packs independently. Reconcile renewal, expiry, cancellation, refund and revocation even with duplicate or reordered events. Preserve drafts. |
| M32 | Cross-device projects and media | EW-055, EW-106, EW-110, EW-133 | Backlog | Start a project with imported media on a phone. Resume, edit and export on Linux and web under one account. Test offline conflicts, missing media, interrupted transfer, restore, expiry and account switching with no cross-account leaks. |
| M33 | Screen and purchase journey review | UX-11, EW-105, EW-108, EW-109, EW-110, EW-135 | Backlog | Audit each screen and mode at phone, tablet, laptop and desktop sizes in English and French. Check keyboard and touch, clear pack comparison, activation, restore, plan changes and inaccessible offers. Keep native device, sandbox transaction and channel approvals separate from fixture results. |

## Create New

| Group | Options |
| --- | --- |
| 10 starters | Blank, Genogram, Flowchart, Org Chart, Mind Map, Brainstorming, Kanban, Gantt Chart, Monthly Timeline, SWOT Analysis |
| Additional formats | Infographic, Carousel |
| 8 categories | Popular, Operations & Process, People & Org, IT & Cloud, Risk & Compliance, Clinical & Care, Strategy & Planning, Projects & Ideation |

## Design references

The original artwork uses two generated photo sheets made for this project. The other local photographs are from the existing gallery. Font licence files are distributed with the local fonts. No user branding belongs on a new blank document.

See the [design study](design-input.md) and [image provider tests](online-media.md). Update `proSprint` in [backlog.json](backlog.json), run `python3 packaging/scrum.py` to refresh this report and the workbook, then run `python3 packaging/scrum.py --check`.
