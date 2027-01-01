# Verso UX contract — premium readiness

Bilingual desktop-first creative and publishing workbench for makers, teams and institutions. EN/FR, light/dark/system, locale/time zones, accessible keyboard and pointer/touch. Aim WCAG 2.2 AA; do not claim conformance without testing. Ground behavior in AGENTS.md, docs/architecture.md, docs/specs/SS8-Universal-Creative-Core.md and docs/launch-review.md. Rights, accounts, payment, security and provider capability are backend/port constraints. No public posting, live account changes, purchases, deployments or native installs without authorization.

Visual rationale and runtime ownership: DESIGN.md.

| Capability | current owner | intended verification |
|---|---|---|
| Frame/theme/window | Workspace, WindowControls, EditorTheme, titlebar.css | One titlebar/control instance; actual native actions/guard, distinct browser/mobile; window, output-header-actions, workspace-fit |
| Docks/splitters/structure | StageDock, PanelDock, ProjectOutline, workspaceLayout | Real move/reorder/search/resize, persisted preference, truthful content and Undo; stage-dock/panel-dock/page-groups |
| Numeric fields | Num, StepControl, RepeatStepButton, stepValue | Bounds, repeat, direct entry, keyboard, cancel with coherent Undo; numeric-controls |
| Tabs/inspector | InspectorFold, DocumentInspector and feature-owned tabs | Real tab roles and focus; shared visual styling by meaning; never treat actions as tabs |
| Device preview | PostPreviewDevices and shared profiles | Exactly four viewport modes, no output mutation; article WebPreview converges |
| Selects/forms | Existing labelled native controls and feature-owned validators | Real keyboard behavior, bounds and localized reason; avoid duplicated selectors |
| Modal/feedback | UI.Dialog, useModalFocus, ExitPrompt, scoped notice/useOperation | One visible owner; focus trap, safe Escape, unsaved close guard, accessible status |
| Catalogue/projects | GalleryControls, StarterGallery, Workspace, Media/Pack owners | Actual rights, counted bounded lists, filters, preview/copy |
| Publish | Planner, ChannelCenter, ReleaseDialog, QueueEvidenceInspector, server authority | Immutable reviewed content/target, manual vs automatic vs held vs failed vs expired, actual receipts |
| Portable/Drive/backup | Existing mediaStore, codecs and scoped adapters | Typed bound source, byte checksum, safe duplicate/cancel/conflict and recover-as-new; no silent destructive action |

Every equivalent operation keeps its canonical owner and result. Native treatment is an explicit variant. Resolve unresolved authority/ownership before implementing.

- Create/open/edit: chosen source and working copy. Preserve original asset/revision; draft save is real persistence, portable copy different. Failure reports precise reason and preserves edits; genuine Undo/Redo.
- Search/filter/page: real values from current authority, bounded lists and stable counts; reset/clamp paging, preserve relevant filter/navigation. Distinguish empty/no results, offline and loading. No sensitive account/project secrets in URL state.
- Move/copy/group: stable IDs and authored order; new IDs for copies. No silent reparent, implicit destructive group deletion or hidden export reorder.
- Trash/delete: genuine user-controlled restore and delete, no fabricated auto purge. Explicit irreversible confirmation distinct from Undo.
- Source intake: per-file type/size/rights validation; progress, ready/reject/duplicate skip/cancel with no uncontrolled partial mutation. Genuine file bytes/hash and versioned portable dependencies. True preview/download/pin/installed/paid distinctions.
- Offline/conflict: actual local saved state and selected offline copies, scoped transfers/watch. Missing/stale/denied source not substituted. Overlap/incomplete history preserves both originals through Keep both; full workspace recovery needs new validated copy contract.
- Publish: preview not approval; reminder not receipt; local human confirmation distinct; expired/revoked/failed release cannot silently resend. Old frozen versions unchanged; explicit actual provider scope and fresh approval.
- Native/web/mobile: honest host-specific commands/support, genuine system close vs document exit. Explain unsupported capability; use safe fallback without false claims.
- Performance: source/worker limits, explicit cancellation/recovery, measured progress only, exact output dimensions and preview/export parity. No fake audio levels, waveforms, rights or generation results.

Every premium screen exercises real actions, error/offline/recovery and focus, appropriate devices/themes/EN FR; independently inspect actual saved, reopened and exported bytes when relevant. All testing isolated; never touch real providers, payments or publication.
