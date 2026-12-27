# Optional pack files in the private build

The [design brief](media-pack-downloads.md) remains a release checklist. This build enables local preview and installation on the Go host. There is no new commercial checkout or external content download service.

## Try it locally

Open **Pack store**. **Built-in styles** offers 15 collections under 13 plan rules. Search by format or subject in English or French, or choose Education, NGO, Christian or Business. Open a collection to inspect its editable designs and short video preview. Sunday fellowship uses the Summit series grant. Business briefing uses the Product pulse grant. Neither edition is a separate purchase. Pinning a built-in style changes a shelf preference and cannot reclaim bundled bytes.

**Media packs** holds optional original files. Item search includes the collection name, category, tags and format. Matching collections appear alongside the current results. Full-size previews step through the filtered results, including across pages.

1. In **Media packs**, browse all eight **Studio paper** images. Search, page through the collection or open an enlarged preview. Check **View licence & renewal**.
2. Choose an image, add other items or select **Full pack**. **Download later** leaves the originals uninstalled. A small recipe in the app generates a 300 × 375 preview or a selected 1200 × 1500 original on demand. No network or account is needed for these originals.
3. Start the install, pause it, then reopen **My purchases** and select paused files to resume. The app reports file bytes and available space. Database and filesystem overhead are extra.
4. Use an installed image in a post and save it. **Storage** protects pinned files and dependencies. Select an unused file to review removal. Saved artwork remains independent of the original.
5. **Restore purchases** checks the account's annual pack grants without making a purchase or requesting media. Only the host can authorise a new install or use of a restricted original. A grant does not install files on other devices.

## Optional source for local development

Leave both environment settings unset for the default installation. A private test operator may mount a read-only catalogue through an absolute **STUDIO_PACK_DIRECTORY**. Provide the independent Ed25519 public verification key as standard base64 in **STUDIO_PACK_VERIFY_KEY**. Never ship signing material, provider credentials, restricted previews or the private Elcomware collection here.

Each directory named after its pack ID contains these files.

- **manifest.json** uses the exact [paper index fields](../internal/packmedia/paper.json). Optional fields on a collection or item are `category` (up to 80 UTF-8 bytes), `categoryFr` (up to 100 bytes, requires `category`) and `tags` (up to 16 unique, printable strings of up to 48 bytes each). Include these fields in the signed manifest. Existing inventories without them remain valid. Reserve `studio-paper` for the built-in recipe. Choose an existing `pack.` policy rule. Both languages and all five rights approvals are mandatory. The current editor compatibility level is 1. List each item's dependencies by ID in an optional `requires` array, before the dependent in inventory order.
- **manifest.sig** is the raw 64-byte Ed25519 signature over the exact manifest bytes. The manifest digest identifies the release. Reopen the workspace after replacing a release. Retain earlier operator files to restore that version.
- Store each original and its smaller cleared preview in separate files named by their lower-case SHA-256 digests. Both files have the same media type. Every preview is validated before listing the release. The catalogue accepts at most 40 directories, 250 items per release, 384 KiB per preview, 6 MiB per JPEG and 48 MiB per MP4 or WAV. Only content cleared for public preview, delivery, project copies including backups, editing and export is eligible.

The profile owns the SQLite index and `pack-originals` files. The host stages 256 KiB chunks by release and digest. It commits the selection after size, type, digest, dependencies and access checks pass. A changed release has a different staging path. Earlier originals stay under **Storage** and retain their pins. Restoring an earlier signed catalogue re-enables that release subject to current access. Preview or file data never grants access.

## Purchase-only originals

For a separately sold release set `purchaseOnly` to true in the signed catalogue. Configure the matching annual sandbox pack offer with a `release` object containing the exact `id`, integer `version` and `revision`. The revision is the lowercase SHA-256 digest of the original manifest bytes. Preserve that catalogue to support restoration. The service stores these terms with the verified purchase. A plan, a public pack name, an older grant without those terms or another revision cannot unlock the originals. Catalogues intended to be included with plans keep their existing rules.

The device records selected files in its own SQLite index, including items still waiting for their first chunk. After interruption, reopen the same release in the same workspace and resume. Sign in separately on another installation to restore verified access and select what to download there. A refund restricts new use without rewriting existing designs. Real sandbox and physical device validation remain open.

## Evidence and remaining checks

Run `go test -race -tags server ./internal/packmedia` and `bash packaging/acceptance.sh pack-media` after building the frontend and host. The Go tests include a generated temporary signing identity and local artwork. The browser test covers four widths, pause and resume after reload, a saved photo, protected removal and signed-out recovery. The existing `pack-store`, `pack-offers` and `pack-recovery` suites cover the bundled collection and simulated annual flows.

Physical devices, operator content approvals, signed provider delivery, true multi-device restoration, transfer performance on large libraries and playback across target codecs still require verification. MP4 and WAV container signatures are checked on installation, with decoding by the editor when opened. The separate browser-only guest shell has no original downloader. Hosted web storage here belongs to its Go profile. The pilot uses validated public previews on demand and avoids persistent preview caches.
