# Annual subscription and pack events

EW-107 extends the [private annual pilot](freemius-adapter.md). The listener is off by default. Keep it on the isolated account host. No public listener, checkout, mail delivery or real payment is part of the automated tests.

## Private configuration

The operator file selected by `STUDIO_ACCOUNTS_ANNUAL_SANDBOX` accepts an optional `webhookSecrets` object. Its keys are product IDs already present in `products`. Each value is that product’s signing secret. Use a distinct value per product and keep API bearer tokens separate. Only the server reads this file. Keep it outside the checkout and client bundle, with mode 0600. Never commit it, put it in a URL or log requests. Restart the account service after a change. Production mode refuses this registry.

The account host handles `POST /v1/freemius/sandbox/{product_id}` only for explicitly configured products. The tests use synthetic signing material and an in-process HTTP recorder. Leave dashboard listeners and public routing disabled during private development.

## Reconciliation

- Verso follows the [Freemius signature instructions](https://freemius.com/help/documentation/saas/events-webhooks/). It verifies the single hexadecimal `X-Signature` against HMAC-SHA256 of the original JSON bytes before parsing. The request limit is 256 KiB.
- The [documented event envelope](https://freemius.com/help/api/events/retrieve/) must provide a positive event ID, the matching `plugin_id`, a supported lifecycle event type and at least one related licence, subscription or payment. Every supplied one of these objects must agree on the product, licence reference and sandbox environment 1. Other payload shapes require review. Unrelated emails, keys, prices and dates in the body are ignored.
- A valid event triggers a read of the existing licence link. Verso rechecks the provider against the saved offer and verified account email. A cancelled renewal retains its paid term. A refund or a revoked licence affects its own purchase. An unlinked licence remains unlinked. Only account activation establishes ownership.
- SQLite records the event ID scoped by product, licence reference, kind, check time, result and verified paid-through time when eligible. The raw request is discarded. Local sequence numbers order these checks. Older notifications trigger a fresh provider check, so their timestamps cannot rewind a renewal. The private host serialises event processing and acknowledges a successful replay without repeating provider reads. A provider outage returns 503 without recording success. The sender can retry the same event ID.
- Clients still fetch fresh provider state when checking access. A newer receipt arriving during verification invalidates stale proof for that purchase and prompts a retry. Receipts never authorise access or modify saved designs. Offline access remains bounded by the existing lease. No active push connection to clients is required.

## Verification

Run `go test -race -tags server -run TestSandboxEvent ./internal/adapters/accounts`. The fixtures cover disabled and production settings, invalid signatures and altered bytes, conflicting objects, mixed environments, independent product IDs, retries after an outage, receipt replay after a host restart, concurrent delivery during refresh, delayed reversals, subscription cancellation, renewal, expiry, refunds and pack revocation.

An authorised end-to-end sandbox delivery remains outstanding. Check actual provider payloads and retries before considering external use. No real transaction or physical-device acceptance is implied by these fixtures.
