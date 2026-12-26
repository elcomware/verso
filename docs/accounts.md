# One Studio account across devices

Sign in with the billing email on each device. Link one eligible Freemius key from a desktop or direct web client. Other clients recover Pro at sign-in or on the next account refresh. Logging out revokes only that session. Unlinking affects every device but leaves the vendor subscription intact.

The account host owns identity and plan data. Each Go client keeps a separate local workspace and communicates with the host for the user. Projects, brand kits, queues and social credentials stay local. The current web preview serves one local workspace session per process. Do not expose that preview as a multi-user site. Hosted browser isolation, project sync, store receipt validation and store distribution remain separate work.

## Try it locally

Use a Unix development machine and a shell without SMTP or Freemius variables. Start from the repository root.

```sh
demo=$(mktemp -d)
printf 'Private test directory %s\n' "$demo"
STUDIO_ACCOUNTS_DEV_OUTBOX="$demo/outbox" go run ./cmd/accounts -data "$demo/db"
```

In another shell, after the normal frontend build, run a preview with its own data directory.

```sh
STUDIO_ACCOUNT_URL=http://127.0.0.1:7892 go run -tags server . -data "$(mktemp -d)" -port 7891
```

Open http://127.0.0.1:7891 and request a code for a test address. Read the newest `pending-*.json` in the private outbox. Enter the eight digits including leading zeroes. Run another preview on port 7893 with a fresh directory to check that a new code restores the same account. Without a configured provider the tier is Free. Delete temporary test directories after stopping the processes.

The test outbox stores plaintext test codes. It requires sandbox mode, a private directory and no SMTP settings. Never proxy or use it with real users. The account host listens only on a loopback IP. Commercial clients require HTTPS.

## Operate a shared host

1. Build with `CGO_ENABLED=0 go build -o studio-accounts ./cmd/accounts`. Use one unprivileged Linux service with `studio-accounts -listen 127.0.0.1:7892 -data /var/lib/studio-accounts`. Use a private directory with permissions 0700 outside any web root. Back up SQLite consistently including its WAL.
2. Configure implicit TLS SMTP with `STUDIO_ACCOUNTS_SMTP_ADDR` such as `mail.example.org:465`, `STUDIO_ACCOUNTS_SMTP_FROM` as a plain address, `STUDIO_ACCOUNTS_SMTP_USER` and `STUDIO_ACCOUNTS_SMTP_PASSWORD`. Remove the outbox setting. The SMTP relay must accept PLAIN authentication over TLS.
3. Configure the provider below. Keep credentials only on the account host. Use separate databases, origins and tokens for testing and production.
4. Terminate HTTPS at a reverse proxy and forward only the account API to localhost. Apply per-IP and per-route request limits at ingress, particularly on code requests, verification and key linking. Disable caching, request-body capture, authorization logging and outbound URL logging. Provider lookup sends the key as an HTTPS search parameter.
5. Configure each client with the same public origin using `STUDIO_ACCOUNT_URL` or the native build setting `-ldflags "-X main.accountURL=https://accounts.example.org"`. Only the public origin belongs in the client. The Go bridge handles sessions. Browser requests with an Origin header are rejected by the account host.

## Link plans

In the Freemius product's API & Keys settings obtain the product-scoped bearer token. Configure the host with all three values or omit all three for Free only.

| Variable | Value |
| --- | --- |
| `STUDIO_ACCOUNTS_FREEMIUS_TOKEN` | Server-only product bearer token |
| `STUDIO_FREEMIUS_PRODUCT_ID` | Positive product ID |
| `STUDIO_FREEMIUS_PRO_PLAN_IDS` | Comma-separated allowed Pro plan IDs |
| `STUDIO_FREEMIUS_SANDBOX` | Defaults to true. Set false for production only |
| `STUDIO_FREEMIUS_CHECKOUT_PLAN_ID` | Optional allowed production plan for direct commercial checkout |

The host uses [licence search](https://freemius.com/help/api/licenses/list/) to match the exact key. It compares the [owner record](https://freemius.com/help/api/users/retrieve/) with the verified email and checks product, plan, environment, cancellation and expiry. A null expiry represents lifetime access. The grant stores the licence ID only. Each subsequent check reads [licence status](https://freemius.com/help/api/licenses/retrieve/) and checks ownership again. This design grants access by account without consuming an installation per device. Use plans sold on that basis. A provider outage pauses Pro. A revoked link remains visible for unlinking or renewal.

## Go client contract

All POSTs require JSON objects of at most 4096 bytes. Send a bearer session on the last four routes. All successful responses return 200.

| Route | Input | Result |
| --- | --- | --- |
| POST /v1/auth/request | email | sent |
| POST /v1/auth/verify | email, code, device | account status and one-time token delivery |
| GET /v1/me | — | refreshed account status |
| POST /v1/logout | empty object | ok |
| POST /v1/activate | key | account status |
| POST /v1/deactivate | empty object | account status |

Status includes `accountId`, `email`, `sessionExpiresAt`, `tier`, `configured`, `sandbox`, `activated` and optional `expiresAt`, `checkout` or `error`. Only the verified tier controls access. Responses use 400 for malformed input, 401 for failed proof or expired sessions, 409 for conflicting links, 422 for ineligible purchases, 429 for throttling and 503 for unavailable dependencies.

Codes are single-use, expire after ten minutes and allow five attempts. Outstanding codes have a 45-second resend delay. The host limits issuance to 100 per minute. Pending code digests and limits are in memory, so run one instance. Restarting invalidates pending codes. Persistent data includes the normalized email, account ID, session digests, device labels, session expiries and licence links. Sessions expire after 30 days. Expired session rows are removed on later sign-ins.

## Verification before release

Run `go test -race ./internal/accounts ./cmd/accounts` for simulated device sessions, mailbox proof, provider reconciliation, licence isolation, checkout gating and outbox handling. Tests substitute a local HTTP transport for Freemius. No live charges or emails are sent. Before rollout, validate SMTP delivery and sandbox purchase, restore, expiration, revocation and renewal using real devices. Confirm privacy and data retention procedures, provider rate limits and store purchase rules before public distribution.
