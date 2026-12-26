# Public edition sprint · 2026-12-26

Turn the seven approved designs into a working Linux and web edition with editable projects, guided creation and reusable images.

These checks extend the [135-story baseline](scrum-audit.md). Product review and engineering checks are separate. Linux x64 is the test package for this sprint.

| Story | Deliverable | State | Acceptance criteria | Evidence and remaining checks |
| --- | --- | --- | --- | --- |
| UX-01 | Design references | Done | Restore seven approved screens and render the 20 supporting views and dialogs before building each feature. | Seven 3200 × 2000 originals and 20 supplemental PNGs inventoried. See design-input.md for the design study. |
| UX-02 | Public landing page | Review | Check the tour, navigation, keyboard access and editable campaign against 01-Landing at 1600 × 1000 and on mobile. | Desktop and mobile navigation, tour scrubbing and round-trip import of 14 designs passed. Visual review remains open. |
| UX-03 | Home and templates | Active | Find a template, favourite it, import artwork and save a project. Reopen it after restart and compare with 02-Home and 03-Templates. | Home, projects, templates and media views are in development. Verify saved state in the packaged app. |
| UX-04 | Canvas and carousels | Active | Select and move layers, edit text in place, reorder pages, undo changes and export a carousel. Compare with 04-Canvas. | CanvasView is implemented. Verify the editing sequence and every exported page in the integrated app. |
| UX-05 | Motion editor | Active | Trim a clip, edit titles, adjust audio and compare timing, sound and output with the 05-Motion preview. | MotionView and timeline controls are present. Export and playback checks remain open. |
| UX-06 | Reusable brand kits | Active | Apply a logo, colours and type to selected pages. Check the result against 06-Brand-Kit and verify neutral defaults in blank projects. | BrandView is present. Verify that changes persist after restart and leave unselected pages intact. |
| UX-07 | Planner and reminders | Review | Compare 07-Planner, preview by channel, switch dates and filters, reschedule, cancel and confirm a manual handoff. Require approval before posting. | Isolated browser checks passed for date views, filtering and reminder actions with simulated data. No live posts sent. |
| UX-08 | Guided creation and packs | Active | Try 10 starters, 8 categories, Infographic and Carousel. Turn steps into editable procedures and workflows. Filter packs by industry and speciality. | Create New and guided layouts are in development. Check the admissions example in design-input.md, including edits, order and saved content. |
| UX-09 | Stock image imports | Review | Search by licence and orientation. Check credit, import an offline copy and handle unavailable providers. Verify credits after reopening. | Go race tests and isolated picker checks passed. Openverse returned a live 1024 × 768 CC BY image. Other providers used fixtures. |
| UX-10 | Shared subscription access | Blocked | Check Free, Starter and Pro pack access on desktop, web and mobile with one account. Confirm access after downgrade. | Starter requires an approved provider plan and entitlement mapping. Live billing and cross-client access remain unverified. |
| UX-11 | Linux and web acceptance | Active | Compare all seven screens at 1600 × 1000 and on small screens. Run the Linux x64 ZIP and web server, then record test results and remaining differences. | Integrated checks, Linux package verification and visual approval remain open. Track each result separately from the previous alpha. |

## Create New

| Group | Options |
| --- | --- |
| 10 starters | Blank, Genogram, Flowchart, Org Chart, Mind Map, Brainstorming, Kanban, Gantt Chart, Monthly Timeline, SWOT Analysis |
| Additional formats | Infographic, Carousel |
| 8 categories | Popular, Operations & Process, People & Org, IT & Cloud, Risk & Compliance, Clinical & Care, Strategy & Planning, Projects & Ideation |

## Design references

The original artwork uses two generated photo sheets made for this project. The other local photographs are from the existing gallery. Font licence files are distributed with the local fonts. No user branding belongs on a new blank document.

See the [design study](design-input.md) and [image provider tests](online-media.md). Update `proSprint` in [backlog.json](backlog.json), run `python3 packaging/scrum.py` to refresh this report and the workbook, then run `python3 packaging/scrum.py --check`.
