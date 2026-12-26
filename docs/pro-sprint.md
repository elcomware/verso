# Public edition sprint · 2026-12-26

Turn the seven approved designs into a working Linux and web edition with editable projects, guided creation and reusable images.

These checks extend the [135-story baseline](scrum-audit.md). Product review and engineering checks are separate. Linux x64 is the test package for this sprint.

| Story | Deliverable | State | Acceptance criteria | Evidence and remaining checks |
| --- | --- | --- | --- | --- |
| UX-01 | Design references | Done | Restore seven approved screens and render the 20 supporting views and dialogs before building each feature. | Seven 3200 × 2000 originals and 20 supplemental PNGs inventoried. See design-input.md for the design study. |
| UX-02 | Public landing page | Done | Check the tour, navigation, keyboard access and editable campaign against 01-Landing at 1600 × 1000 and on mobile. | Navigation, keyboard and tour checks passed. The 1600 × 1000 web capture and Linux first launch were compared with the reference. Mobile width passed. |
| UX-03 | Home and templates | Done | Find a template, favourite it, import artwork and save a project. Reopen it after restart and compare with 02-Home and 03-Templates. | A template favourite survived reload. The extracted web server reimported a Linux PNG. A saved campaign and branded copy reappeared after reload. Compared both layouts. |
| UX-04 | Canvas and carousels | Done | Select and move layers, edit text in place, reorder pages, undo changes and export a carousel. Compare with 04-Canvas. | Double-click editing, layer movement, page reordering and undo verified against saved content. Five PNGs, JPEGs and captions match manifest order. The canvas shows real layer state. |
| UX-05 | Motion editor | Review | Trim a clip, edit titles, adjust audio and compare timing, sound and output with the 05-Motion preview. | Verified two seconds of H.264 and Opus, muted video, persistence and playback in Chromium. Check native codecs, imported video trim and timing on target hardware. |
| UX-06 | Reusable brand kits | Review | Apply a logo, colours and type to selected pages. Check the result against 06-Brand-Kit and verify neutral defaults in blank projects. | The kit produced a new five-page design and left all original pages intact. Neutral kit and theme tests passed. Verify selective application in the new kit panel. |
| UX-07 | Planner and reminders | Review | Compare 07-Planner, preview by channel, switch dates and filters, reschedule, cancel and confirm a manual handoff. Require approval before posting. | Planner, reminders, date changes, manual handoff and cancellation passed locally. The demo feed is labelled. No third-party delivery was attempted. |
| UX-08 | Guided creation and packs | Done | Try 10 starters, 8 categories, Infographic and Carousel. Turn steps into editable procedures and workflows. Filter packs by industry and speciality. | All eight groups and twelve entry points worked. Saved all nine diagrams. Tested Education and Admissions filtering, workflow generation and a reordered four-step carousel with owner details. |
| UX-09 | Stock image imports | Review | Search by licence and orientation. Check credit, import an offline copy and handle unavailable providers. Verify credits after reopening. | Live Openverse JPEG import passed. Tested other adapters with fixtures. Confirm attribution after a live round trip per source and verify production keys. |
| UX-10 | Shared subscription access | Blocked | Check Free, Starter and Pro pack access on desktop, web and mobile with one account. Confirm access after downgrade. | One local account worked in two web clients. Starter packs currently share Pro access. Production plan mapping, billing and physical device restoration remain open. |
| UX-11 | Linux and web acceptance | Review | Compare all seven screens at 1600 × 1000 and on small screens. Run the Linux x64 ZIP and web server, then record test results and remaining differences. | All 14 browser suites passed. Extracted Linux desktop saved and exported, closed normally and served a separate web profile. Final visual approval and physical devices remain open. |

## Create New

| Group | Options |
| --- | --- |
| 10 starters | Blank, Genogram, Flowchart, Org Chart, Mind Map, Brainstorming, Kanban, Gantt Chart, Monthly Timeline, SWOT Analysis |
| Additional formats | Infographic, Carousel |
| 8 categories | Popular, Operations & Process, People & Org, IT & Cloud, Risk & Compliance, Clinical & Care, Strategy & Planning, Projects & Ideation |

## Design references

The original artwork uses two generated photo sheets made for this project. The other local photographs are from the existing gallery. Font licence files are distributed with the local fonts. No user branding belongs on a new blank document.

See the [design study](design-input.md) and [image provider tests](online-media.md). Update `proSprint` in [backlog.json](backlog.json), run `python3 packaging/scrum.py` to refresh this report and the workbook, then run `python3 packaging/scrum.py --check`.
