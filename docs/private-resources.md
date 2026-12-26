# Private resources and legacy projects

## Scope of this checkpoint

Only the three legacy PNG references are handled. The old frontend assets matched the approved archive byte for byte. The original archive remains in private source. Neither the archive nor these images belong in the public asset tree. This is a compatibility path for existing work. The optional pack, its catalogue entries, organisation templates and offline install are still outstanding.

## Account service

The optional `STUDIO_ACCOUNTS_PRIVATE_ARCHIVE` points to a server-only copy of the original ZIP. The accounts host reads three named entries in memory, limits their size and checks each SHA-256 against the reviewed source. An invalid configured archive stops startup. With no archive, the account host runs normally and returns no resource. Do not set this variable on clients or include this ZIP in a build.

An operator can provision an explicit time-limited grant through the account service's private database. The `private_pack_grants` table has a single row per authorised account. The `account` field is the existing immutable account ID. The `until` field is the UTC Unix expiry in seconds. Deleting the row revokes future requests. This table is independent of the subscriber tier, plan administrator and publisher settings. Nothing grants access by default. No real grants were inserted during development.

A client asks the fixed bridge route in the current workspace. The server verifies the session, account and unexpired grant. An authenticated but ineligible account receives the same empty response as when the archive is missing. The bridge checks the returned account against its own session and sends only the PNG data with caching disabled. The client never receives the session token. No resource is copied into an editable project.

## Existing documents

An old page without an embedded brand can still reference the full or compact artwork. Its original layer IDs, coordinates, language and crop are preserved. Missing artwork does not prevent editing, saving or JSON backup. The editor reports the missing mark. Affected image, PDF, ZIP and video exports require a fresh successful check. A user may reconnect the authorised account or apply another brand. Embedded customer logos continue using the existing path. A normal new project stays neutral.

Rendered pixels already on a canvas and completed exports cannot be recalled. The current implementation does not persist an offline entitlement. Old installations and prior archives have not been retroactively modified. Do not distribute them.

## Verification

- Run the Go tests for accounts and the account bridge. Set `STUDIO_TEST_PRIVATE_ARCHIVE` only in a trusted local test environment to verify the original three entries. Other tests use isolated synthetic data for denial, grants, expiry, deletion, invalid archives and workspace changes.
- After a clean frontend build, the `legacy-marks` browser suite scans filenames, asset hashes and inline PNGs, then checks all three crop choices with synthetic colours. It verifies neutral defaults, missing and revoked exports, and unchanged serialised project data. The editor acceptance suite covers import of an older schema and reopening from SQLite.
- The distribution hold remains. Physical devices, an offline account-scoped cache, grant administration, private pack installation, full end-to-end private account use and final release-bundle inspection are pending.
