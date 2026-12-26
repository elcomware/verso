# Public edition sprint · 2026-12-26

Turn the seven approved designs into a working Linux and web edition with editable projects, guided creation and reusable images.

These checks extend the [135-story baseline](scrum-audit.md). Product review and engineering checks are separate. Test Android, Linux x64 and web privately.

| Story | Deliverable | State | Acceptance criteria | Evidence and remaining checks |
| --- | --- | --- | --- | --- |
| UX-01 | Design references | Done | Restore seven approved screens and render the 20 supporting views and dialogs before building each feature. | Seven 3200 × 2000 originals and 20 supplemental PNGs inventoried. See design-input.md for the design study. |
| UX-02 | Public landing page | Done | Check the tour, navigation, keyboard access and editable campaign against 01-Landing at 1600 × 1000 and on mobile. | Navigation, keyboard and tour checks passed. The 1600 × 1000 web capture and Linux first launch were compared with the reference. Mobile width passed. |
| UX-03 | Home and templates | Done | Find a tool, template or online image from the same Home. Import a photo or design. Reopen projects after restart. Compare Home and Templates with the references. | Same workspace for guest and account sessions. Checked search, favourites, blank brand defaults, imports, failed saves and reloads. |
| UX-04 | Canvas and carousels | Done | Use one editor for all entry points, including old bookmarks. Edit text in place, change layers and page order, undo and export. Compare with 04-Canvas. | Retired the second editor. In-place drawers, old links, rich text, Enter in number fields, touch cancellation, imports and carousel output passed. Checked the unpacked Linux app. |
| UX-05 | Motion editor | Review | Trim a clip, edit titles, adjust audio and compare timing, sound and output with the 05-Motion preview. | Real silent clip trim, speed, split, persisted timing, relink, narrow playback and MP4 output passed. Separate soundtrack controls tested. Native codecs, source audio and visual review remain open. |
| UX-06 | Reusable brand kits | Review | Apply a logo, colours and type to selected pages. Check the result against 06-Brand-Kit and verify neutral defaults in blank projects. | Saved defaults now apply via Templates, Create, search and Text to carousel. Single-page and whole-design themes, transfer, neutral reset and preserved originals passed. Review selected subsets in Brand kits. |
| UX-07 | Planner and reminders | Review | Compare 07-Planner, preview by channel, switch dates and filters, reschedule, cancel and confirm a manual handoff. Require approval before posting. | Planner, reminders, date changes, manual handoff and cancellation passed locally. The demo feed is labelled. No third-party delivery was attempted. |
| UX-08 | Guided creation and packs | Done | Try 10 starters, 8 categories, Infographic and Carousel. Turn steps into editable procedures and workflows. Filter packs by industry and speciality. | All eight groups and twelve entry points worked. Saved all nine diagrams. Tested Education and Admissions filtering, workflow generation and a reordered four-step carousel with owner details. |
| UX-09 | Stock image imports | Review | Choose one, several or all available APIs. See result counts, origin, licence and failures for each. Verify offline reuse and credits after restart. | Openverse-only live import preserved both captions on reload. Direct Commons and Art Institute were unavailable. Pexels and Pixabay need keys. Tested partial failures with fixtures. |
| UX-10 | Shared subscription access | Blocked | Check Free, Starter and Pro pack access on desktop, web and mobile with one account. Confirm access after downgrade. | Guest isolation, project consent and same-account handoff passed in private fixtures. Live billing, Starter mapping, downgrade and physical restoration remain open. |
| UX-11 | Linux and web acceptance | Review | Compare all seven screens at 1600 × 1000 and on small screens. Run the Linux x64 ZIP and web server, then record test results and remaining differences. | 23 browser suites and 196 layout cases passed across local runs. Checked the packaged Linux files and launched the extracted Wails desktop. Final visual comparison and hardware checks remain. |

## Private Android, Linux and web follow-up

See [alpha.8 startup evidence](alpha8-verification.md) and [alpha.7 feature tests](alpha7-verification.md). Alpha.7 installed on the itel P40 but failed on launch. M07 stays in review pending an on-device update, offline launch and project reopen.

| Ref | Task | Baseline stories | State | Acceptance or evidence |
| --- | --- | --- | --- | --- |
| M01 | Layer editing and folders | EW-011, EW-093 | Done | Duplicate, copy and paste between pages. Group, rename, move together, ungroup and undo. |
| M02 | Frame geometry and crop | EW-011, EW-012 | Done | Drag eight handles on rotated text and photos. Crop interactively. Check alignment and export. |
| M03 | Page, type and layer paint | EW-017, EW-113 | Done | Find Backgrounds, use hex colours and apply to text, frame, shape, page or all pages. |
| M04 | Navigation and pages | EW-113, EW-115 | Done | Check back controls and phone actions. Delete from the page strip, confirm, undo, protect last page. |
| M05 | Video tools | EW-031, EW-037, UX-05 | Done | Add a real clip, trim, preview, split, reopen and export. Verify narrow screens. |
| M06 | Shared account projects | EW-051, EW-053, EW-087 | Done | Keep projects private by default. Sign in to multiple clients, sync by choice, handle offline edits and conflicts. |
| M07 | Private test build | EW-076, EW-088, UX-11 | Review | Verify a signed in-place Android upgrade, private delivery, successful offline launch and reload on the physical phone. Retain the separate browser and Linux checks. |

## Create New

| Group | Options |
| --- | --- |
| 10 starters | Blank, Genogram, Flowchart, Org Chart, Mind Map, Brainstorming, Kanban, Gantt Chart, Monthly Timeline, SWOT Analysis |
| Additional formats | Infographic, Carousel |
| 8 categories | Popular, Operations & Process, People & Org, IT & Cloud, Risk & Compliance, Clinical & Care, Strategy & Planning, Projects & Ideation |

## Design references

The original artwork uses two generated photo sheets made for this project. The other local photographs are from the existing gallery. Font licence files are distributed with the local fonts. No user branding belongs on a new blank document.

See the [design study](design-input.md) and [image provider tests](online-media.md). Update `proSprint` in [backlog.json](backlog.json), run `python3 packaging/scrum.py` to refresh this report and the workbook, then run `python3 packaging/scrum.py --check`.
