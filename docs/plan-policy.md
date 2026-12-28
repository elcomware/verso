# Owner plan settings

The private account host owns the Free, Mini, Max and Ultimate columns. The [build configuration](plan-configuration.md) can further restrict those decisions. A plan decides access to a capability. The identity service still decides who holds that plan. No change here sells a subscription, links a licence or connects a publishing destination.

## Operate on a private host

1. Sign the operator into the existing account service. Verify the operator's identity and look up their immutable account ID in the host's accounts table. Set `STUDIO_ACCOUNTS_PLAN_OWNER_ID` on **cmd/accounts** and restart that service. Leaving it unset disables administration. The publisher account setting does not confer this role.
2. Open Settings → Account → Manage account → Manage plan settings. Edit the matrix, or switch to French with FR. The draft lives in this dialog. Reload discards it. A review request validates the entire draft on the server without changing customer access.
3. Check changes, then explicitly confirm application to existing subscribers. Without this confirmation nothing is published. Publication applies at the next plan refresh, typically within a minute on a visible client. Concurrent updates require a reload. There is no automatic repricing or grandfathering.
4. History shows the last 50 revisions. Restore loads a previous snapshot for review. Confirming it appends a revision with the operator ID, UTC time, source revision and changes. The database retains older snapshots.

## Pack identities

Every built-in pack has its own switch. Older snapshots load Sunday fellowship from Summit series and Business briefing from Product pulse. New revisions require both independent entries. Existing annual licences stay attached to their original product and signed revision.

Fresh policies include Violet Grid on Mini, Max and Ultimate, Coral Noir on Max and Ultimate, and Process Studio on Ultimate. These three component packs have independent switches under **Plan settings → Packs**. When a host opens an older saved policy, those switches start off for all plans. The owner can review and publish the desired tiers. No previous industry purchase unlocks a component pack. The separate **Annual offers** screen lists each pack for optional mapping. A mapping alone does not enable checkout.

## Online media

The editor checks `assets.online` at every search entry, including the template picker, canvas and media library. When the current plan excludes search, the notice names eligible plans from the active policy or explains that search is unavailable. The user can return to the template or explicitly open device storage. The server independently checks access. The account test covers a disabled policy, zero provider requests, a rejected direct request and access after restoring the previous revision.

## Boundaries

- Background entries refer to persisted style IDs. Solid colour, existing document access and editable JSON backups stay available. Free retains at least five pages, PNG, manual sharing and a sample pack. Tier choices may be non-monotonic. Old Pro IDs read the Ultimate column.
- Pages per export limits multipage output. The project quota applies to synced projects per account. Local drafts remain available. A downgrade cannot grow an oversized synced project, but edits that keep or reduce its length remain possible. Pending deliveries count queued, sending and unconfirmed manual entries per local queue.
- New manual handoffs require network and manual access. Future handoffs also need scheduling. Automatic posting now and scheduled sends have separate decisions. A worker rechecks the current policy, verified session, publisher identity and provider account before sending. A cached editor grant never permits a send.
- An interrupted signed-in session can retain editor rights for up to 15 minutes from the last successful check, bounded by licence and session expiry. Restarting offline returns to Free. Sign-out and profile changes discard the in-memory grant. An unconfigured private installation retains the original session previews. Standalone installations use built-in defaults and the explicit lists in the release.
- Annual amounts use integer minor units and a three-letter currency code. The plan owner supplies numeric product, plan and price IDs. A product/plan pair cannot represent two offers. The account host does not send these mappings to normal clients. The mapping alone has no checkout or activation effect. Annual checkout requires a separate approved listing. A local simulator, build switch or price record cannot activate an account.
- Editor-only tools and exports run locally. These controls cannot protect distributed assets from a modified client. Private resources require a separate authenticated delivery path. No account or publishing service was deployed.

## Reproduce

Run `go test -race -tags server ./...`, `go test -tags server,commercial ./...`, and `go vet -tags server ./...`. Build the frontend and run `bash packaging/checks/acceptance.sh accounts` with a local Chromium executable. That suite creates temporary account and client databases, uses a local Google fixture, changes the owner role, checks the matrix at five widths, tests invalid drafts and publishes a fixture. It verifies editor controls and a manual queue refusal, then rolls back. The delivery tests use simulated publishers.
