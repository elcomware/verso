# Verso packaging

Run commands from the repository root. Build the editor first so the host embeds the same feature selection and plan rules.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
bash packaging/build/server.sh
npm --prefix frontend run test:e2e -- editor-fit
```

| Folder | Responsibility | Start here |
| --- | --- | --- |
| [build](build/) | Loopback server, desktop and mobile builds, Wails configuration and feature checks | [Native guide](../docs/native.md) |
| [assets](assets/) | App icons, gallery previews and the offline sample clip generator | [Asset inventory](../docs/asset-review.md) |
| [mobile](mobile/) | Android and iOS build preparation, native account integration and Android verification | [Platform setup](../docs/native.md) |
| [linux](linux/) | Debian packages, upgrade rehearsals, desktop editing and video tests | [Linux checks](../docs/linux-upgrade.md) |
| [accounts](accounts/) | Disposable local sign-in fixtures and the shared-account launcher | [Account testing](../docs/google-account.md) |
| [ci](ci/) | Set up the owner's GitHub Actions server | [Running Actions on the owner's server](../docs/ci-runner.md) |
| [checks](checks/) | Browser acceptance, native startup, link validation and SQLite recovery | [Recovery rehearsal](../docs/restore-rehearsal.md) |
| [release](release/) | Release holds, checkout targets, private merchant artwork and authorised draft uploads | [Release register](../docs/launch-review.md) |
| [owner-linux](owner-linux/) | Reproducible historical Linux owner packages with pinned sources and guides | [Owner reference](../docs/HANDOVER.md) |

Historical builds run their original scripts from Git archives. Use a full clone with the pinned trees available. Keep private merchant files outside the app, customer packs and test outputs. Releases and uploads require separate approval.
