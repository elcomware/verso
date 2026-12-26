# Social Studio

**1.0.0-alpha.3 · private test build**

Build a post, keep separate English and French copy, and export a single image, a carousel or a short motion sequence. The desktop application uses Wails 3.2.0. The shared Go core has no dependency on a backend framework.

[Continue development](docs/HANDOVER.md) · [Technical specification](docs/Elcomware-Social-Studio-Specification.pdf) · [Scrum plan](docs/Elcomware-Social-Studio-Backlog.xlsx) · [Builds](https://github.com/elcomware/social-studio/actions/workflows/alpha.yml)

## Try it locally

Use the [private draft](https://github.com/elcomware/social-studio/releases) for **test build 15**. [All six targets built](https://github.com/elcomware/social-studio/actions/runs/51888598048). Extract the archive first. On a Linux x86-64 desktop with GTK 4 and WebKitGTK 6.0, run `./social-studio`. For the local browser build run `./social-studio-server` and open [127.0.0.1:7891](http://127.0.0.1:7891). Leave the server running. The two editions keep separate databases. Transfer a project using **Export → Editable project** and **Projects → Import project**.

From source, use Go 1.26.x, Node 22.18+ or 24 and npm.

```sh
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
go test -race -tags server ./...
CGO_ENABLED=0 go test -tags purego ./...
go run -tags server .
```

The Go binary embeds the built editor. Rebuild it after changes. Follow the [build guide](docs/native.md) for Windows, macOS, Linux, Android and iOS. Native testing is tracked separately for each OS. No public server, signed release or app-store distribution has been configured.

## First design

Select the Social Studio mark in the editor to open the project desk. The desk opens automatically on a fresh installation. Search 14 layouts by topic or language, review the caption and select **Use template**. Eight photo layouts include editable images, event or product copy and alt text in both languages.

1. Choose **Blank canvas** or an editable starter. Open **Brand** to customise your colours, type and optional logo. Choose **Apply theme** for the open design or **Save as default** for future projects. Double-click a headline to type and select a word to format it. Change the language to edit the second version. Copy is independent across languages.
2. Use **Insert** for objects and **Layers** to select covered content. Select a photograph to replace it or adjust its zoom and crop. Find photo backgrounds, patterns and imported packs under **Backgrounds**. Check the warning for overlapping content. Save with Ctrl+S or Cmd+S. Reopen from Projects.
3. Duplicate a page to make a carousel. Set each scene's duration, reorder and preview. Page count is limited to 20 and the whole editable document to 16 MiB including images.
4. Export the current page as PNG, JPEG or WebP. Export all pages as a raster PDF, ZIP of JPEGs and text, editable JSON or silent H.264 MP4. Video depends on local WebCodecs support. Start with a short project.
5. Review caption and alt text for the selected page before scheduling. Editing a headline does not rewrite your caption. A schedule freezes the image and copy at approval time. Use the queue to check or cancel a delivery.

## Personalisation and licensing

The [workspace and default colour scheme](docs/studio-identity.md) are neutral. Photo templates have their own palettes. Customer designs have no imposed logo, URL or watermark. The [brand and pack guide](docs/kits.md) covers local defaults, reusing a project as a template and importing artwork. The editor appearance can be changed without affecting the design. Legacy projects preserve their original artwork.

Transfer personal palettes, logos and type settings with **Brand → Export kit** and **Brand → Import kit**. A kit opens for preview. Apply or save it explicitly.

The private preview includes the editor and automation controls without requiring payment. See [proposed pricing and seller setup](docs/monetization.md), [Freemius integration](docs/freemius-adapter.md), [competitive research](docs/competitive-research.md) and the [Scrum audit](docs/scrum-audit.md). See [account service setup](docs/accounts.md) and [client configuration](docs/account-host.md) to try the shared sign-in and subscription path. The ordinary private build opens offline without a service. The web editor runs locally for one user. Hosting and live billing require separate operator setup.

## Publishing

[Account setup, delivery rules and test limits](docs/publishing.md)

LinkedIn, Facebook Pages, Mastodon and Bluesky have optional single-image adapters. Supply credentials only to the Go process. The operator must opt into public posting for each connected account. Unconfigured destinations default to manual handoff, including Instagram, X, TikTok, Pinterest, Threads, WhatsApp Status and YouTube. These files can require conversion or additional preparation for the destination.

Keep the host awake, running and online for automatic deliveries. Closing a browser tab leaves the local server running. Closing the desktop app stops its own queue. Delivery is not synchronised across installations. Live account approval and delivery require separate validation. Never expose this single-user local API directly to the internet.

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

The [backlog](docs/backlog.json) and [original brand archive](docs/elcomware_brand_assets.zip) belong to this private project. Preserve the font licence files. Test changes using the [alpha checklist](docs/alpha-testing.md).
