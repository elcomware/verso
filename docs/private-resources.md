# Private resources and legacy projects

## Scope of this checkpoint

The account host embeds six bilingual series in its private catalogue. Each opens in the shared editor as a cover, carousel or silent video. The announcement, three service stories, case study and process graphic use the reviewed palette and type pairing. Case study fields invite an authorised user to supply cleared examples. Do not treat sample copy as approved client claims. Brand artwork stays outside client builds. New documents are neutral even for eligible users.

## Account service

The optional `STUDIO_ACCOUNTS_PRIVATE_ARCHIVE` points to a server-only copy of the original ZIP. The accounts host reads three named entries in memory, limits their size and checks each SHA-256 against the reviewed source. An invalid configured archive stops startup. With no archive, the account host runs normally and returns no resource. Do not set this variable on clients or include this ZIP in a build.

An operator can provision an explicit time-limited grant through the account service's private database. The `private_pack_grants` table has a single row per authorised account. The `account` field is the existing immutable account ID. The `until` field is the UTC Unix expiry in seconds. Deleting the row revokes future requests. This table is independent of the subscriber tier, plan administrator and publisher settings. Nothing grants access by default. No real grants were inserted during development.

A client asks the fixed bridge route in the current workspace. The server verifies the session, account and unexpired grant. An authenticated but ineligible account receives the same empty response as when the archive is missing. The bridge checks the returned account against its own session and sends only the PNG data with caching disabled. The client never receives the session token. Saved projects contain editable copy, colours and mark references. They do not embed the private PNGs. Treat saved copy and any exports as confidential.

## Existing documents

An old page without an embedded brand can still reference the full or compact artwork. Its original layer IDs, coordinates, language and crop are preserved. Missing artwork does not prevent editing, saving or JSON backup. The editor reports the missing mark. Affected image, PDF, ZIP and video exports require a fresh successful check. A user may reconnect the authorised account or apply another brand. Embedded customer logos continue using the existing path. A normal new project stays neutral.

Rendered pixels already on a canvas and completed exports cannot be recalled. Pack store offers installation only after an authorised online lookup. The client bridge returns catalogue data without the PNG payload. An explicit install saves the pack encrypted with AES-GCM under the active profile, bound to its server, account and session. Offline access ends at the earliest of eight hours after online validation, session expiry and grant expiry. An online denial removes the cache. Sign-out and uninstall also remove it. Revocation while disconnected takes effect on reconnect or lease expiry. Local encryption cannot protect against someone with access to both the session file and the cache. Old installations and prior archives have not been retroactively modified. Do not distribute them.

## Verification

- Run the Go tests for accounts and the account bridge. Set `STUDIO_TEST_PRIVATE_ARCHIVE` only in a trusted local test environment to verify the original three entries. Other tests use isolated synthetic data for denial, grants, expiry, deletion, invalid archives and workspace changes.
- After a clean frontend build, the `legacy-marks` browser suite scans filenames, asset hashes and inline PNGs, then checks all three crop choices with synthetic colours. It verifies neutral defaults, missing and revoked exports, and unchanged serialised project data. The editor acceptance suite covers import of an older schema and reopening from SQLite.
- With the archive fixture enabled the accounts browser suite creates a temporary grant in an isolated database, installs the pack, edits a French carousel, stops the account service, reopens locally and checks video and revocation after reconnection. The bundle scan also checks long catalogue strings.
- The distribution hold remains. Physical devices, grant administration beyond database provisioning, copy approval, redistribution review and final release-bundle inspection are pending.
