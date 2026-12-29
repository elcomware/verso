# Configure access by plan

Use the [plan catalogue](../internal/domain/plans/catalogue.json) to set the default access for a tool, template, object, control or group. The editor and account service read the same file at build time. Keep each `key` stable and unique. Supply the English and French names in `en` and `fr`, a `minimum` of `Free`, `Mini`, `Max` or `Ultimate`, and an optional existing `parent` key. Each parent must also allow access. For a new feature, use its key in the editor and check it in any corresponding host operation.

Use [Verso administrator settings](plan-policy.md) to update an existing hosted policy. Use [features.json](../features.json) to restrict what a particular release can provide. Keep payment routing in the separate [gateway configuration](freemius-adapter.md#subscription-checkout-by-plan).

## Choose the release

1. Set the [module switches](release-features.md). Setting `agent` to `false` excludes the wizard. The independent `ai` switch governs media generation. The offline Agent always uses local rules.
2. Edit entries inside `planAccess`. Keep every key exactly once. The only tier names are `free`, `mini`, `max` and `ultimate`. Include every tier you intend to allow. Lists have no implicit inheritance.
3. Use `"policy"` to follow the catalogue on standalone installations and the current policy on connected accounts. Use an array for an explicit list. An empty array disables use on every tier. The Studio collection sample must keep Free in its list. PNG, manual handoff and editable backups have independent safeguards.
4. Rebuild both the frontend and host. The installed program reads its embedded configuration.

The following example restricts a release. Leave the top-level `agent` switch on and replace only the matching entries inside `planAccess` with these values.

```json
{
  "agent": ["max", "ultimate"],
  "books": ["mini", "max", "ultimate"],
  "tool.graphics": ["free", "max", "ultimate"],
  "pack.Sunday fellowship": ["ultimate"],
  "pack.Business briefing": "policy",
  "export.mp4": ["ultimate"]
}
```

The checked-in build includes the offline Agent on all four tiers. The content wizard also requires the `wizard` permission, which starts at Mini. To exclude code from a distribution, use the corresponding module switch.

## Supported release rules

| Keys | Applies to |
| --- | --- |
| `agent`, `articles`, `books`, `video`, `ai`, `packs` | Editor entry points and workflows. Both writing formats require the articles module. |
| `tool.templates`, `tool.graphics`, `collection.editorial` | Templates, graphic tools and editorial layouts |
| `control.background`, `control.size`, `assets.online` | Backgrounds, resizing and online media |
| `video.captions`, `video.audio` | Caption editing and audio tools |
| `export.jpg`, `export.webp`, `export.zip`, `export.pdf`, `export.mp4` | Export formats. MP4 also requires video access and device support. |
| `pack.<name>` | One of the 15 industry packs or three component packs in the root file. The pack store also requires `packs`. |

## What grants access

- Standalone installations use a verified licence tier or Free. An explicit list replaces the standalone default for that key. Legacy Pro maps to Ultimate. Private unconfigured builds can simulate a tier in the editor. This never changes the verified tier used on the server.
- Hosted accounts use the [Verso administrator policy](plan-policy.md). Release lists impose additional limits. Including a tier cannot override a hosted denial. Select the same tiers on the host when expanding existing hosted rules. Workspace roles, publication permissions and quotas still apply.
- An active annual licence can unlock its specific pack within release limits. Purchase-only originals additionally require the matching signed release ID, version and manifest revision. Checkout navigation, an offer entry and pinning a pack cannot establish ownership.
- Local checks govern bundled tools and assets. Keep private originals outside public bundles and distribute protected assets through authenticated delivery. Keep provider settings, licence keys and customer information outside the build file.

## Verify the build

From the repository root with dependencies installed, run the following commands.

```sh
npm --prefix frontend test
npm --prefix frontend run build
node packaging/build/release.mjs
go test -tags server ./...
go test -tags server,commercial ./...
bash packaging/build/server.sh
```

Packaging compares `frontend/dist/plan-access.json` and `frontend/dist/features.json` with the tracked choices. Use a separate checkout for restrictive profiles. Compare the New content tabs and search results on all four preview tiers. Use a signed-in test account for operations that need verified rights. Billing tests use local fixtures.
