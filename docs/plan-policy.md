# Verso administrator settings

The [plan catalogue](../internal/domain/plans/catalogue.json) supplies the initial rules for the editor and account service. The **Verso administrator** can change access for connected accounts. Buying Ultimate, owning a workspace or publishing content grants no administrative rights.

## Initial access

| Minimum plan | Features added |
| --- | --- |
| Free | Books, ordinary video editing and audio, account project sync, all built-in packs and the remaining tools subject to their parent rules |
| Mini | Articles, the content wizard and Google Drive sync |
| Max | MP4 export on supported devices |
| Ultimate | Coloured artwork, illustrations and doodle animation |

A child needs every parent in its chain. For example, a drawing hand inherits the doodle restriction. Disabling the video editor also blocks its audio and MP4 tools. Customers can see locked items and check which plans include them. Device capabilities, [release limits](plan-configuration.md), workspace rights, service configuration and publishing approvals still apply.

## Publish a change

1. Verify the administrator's immutable account ID in the account database. Set `STUDIO_ACCOUNTS_PLAN_OWNER_ID` on **cmd/accounts** and restart the service. Leaving it unset disables administration.
2. Sign in to that account's personal workspace and open **Settings → Account → Manage account → Manage plan settings**. Search by feature or browse the categories. **Set minimum** selects that plan and all higher plans. Change individual boxes for exceptions. Check the parent group if a selected item still appears locked.
3. Select **Review changes**. The server validates the draft. Reload discards unpublished edits. Review the effect on existing subscribers, confirm and select **Publish changes**. Concurrent edits require a reload.
4. Connected web, desktop and mobile clients receive policy changes at their next plan check. A standalone installation uses the rules in its build. It needs an updated build to receive new defaults. Changes to access do not change subscription prices or charge customers.
5. **History** shows the last 50 revisions. Restoring a snapshot loads a draft for review. Publishing it appends a revision with the administrator ID, UTC time, source revision and changes. The database retains older snapshots.

Published policies preserve explicit choices when the catalogue grows. New keys use their initial rules, with the older pack exceptions below. Use the administrator screen to change an existing hosted policy. Configure [subscription checkout](freemius-adapter.md#subscription-checkout-by-plan) separately.

## Pack identities

Every built-in pack has its own switch. Older snapshots load Sunday fellowship from Summit series and Business briefing from Product pulse. New revisions require both independent entries. Existing annual licences stay attached to their original product and signed revision.

Violet Grid, Coral Noir and Process Studio each have a switch under **Plan settings → Packs**. Fresh policies include all three on Free. A saved policy that predates all three starts with those switches off. The Verso administrator can review and publish the desired tiers. No previous industry purchase unlocks a component pack. The separate **Annual offers** screen lists each pack for optional mapping. A mapping alone does not enable checkout.

## Online media

The editor checks `assets.online` at every search entry, including the template picker, canvas and media library. When the current plan excludes search, the notice names eligible plans from the active policy or explains that search is unavailable. The user can return to the template or explicitly open device storage. The server independently checks access. The account test covers a disabled policy, zero provider requests, a rejected direct request and access after restoring the previous revision.

## Boundaries

- Background entries refer to persisted style IDs. Solid colour, existing document access and editable JSON backups stay available. Free retains at least five pages, PNG, manual sharing and a sample pack. You can enable a feature for selected plans independently. Old Pro IDs read the Ultimate column.
- Pages per export limits multipage output. The project quota applies to synced projects per account. Local drafts remain available. A downgrade cannot grow an oversized synced project, but edits that keep or reduce its length remain possible. Pending deliveries count queued, sending and unconfirmed manual entries per local queue.
- New manual handoffs require network and manual access. Future handoffs also need scheduling. Automatic posting now and scheduled sends have separate decisions. A worker rechecks the current policy, verified session, publisher identity and provider account before sending. A cached editor grant never permits a send.
- An interrupted signed-in session can retain editor rights for up to 15 minutes from the last successful check, bounded by licence and session expiry. Restarting offline returns to Free. Sign-out and profile changes discard the in-memory grant. An unconfigured private installation retains the original session previews. Standalone installations use built-in defaults and the explicit lists in the release.
- Annual amounts use integer minor units and a three-letter currency code. The Verso administrator supplies numeric product, plan and price IDs. A product/plan pair cannot represent two offers. The account host does not send these mappings to normal clients. The mapping alone has no checkout or activation effect. Annual checkout requires a separate approved listing. A local simulator, build switch or price record cannot activate an account.
- Editor-only tools and exports run locally. These controls cannot protect distributed assets from a modified client. Private resources require a separate authenticated delivery path. See the [payment adapter](freemius-adapter.md) for deployment settings.

## Reproduce

Run `go test -race -tags server ./...`, `go test -tags server,commercial ./...`, and `go vet -tags server ./...`. Build the frontend and run `bash packaging/checks/acceptance.sh accounts access-catalogue plan-routes` with a local Chromium executable. The account suite creates temporary account and client databases, uses a local Google fixture, assigns the Verso administrator, checks the matrix at five widths, tests invalid drafts and publishes a fixture. It verifies editor controls and a manual queue refusal, then rolls back. The delivery tests use simulated publishers.
