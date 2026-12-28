# Verso private handover

Verify the tip of `ss4/editor-continuation` in the private `elcomware/verso` repository before editing. Keep work on the private branch. Preserve the existing application IDs, local profiles and storage migrations. Confirm owner approval separately before merging, publishing, starting provider tests or enabling sales. Use disposable profiles for tests. Deliver screen reviews as a bookmarked PDF of real screens.

[Open work](open-work.md) is the current list of unresolved checks. Keep [release holds](launch-review.md), [plan policy](plan-policy.md), [edition settings](release-features.md) and [private resource rules](private-resources.md) aligned. Company artwork stays in the private source. Never distribute it with Verso or a customer pack. Retain [reference credits](FROM-STUDIORA.md), licences, provenance and [asset review](asset-review.md).

## Product decisions

- Use the folded V and the Verso name. Home shows the release schedule. My projects contains the library. Templates, Posters, Carousel, Infographic, Diagrams, Video, Articles and Books share New content.
- Write, Design, Video and Publish share one editor. Keep the stages docked on the left or floating on large screens, the outline on the left, and independent inspector tabs on the right. Use both light and dark themes, English and French, and keyboard and touch controls.
- Manage a book in Pages. Only main text has parts, chapters and sections. Front matter uses lowercase Roman folios. Back matter continues the Arabic sequence without chapter nesting. Layout shows the current page’s elements. Cover controls share the top toolbar.
- [Design ideas](design-generator.md) combines editable patterns locally. Posters are single cards. Templates spans all seven formats.
- Keep [Verso Agent](verso-agent.md) independently testable. Default to offline rules. Use the [writing reference](writing-reference.md) for language resources, attribution and benchmarks. Keep private terminology within its workspace.
- Compare [browser measurements](performance.md) on repeat visits. Slow drags, retained memory, broader language checks and physical-device testing remain open. Follow [native verification](native.md) and [upgrade controls](linux-upgrade.md). The alpha.11 APK has a different signing identity from alpha.10. Preserve existing data. Use an isolated device for a first install and require matching certificates for updates.

## Linux owner control

Use the unsigned R7 x86-64 archive for private testing. Preserve R6 as a rollback copy and back up its profile before launching R7. Older editors may reject a page containing the new portrait elements.

| Item | Verified value |
| --- | --- |
| Filename | Verso-1.0.0-alpha.12-Linux-x64-R7.zip |
| Bytes | 42,600,715 |
| SHA-256 | `83eb1db2e27412c984b70cede151c1a850aa7907a5042d0b762352b4d88186cb` |
| Application | `95c4b5d3cf8a3e1baf2d820b61473e87746f0850` |
| Source tree | `37906024440eb5adfcf63de6192955aefcfdb3d5` |
| Packaging | `packaging/owner-linux/pack.py` at the application commit |
| Toolchain | Go 1.26.3, Node 24.24.0 |

### First run

Extract into a fresh directory, close any earlier build and back up the existing test folder. Open a terminal in the extracted Verso directory. Run `sha256sum -c SHA256SUMS`, then `./start-test`. A graphical session, GTK 4 and WebKitGTK 6.0 are required for the native edition. The alternative `./start-test --web` uses a separate local profile and listens on 127.0.0.1 port 7813. The test launcher uses the prior alpha profile for the chosen edition when present. Open only one build at a time on the same profile.

## Device diagnostics

The private data directory contains `diagnostics/events.json`. The journal is limited to seven days, 512 events and 64 KiB. The local journal records allowed event codes, times, areas and optional status numbers. It does not store raw exceptions, project names or copy, request URLs, media or account identifiers. A render error offers a recovery view. It cannot guarantee recovery of unsaved work or prevent a process failure.

The native personal profile can inspect or clear the journal under Settings → Preferences. Automatic reports default to off. No endpoint was configured for this review and no real report was sent. Delivery tests used a mock transport. A deployment can provide an approved HTTPS origin with `STUDIO_DIAGNOSTICS_ORIGIN`. A user must explicitly approve the displayed host and choose a daily or weekly interval. The app posts a counts object to `/v1/diagnostics` while running and checks overdue intervals on startup. Only eligible failure counts after consent are included. Switching off reporting cancels the pending delivery. The journal and consent are independent.

Use a mock transport during development. Leave real reporting disabled and do not configure a destination for testing.
