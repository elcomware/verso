# Verso

Verso is a bilingual editor for posts, carousels, infographics, diagrams, video, articles and books. Open **New content** to start with a blank format, template or the offline Verso Agent. Write, Design, Video and Publish share a project. Use **Home** for the release schedule and **My projects** for saved work. Find free media through the Media library.

[First campaign](docs/studio-quickstart.md) · [Première campagne](docs/studio-quickstart-fr.md) · [Private handover](docs/HANDOVER.md) · [Open work](docs/open-work.md)

**Private development.** Public release, paid checkout and live publishing remain on hold. Read the [release register](docs/launch-review.md) and [private resource rules](docs/private-resources.md). Keep company assets, user data, keys and test profiles separate from customer bundles.

## Run from source

Use Go 1.26.x, Node 22.18+ or 24, and npm. Configure included modules in [features.json](features.json) following the [edition guide](docs/release-features.md). The server embeds the compiled editor. Rebuild after changing it.

```sh
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
go test -race -tags server ./...
CGO_ENABLED=0 go test -tags purego ./...
python3 packaging/launch-review.py --check
python3 packaging/check-docs.py
go run -tags server .
```

Follow the [native guide](docs/native.md) for desktop, mobile and browser tests. The [performance guide](docs/performance.md) covers typing, drag, memory and export checks.

## Operating guides

- [Verso Agent](docs/verso-agent.md) uses local rules by default. See the [English and French writing reference](docs/writing-reference.md) and [provider controls](docs/ai-providers.md).
- [Workspaces and storage](docs/workspace-storage.md), [organisations](docs/organisations.md) and [account sync](docs/accounts.md) cover local projects and moving work between devices. Google sign-in, [Drive access](docs/DRIVE-API.md) and social account permissions are separate decisions.
- [Brand kits](docs/kits.md), [export watermarks](docs/export-watermarks.md), [media](docs/online-media.md), [pack review](docs/pack-review.md) and [asset rights](docs/asset-review.md) cover content and distribution.
- [Plan policy](docs/plan-policy.md) covers Free, Mini, Max and Ultimate. See the [direct checkout adapter](docs/freemius-adapter.md) for operator setup and private validation.
- [Publishing](docs/publishing.md) covers delivery, consent and queue behaviour. Use [manual profiles](docs/social-profiles.md) in local tests. Automatic delivery depends on the running host and approved access. A queued job is local to its host.

## Code map

| Package | Responsibility |
| --- | --- |
| `internal/project` | Versioned domain model and validation |
| `internal/application` | Project operations, repository contract and injected clock |
| `internal/adapters` | SQLite, local HTTP, Wails bridge and export handoff |
| `internal/kit` | Device library, default brand and pack validation |
| `internal/billing` | Optional Freemius licence checks, protected key storage and direct checkout catalogue |
| `internal/publishing/core` | Delivery rules, immutable approval, publisher and storage ports |
| `internal/publishing` | SQL queue, HTTP handlers, worker and provider adapters |
| `frontend/src` | Shared editor, renderer, export pipeline, planner and window controls |
| `main.go`, `native.go`, `server.go` | Composition root and host selection |
| `packaging` | Platform assets, build targets and native smoke test |
