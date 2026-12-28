# Configure access by plan

Edit [features.json](../features.json) before building Verso. The checked-in configuration keeps the offline Agent available on Free, Mini, Max and Ultimate and preserves the existing pack and tool defaults.

## Choose the release

1. Set the [module switches](release-features.md). Setting `agent` to `false` excludes the wizard. The independent `ai` switch governs media generation. The offline Agent always uses local rules.
2. Edit entries inside `planAccess`. Keep every key exactly once. The only tier names are `free`, `mini`, `max` and `ultimate`. Include every tier you intend to allow. Lists have no implicit inheritance.
3. Use `"policy"` for existing standalone defaults or the owner's current decision. Use an array for an explicit list. An empty array disables use on every tier. The Studio collection sample must keep Free in its list. PNG, manual handoff and editable backups have independent safeguards.
4. Rebuild both the frontend and host. The installed program reads its embedded configuration.

For example, leave the top-level `agent` switch on and replace only the matching entries inside `planAccess` with these values.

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

For a later release with the Agent on all tiers, change its list to `["free", "mini", "max", "ultimate"]` and rebuild. Tier lists limit use inside the product. To exclude code from a distribution, use the corresponding module switch.

## What each rule controls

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
- Hosted accounts use the [owner policy](plan-policy.md). Release lists impose additional limits. Including a tier cannot override a hosted denial. Select the same tiers on the host when expanding existing hosted rules. Workspace roles, publication permissions and quotas still apply.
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
