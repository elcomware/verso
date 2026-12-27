# Social Studio

**Private development after 1.0.0-alpha.10** · The previous test builds predate these changes. New distributions are on hold.

All nine modules are enabled for private testing. Review [features.json](features.json) and [how to build a specific edition](docs/release-features.md). Installed builds support Google or guest access without a Studio server when configured. [Test Google and Drive locally](docs/google-account.md) before hosting.

[First campaign](docs/studio-quickstart.md) · [Première campagne](docs/studio-quickstart-fr.md) · [Accounts and storage](docs/workspace-storage.md) · [Local generation](docs/local-media.md) · [Media pack previews](docs/pack-download-implementation.md)

Build a post, keep separate English and French copy, and export a single image, a carousel or a short motion sequence. The desktop application uses Wails 3.2.0. The shared Go core has no dependency on a backend framework.

[Public edition sprint](docs/pro-sprint.md) · [Online images](docs/online-media.md) · [Continue development](docs/HANDOVER.md) · [Technical specification](docs/Elcomware-Social-Studio-Specification.pdf) · [Scrum plan](docs/Elcomware-Social-Studio-Backlog.xlsx) · [Builds](https://github.com/elcomware/social-studio/actions/workflows/alpha.yml)

Choose **Settings → Preferences** for System, Light or Dark and [workspace watermarks](docs/export-watermarks.md). Use **Export → This project** to change the brand for one design. Open **Media library → Find media** for images, video or audio and **Generate → AI providers** for [local tools and individual provider accounts](docs/ai-providers.md). **Planner → Articles** supports [article review, reminders and formatted CMS handoff](docs/cms-delivery.md). Live publishing and checkout remain disabled.

## Try it locally

The previous alpha.10 checkpoint included a single Android test package for ARMv7 and ARM64 phones, a Linux x86-64 app and a local web preview. See [alpha.10 verification](docs/alpha10-verification.md) for the files, local checks and open acceptance decisions. Review the [verified stories](docs/scrum-audit.md) and [test steps](docs/alpha-testing.md). The previous [six-target build](https://github.com/elcomware/social-studio/actions/runs/51888598048) applies to alpha.3 only.

Choose **Platform and size** above the canvas or video preview. Pick a network, check the preview and apply it to the design. The selected platform is saved even when two networks share the same size. The same choices are available under Templates and Prepare for in guided creation. Planner handles connected accounts separately.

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

## One studio

The canvas and motion timeline share a project, header, undo history, image sources and export tools. Older `#advanced` bookmarks and the desktop post shortcut open the current canvas. Tools stay beside the design. Workspace settings control local preferences. Account settings show the profile and plan. A shared design opens as an independent copy.

To find a photograph, use **Find free images** on Home or **Free images** in the editor. Clear **All available sources** and check **Openverse** for a single-service search. See the [image provider guide](docs/online-media.md) for availability and known gaps.

## First design

Desktop and mobile open Home directly. In a browser, choose **Start designing** on the landing page. Home opens recent projects or clearly identified examples. **Templates** lets you inspect and favourite a design before opening an editable copy. Choose **New design** for Blank, nine editable diagrams, Infographic or Carousel. The Gantt and Kanban starters produce graphics. They have no task database, resource scheduling or live dependency engine.

Use **Infographics → Paste list** with one step per line and a vertical bar between the title and detail. Change the order, replace the cover and convert the result into a carousel. Open it in the editor to make a saved project. **Industry packs** groups designs by sector, speciality and proposed plan.

1. Choose **Blank** or an editable starter. Open **Brand** to customise your colours, type and optional logo. Choose **Apply theme** for the open design or **Save as default** for future projects. Double-click a headline to type and select a word to format it. Change the language to edit the second version. Copy is independent across languages.
2. Use **Insert** for objects and **Layers** to select covered content. Select a photograph to replace it or adjust its zoom and crop. Open **Backgrounds** for page colour, photos, patterns or packs. The Fill inspector controls type colour and the text frame separately. Copy and paste layers between pages or group them into a named folder. Check the warning for overlapping content. Save with Ctrl+S or Cmd+S. Reopen from Projects.
3. Use the trash icon beside the page thumbnails to delete a page. Duplicate a page to make a carousel. Open **Video** to import a clip, trim its start and length, adjust speed and play it. Reconnect the original file on another device. Set each scene's duration, reorder and preview. Page count is limited to 20 and the whole editable document to 16 MiB including images.
4. Export the current page as PNG, JPEG or WebP. Export all pages as a raster PDF, a ZIP of PNGs, JPEGs, copy and a manifest, editable JSON or H.264 MP4 with optional audio. Soundtracks are stored on this device and are excluded from editable JSON. Video depends on local WebCodecs support. Start with a short project.
5. Review caption and alt text for the selected page before scheduling. Editing a headline does not rewrite your caption. A schedule freezes the image and copy at approval time. Use the queue to check or cancel a delivery.

## Continue on another installation

Keep a local editable JSON file and import it from Home, or sign in to the same configured account service on up to three installations. Choose the same [workspace](docs/organisations.md) on both devices. Personal projects, client workspaces and publishing queues are separate. Use **Settings → Preferences → Sync preferences** to compare saved defaults.

**Personal Google Drive copies** are optional. On a configured private host, link Google in **Settings → Account** and consent to Drive separately. Owners can save a draft, organise folders and import a copy on another installation. Automatic backups require per-draft selection and a running app. See [what transfers](docs/workspace-storage.md) before enabling either sync option. Real Google consent still needs verification.

**Private project sync** can update the same design in place. The [private account test](docs/accounts.md#continue-a-project-on-another-device) supports opt-in sync with a configured account host. Open the design title, choose **Sync project**, review the contents and choose **Enable sync**. On the other signed-in client use **Manage account → Sync now**. Relink video sources separately. No shared host has been deployed.

## Personalisation and licensing

The [workspace and default colour scheme](docs/studio-identity.md) are neutral. Photo templates have their own palettes. Customer designs have no imposed logo, URL or watermark. The [brand and pack guide](docs/kits.md) covers local defaults, reusing a project as a template and importing artwork. The editor appearance can be changed without affecting the design. Legacy projects preserve their original artwork.

Transfer personal palettes, logos and type settings with **Brand → Export kit** and **Brand → Import kit**. A kit opens for preview. Apply or save it explicitly.

**Plans** compares Free, Mini, Max and Ultimate. Unconfigured private guests can preview a tier for the session without paying. Commercial installations require verified access to use paid features. See [proposed pricing and seller setup](docs/monetization.md), [Freemius integration](docs/freemius-adapter.md), [competitive research](docs/competitive-research.md) and the [Scrum audit](docs/scrum-audit.md). See [account service setup](docs/accounts.md) and [client configuration](docs/account-host.md) to try the shared sign-in and subscription path. The ordinary private build opens offline without a service. The web editor runs locally for one user. Hosting and live billing require separate operator setup.

## Publishing

[Account setup, delivery rules and test limits](docs/publishing.md)

Use [manual profiles](docs/social-profiles.md) for multiple destinations and recurring schedules. Keep real delivery disabled while testing. A Google sign-in does not authorise a social account.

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
