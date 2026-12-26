# Freemius activation for Social Studio

## Annual offer pilot · private accounts only

The account host can opt into a separate sandbox registry with `STUDIO_ACCOUNTS_ANNUAL_SANDBOX`. Leave it unset by default. This requires sandbox mode with all legacy provider settings unset. The file must be operator-only (0600) and outside the source tree. Never ship it. The JSON object contains `products` (numeric product ID strings mapped to private product API tokens) and `offers` (the same offer names as the published policy). Each record includes the exact five policy fields, `channel` (Web, linux, darwin or windows), `contents`, `uses`, `refund`, `contentsFr`, `usesFr`, `refundFr`, `sandbox` and `context`. Only enable a test listing after checking the [hosted checkout](https://freemius.com/help/documentation/checkout/integration/hosted-checkout/) in the dashboard for a single annual price with identical renewal terms. The last two strings are the temporary [sandbox parameters](https://freemius.com/help/documentation/checkout/integration/testing/), never product secret keys. Only USD, EUR and GBP are supported in this pilot.

For a paid tier add `"devices": 3` to the operator record. It must match the host's `-devices` setting. This is one personal account with three signed-in installations. Configure the same quantity for the annual price in Freemius before testing. The advertised amount is the full annual cost for that quantity. Omit `devices` on independent pack offers. Changing the host allowance also changes what quota the verifier accepts for existing paid plans. Review any affected subscribers first.

The host constructs a fixed destination for the product, plan, licence quantity, currency and annual cycle. A three-device checkout includes `/licenses/3/`. Paid plan activation and refresh require an exact numeric licence quota. A missing, unlimited or different quota cannot establish access. It sends no product token. Changed mappings or amounts suppress that listing until reapproved. The editor displays the annual total, renewal conditions, rights and key instructions before opening the sandbox. Mobile and commercial clients have no sandbox checkout. A browser return changes nothing. The host requires reviewed terms in both languages. The old one-time shelf is no longer displayed.

### Private merchant artwork

For manual upload, open the [private merchant icons](merchant/) and use **Download raw file** on each PNG. The company mark belongs to the store and the Studio mark to the product. These files are excluded from client builds.

To regenerate them from a private checkout on Linux, run `bash packaging/merchant-icons.sh` with ImageMagick, unzip and sha256sum installed. An optional first argument names a separate copy of the approved archive. The script checks both original 1024 px marks and writes two 300 × 300 PNGs to a new owner-only temporary directory outside the source tree. Keep the files private.

| File | Dashboard destination |
| --- | --- |
| [Elcomware-Store-300x300.png](merchant/Elcomware-Store-300x300.png) | Elcomware store 24808 |
| [Social-Studio-Product-300x300.png](merchant/Social-Studio-Product-300x300.png) | Elcomware Social Studio product 51113 |

Preparation is local. Upload only to the corresponding settings page, check the preview before saving, then reload to verify. No app or release build runs this script.

### Operator draft catalogue

The signed-in dashboard has Elcomware store 24808 and the Mobile/Desktop app Elcomware Social Studio 51113. Free stays local. The three hidden plans have no monthly, annual or lifetime amounts. The Ultimate dashboard sandbox link opened an unpriced subscription screen. No subscription was submitted. [Freemius describes automatic release of new paid plans](https://freemius.com/changelog/clearer-onboarding-steps-for-releasing-plans-and-add-ons/). Hiding a plan from pricing is insufficient evidence of isolated test pricing.

| Plan | Plan ID | Pages | Packs | Image, PDF and ZIP | MP4 on supported devices | Automatic posting |
| --- | --- | --- | --- | --- | --- | --- |
| Mini | 90758 | 20 | 9 | Yes | No | No |
| Max | 90760 | 20 | 11 | Yes | Yes | No |
| Ultimate | 90761 | 20 | 13 | Yes | Yes | Yes |

Dashboard feature IDs are 60503 through 60507 in column order starting with Pages. These descriptions reflect the initial policy. Review them after policy changes. Only the account service enforces the policy.

For an owner-enabled sandbox host set `STUDIO_ACCOUNTS_OFFER_DRAFTS` to the absolute path of [freemius-drafts.json](freemius-drafts.json) or a private copy. Restart the host after replacing that file. It only accepts distinct numeric product and plan pairs for known paid plans and pack keys. In **Plan settings → Annual offers**, choose a plan and **Add mapping**. The IDs remain editable. Existing mappings stay unchanged. No price ID, annual amount or currency is inferred. The file has no credentials and is excluded from the frontend. Published terms still need the separate sandbox registry described above.

The local [simulation fixture](../internal/accounts/testdata/annual-simulation.json) uses annual USD totals of 99 for Mini, 249 for Max and 549 for Ultimate, with synthetic price IDs. They are test inputs only. Neither the dashboard nor the customer application takes prices from that file. The Go tests use a simulated provider transport. Browser fixtures intercept checkout before navigation using the dashboard plan IDs, simulated prices and an independent simulated pack. The dashboard link was session-specific. Confirm the actual hosted URL format, isolated annual price, email delivery, licence and renewal in an authorised paid sandbox before enabling any purchase. Separate annual pack IDs are still pending. Never copy a session URL or private product credentials into this file.

## Account activation in the annual pilot

Choose the plan or pack in Account and enter the sandbox key from the billing email. The Go bridge forwards the selection and key to the authenticated host. Only a published match is eligible. The account host checks an exact licence search, owner email, environment, plan, pricing, fixed expiry, [payments](https://freemius.com/help/api/payments/list/) and [subscription](https://freemius.com/help/api/subscriptions/retrieve/). Never log requests, search strings, provider responses, checkout URLs or customer keys.

The private pilot supports full-price annual payments only. It refuses a truncated 50-record payment window and holds access for disputed payments. A cancelled renewal retains the verified remaining time. An invalid licence, reversed payment or elapsed term suspends that grant. The host also supports [signed sandbox events](sandbox-events.md) as an optional prompt to recheck provider records. Only a fresh provider check establishes access. A product outage can temporarily suspend access. Actual provider response shapes, partial refunds, discounts, external delivery retries and an approved recovery process still need validation.

The account screen shows pack-specific expiry, reported refunds, inactive licences and temporary verification problems. Existing designs remain available. When verification fails, a linked pack stays out of checkout. Select **Refresh purchases** after reconnecting. A restored payment or a verified renewal restores the corresponding grant. If a different licence must replace the old one, contact support with the receipt before making any further purchase. A plan that includes the same pack still works independently.

The account database stores one plan slot and one per independent pack. Each keeps its purchased mapping and immutable licence reference. Keep the original product token configured for refresh even after a mapping changes. Repeating activation for the same reference is safe. A different reference in the same slot requires resolution. Unlinking the plan leaves packs intact. Mobile can restore access with account sign-in. Offline editing uses an in-memory lease up to 15 minutes, bounded separately by the paid term and session. Restarting without a connection does not renew access. Neither path deletes projects.

## Historical direct adapter

**Implementation status.** This page documents the current pilot. [M27–M33](monetization.md) specify the next phase. The single checkout setting and one-off pack labels below do not implement annual checkout for every offer. Do not enable production sales to test this work.

The adapter covers one directly distributed desktop or loopback web installation per Studio data directory. It verifies existing customer keys. [Dashboard setup and pricing](monetization.md) cover creating the App product, checkout and purchase tests. No payment is taken by any activation route.

## Host configuration

Set these variables in the Go process environment before launch. Leave the product and all plan ID settings unset to disable Freemius. Partial settings or invalid configuration return a startup error. Never ship a Freemius developer token, product secret or shared storage key in a binary or frontend bundle.

| Setting | Meaning |
| --- | --- |
| `STUDIO_FREEMIUS_PRODUCT_ID` | Positive numeric ID of the App product. |
| `STUDIO_FREEMIUS_MINI_PLAN_IDS` | Comma-separated Mini plan IDs. |
| `STUDIO_FREEMIUS_MAX_PLAN_IDS` | Comma-separated Max plan IDs. |
| `STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS` | Comma-separated Ultimate plan IDs. |
| `STUDIO_FREEMIUS_PRO_PLAN_IDS` | Legacy IDs retain Ultimate access. Every paid ID must belong to exactly one list. |
| `STUDIO_FREEMIUS_SANDBOX` | Defaults to `true`, accepting only environment 1. Explicit `false` accepts only production environment 0. |
| `STUDIO_FREEMIUS_STORAGE_KEY` | Optional, exactly 32 random bytes in standard padded base64, unique to the installation and held outside its database. With no value the license key lives only in memory. |

Use a separate data directory and sandbox checkout for testing. The [activation API](https://freemius.com/help/api/licenses/activate/) takes the key against the same host in both environments. **The sandbox switch filters the license returned after activation.** Submitting a production key could still consume a real activation. Only submit keys issued for the selected environment. The adapter attempts to release a newly activated seat if the license fails plan, environment or validity checks. Check the customer portal if the operation is interrupted. The adapter does not opt into activating unreleased plans.

The installation UID is 32 random hexadecimal characters persisted in SQLite alongside the install ID and a UID-salted key fingerprint. A supplied storage key enables authenticated AES-256-GCM encryption of the customer key, bound to the product, environment, UID and installation ID. On host-managed installations inject this key from a secret manager. Never put it in Git, a shared configuration file or a command line. Omission, loss or rotation requires re-entering the original customer key. A subsequent successful save uses the current storage policy. Deactivate before moving or retiring a data directory. Run a single host per directory and avoid copying its database to another device.

## Go and HTTP contract

Studio mounts direct licensing when an ID is supplied on desktop or loopback web. Commercial builds require an explicit production configuration for direct licensing. With all IDs unset, the host exposes a read-only Free status and a separate `preview` flag. Mobile builds omit the direct activation routes.

Call `billing.Mount(mux, db)` once with the local HTTP mux and SQLite connection. Alternatively, `billing.MountWithAccess(mux, db)` registers the same routes and returns a `func(context.Context) bool` plus an error. The function checks for a verified Ultimate or legacy Pro publishing entitlement in the configured environment. Disabled billing yields false. Any complimentary pilot access is a separate decision by the host.

| Local route | Request and behavior |
| --- | --- |
| `GET /api/billing` | Read status. The first read or Go access check after restart revalidates a recoverable key. No network call occurs during startup. |
| `POST /api/billing/activate` | JSON `{"key":"<customer key>"}` activates once. Entering the same key again validates the existing install. Deactivate before switching keys. |
| `POST /api/billing/deactivate` | JSON `{}` releases this installation and clears local credentials after confirmation. This leaves subscription billing unchanged. |

Send `Content-Type: application/json` on POST. The maximum body is 4 KiB. Enter keys via a masked field, clear the input after submission and exclude it from analytics and persistent frontend state.

Example after restarting in memory-only mode with a previous installation binding

```json
{"tier":"free","configured":true,"sandbox":true,"activated":true,"needsKey":true}
```

- `tier` is `free`, `mini`, `max`, `ultimate` or legacy `pro`. The interface shows legacy Pro as Ultimate. `activated` indicates a retained installation binding and can stay true when access has expired or verification fails.
- `needsKey` asks for the original key via the activation route before validation or deactivation. An optional `expiresAt` gives the UTC expiry in RFC 3339. Lifetime licenses omit it.
- GET returns HTTP 200 with the current tier and an optional safe `error`. Successful POSTs return the same status structure. Failed POSTs include `error` and use 400 for invalid input, 409 for an existing key conflict, 422 for an ineligible or rejected license, 500 for local storage failures or 503 for unavailable or disabled licensing.
- Successful checks are cached in memory for at most five minutes, bounded by expiration. Failed checks fall back to Free and retry on demand after 30 seconds. Re-entering the same key triggers immediate verification. A failed deactivation retains the binding for retry. If the customer portal reports an already-removed seat, reconcile it with support before changing local state.

## Trust boundary and verification

The [standalone activation guide](https://freemius.com/help/documentation/saas/integrating-license-key-activation/) specifies public calls without developer credentials. The Go adapter sends JSON to activate, checks the product and plan returned, then [reads the license by UID](https://freemius.com/help/api/installations/retrieve-active-license-by-uid/) using the exact installation path. It requires the allowed product, plan, environment, explicit uncancelled state and a future expiry or explicit lifetime value. [Deactivation](https://freemius.com/help/api/licenses/deactivate/) requires the same UID, key and installation ID.

Only the Go client contacts `https://api.freemius.com`. It rejects redirects, caps each call at eight seconds and discards upstream messages, user data and tokens. Freemius requires the URL-encoded key in the validation **query string**. Exclude request URLs, bodies and transport errors from logs, outbound proxy traces and crash reports.

Run `go test -race ./internal/billing` to exercise simulated activation, expiry, restart, storage, wrong plans, environment mismatches, deactivation and network failure. Tests use a fake transport and never call Freemius. Complete the owner-controlled sandbox checks in the pricing guide before enabling real sales.

This adapter assumes a trusted local process. It does not authenticate customers, share purchases across accounts, verify store receipts or defend against someone modifying their own executable or process environment. Hosted access requires per-account ownership, operator-controlled configuration, server-side enforcement and provider event reconciliation. Keep direct activation out of store builds that require platform billing.

## Direct distribution switches

Private builds in this repository use preview access without IDs. Setting the product and at least one paid plan ID enables the licence pilot and switches off complimentary access for direct installations. For testing, keep sandbox mode on, use a test data directory and launch checkout only from the dashboard's own sandbox link.

For an approved direct release, add the Go build tag `commercial` alongside the normal production tags. Verify with `go test -tags server,commercial ./...`. A commercial binary with no subscription configuration has Free access. A commercial binary rejects sandbox licence configuration. Store distribution needs its own approval and receipt flow.

| Optional production setting | Effect |
| --- | --- |
| `STUDIO_FREEMIUS_CHECKOUT_PLAN_ID` | A single positive plan ID from the configured paid plans. Set only on a direct commercial host with production licensing. Displays the selected tier’s checkout link for an inactive installation. |
| `STUDIO_FREEMIUS_PACKS` | Optional operator catalogue, up to 50 offers and 128 KiB. Leave unset while payment validation, delivery and channel approvals remain open. |

One-off offers appear under **Pack store → Individual purchases** only on an explicitly listed direct commercial channel with sandbox set to false. Each offer needs a distinct `name`, positive integer `product` and `plan` pair, `channels` chosen from `Web`, `linux`, `windows` and `darwin`, plus nonempty strings for `version`, `price` (with currency), `contents`, `uses`, `ownership`, `delivery` and `refund`. Keep each term within 800 characters. The host derives the checkout URL from the numeric IDs. Legacy listings without approved terms stay hidden. See the synthetic fixture in `internal/billing/catalog_test.go`.

Opening checkout grants nothing. Neither local JSON import, a subscription tier, a browser return nor a bookmark proves ownership. EW-132 through EW-135 still require payment validation, recovery, reversals and channel decisions. The store keeps built-ins separate and displays their plan requirement and sample photo warning.

The private app exposes an empty `GET /api/pack-catalog` and no purchase links. Native Android and iOS omit direct activation and offers. Export limits for MP4, adding pages and exporting long carousels currently run in the editor. They are not a hardened licence boundary. The trusted Go queue independently checks automatic publishing at scheduling and send time. A production account service must enforce all paid hosted operations.
