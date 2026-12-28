# Sync project preferences

On a signed-in device, open **Settings → Preferences → Sync preferences**. This action saves the seven supported settings for your own account in the selected workspace. Repeat the action on a second device after choosing the same account and workspace. It works independently of project sync.

Only the display name, project layout, sort order, date language, project date time zone, example visibility and trash confirmation are included. The date zone controls project timestamps. This action cannot change scheduled posts or an organisation's publishing time zone. Avatars, media, projects, connected accounts, credentials and billing data are excluded.

If another device has changed these settings, compare the differing fields. **Keep this device’s settings** writes this device's values to the account. **Use synced settings** replaces this device's values with the displayed account copy. Both options recheck the account version. Closing the panel leaves both copies unchanged. Changes remain local until the next manual sync. After a connection error, retry from this panel.

## Implementation and verification

The installation proxies authenticated GET and PUT requests at `/api/account/preferences` to `/v1/preferences` or `/organisations/{id}/v1/preferences`. Both hosts check current membership and require project read access. Guests, pending invitations, removed members and reviewer-only profiles cannot use the endpoint. The account host derives both IDs from the active route and verified session. The client cannot supply another member's ID.

A new workspace returns `{"revision":0}`. A write supplies the previous revision and all seven fields. A single SQLite statement creates or updates one account and workspace row. A stale revision returns HTTP 409 with the latest record. Each installation keeps the last confirmed revision in the local workspace namespace. It does not queue writes during an outage.

Run `go test -race ./internal/adapters/preferences ./internal/adapters/accounts ./internal/adapters/accountbridge`. After building the frontend, run `node frontend/tests/e2e/preferences.e2e.mjs`. This browser test uses two temporary installations, a local account host with project sync disabled, a simulated Google identity and a simulated network interruption.
