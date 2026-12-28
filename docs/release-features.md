# Select the modules in a Verso build

The root [features.json](../features.json) is the developer's build checklist. All ten modules are enabled in the private build. The [plan configuration guide](plan-configuration.md) covers per-tier decisions. Changing a value requires a new build. The editor has no setting for these switches.

| Key | Included when enabled |
| --- | --- |
| `agent` | Offline content wizard in English and French |
| `video` | Motion editor, video starters and movie export |
| `articles` | Articles, books, covers, preview and CMS handoff |
| `ai` | Media generation with local tools or an individual provider account |
| `packs` | Pack store, recovery and offers |
| `plans` | Subscription comparison and plan administration |
| `google` | Google sign-in in a configured installation |
| `drive` | Optional Drive transfers, draft sync and backups |
| `planner` | Planning, connected social profiles and scheduling |
| `teams` | Hosted organisations, shared reviews, kit releases and team sync |

Use one boolean per module and keep the separate `planAccess` object. Unknown, missing or non-boolean entries stop the build. Turning off `google` also excludes `drive`. Other choices are independent. Guest editing stays available. A feature being present does not give a user permissions, provide credentials, unlock a plan, activate checkout or enable real publishing.

## Build and verify

From the repository root with Node.js 24 and Go 1.26, run the following in Bash.

```sh
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
cat frontend/dist/features.json
cat frontend/dist/plan-access.json
node packaging/build/release.mjs
bash packaging/build/server.sh
bash packaging/build/native.sh linux
```

The all-enabled build reports `{"disabled":[]}` and prints no Go exclusions. For a configured private Google build, source [google-testing.sh](../packaging/accounts/google-testing.sh) before the native step. It contains only public client IDs. Use [native packaging](native.md) for other targets and [the separate web test](google-account.md#test-web-sign-in-before-hosting) to try a browser login locally.

The frontend build reads the tracked file directly. No `.env` is needed. Neither a dotenv file nor an inherited `STUDIO_DISABLED_FEATURES` can remove features from a packaged build. A developer running `npm --prefix frontend run dev` can use that variable to hide additional modules locally. Never put secrets, customer details or private client JSON in the checklist or frontend assets.

For a future reduced edition, edit the root file in a separate checkout. Rebuild the frontend and host together. Do not reuse a previous dist directory. Packaging rejects a stale selection in either direction. For the all-off regression only, set every top-level boolean to false there, retain the default `planAccess` values and run `bash packaging/checks/acceptance.sh feature-gates` after building the editor and server. This checks desktop and phone navigation, disabled routes and PNG export. Keep the private test branch fully enabled.

## Implementation and boundaries

- [Release selection](../packaging/build/release.mjs) validates the checked-in data against [the module list](../frontend/src/app/release.ts). The generated files in `frontend/dist` record module exclusions and tier rules. Do not edit it by hand.
- [Vite module boundaries](../frontend/tooling/featureModules.mjs) replace unavailable screen entry points before bundling and reject unexpected imports into disabled features. TypeScript still checks the source tree without emitting it. Shared readers, account controls, styles and policy contracts remain available so a different edition can still recognise existing data.
- Use the packaging commands above. They apply matching Go build tags to omit optional article, planner, pack, generation and native Google implementations. Native packaging also applies the selection to mobile Google integration. Shared host code and storage are still present. Runtime checks guard the corresponding routes and actions. Building Go directly without these tags bypasses compile-time exclusions.
- For a new feature, update the typed list and tracked choices together. Put its editor code in `frontend/src/features`, define the disabled entry points, guard all actions and direct routes, and add platform exclusions where relevant. Exercise both profiles. Keep permission checks and licensing independent of the build selection.
