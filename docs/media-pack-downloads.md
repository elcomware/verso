# Optional media pack downloads

**Private design proposal · 26 December 2026.** Keep purchases and distribution disabled. Use local fixtures for review.

## Current limits

The [Pack store](../frontend/src/features/packs/PackStore.tsx) previews six design types in each of 13 bundled packs, including individual pages. The [review](pack-review.md) covers 78 designs, 124 pages and 13 additional campaign series. Off-screen previews render lazily, but the app already contains the source assets. **Install** currently saves a local shelf preference. Removing a pack frees no bundled media. The separate [annual offer](../frontend/src/features/packs/PackOffers.tsx) shows terms without a versioned inventory.

Do not expand the [personal background library](../internal/kit/library.go) into a commerce database. It accepts 20 JPEG backgrounds per pack and caps the whole library at 14 MiB. Editable project JSON has a separate 16 MiB limit.

## Proposed catalogue and storage

| Layer | Contents and behaviour |
| --- | --- |
| Base install | Editor, fonts with notices, existing free workflow, a complete starter kit and assets needed by older documents. Keep optional originals outside the installer and offline shell. Measure compressed base size separately against the proposed 45 MB budget. |
| Catalogue | Fetch indexed pages of metadata when the store opens. Give every release a stable pack ID, version, minimum editor version, item IDs, ordered dependencies, sizes, formats, language variants, rights record and preview references. Keep the four configurable plan mappings independent from annual pack grants. |
| Previews | Generate reduced previews from the exact release. Show **View all N items** before payment, with search, filters, zoom, all carousel pages and playable previews for each clip or audio item. Show more detail on demand. Cache public previews by version with a size cap and evict least-recently-viewed entries first. Hide the offer if any item lacks a cleared preview or the release changes during checkout review. |
| Installed assets | After host verification, offer **Download selected**, **Download all** and **Later**. Display transfer bytes and local space needed. Store binary files by digest inside the active account profile, with a SQLite index on native hosts and IndexedDB blobs and metadata for browser-local storage. Deduplicate within the same account and rights boundary. Keep projects and originals local by default. |

A verified signed manifest binds each item to its exact release, byte length and digest. Fetch authorised chunks into temporary storage. Record progress, resume matching versions, validate file type and dimensions, then atomically activate the completed selection. On failure, keep the previous version usable. Show pending, paused, installed and update states. Removing downloads must preserve pinned project dependencies and report the space actually freed.

## Access and acceptance

- **EW-044, M28–M30.** Require clearance for previews, source distribution, edits and finished exports separately. Show renewal price, permitted uses, ownership, refund and update terms in English and French. Keep [private Elcomware assets](private-resources.md) out of the public index. Only authorised users may see their previews.
- **EW-129–134, M31–M32.** Verify account, [annual offer](freemius-adapter.md), payment and eligible release server-side. Restore access across the account's three devices without forcing downloads or repurchase. Ending a plan leaves a separately valid pack intact. A refund withdraws that grant only. Retain existing permitted artwork and pin its version. Never silently replace missing assets or include restricted originals in portable archives.
- **Offline.** Installed bytes alone confer no rights. Current paid editor access lasts up to 15 minutes in memory. Restarting offline cannot refresh it. The private encrypted collection has its own eight-hour maximum. Respect earlier session and grant expiry. Show a reconnect prompt for new paid use and preserve saved work.
- **EW-135, M33.** On each target test every preview against the release inventory, interrupted installs, low storage, damaged chunks, updates, rollback, second-device restore, account changes and refunds. Sandbox evidence and channel approvals remain outstanding. Keep native mobile checkout hidden.

See the [Scrum board](backlog.json) for the full acceptance requirements.
