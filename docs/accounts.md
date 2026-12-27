# One Studio account across devices

On an installed desktop or phone without an account server, choose guest access or [Google sign-in](google-account.md) when the build supports it. The selected personal profile reopens from local SQLite for offline editing. With separate consent, [Drive sync](workspace-storage.md#drive-and-unfinished-work) can carry selected drafts between those installations. The Google-only [local browser trial](google-account.md#test-web-sign-in-before-hosting) can run before any public hosting.

## Shared account service

The rest of this guide covers the private account host with email verification. This host manages team memberships, subscription checks and device slots. A standalone local profile cannot enforce a central device limit or confer these permissions.

For a personal subscription, use the same billing email on each installation. The first successful code verification creates the Studio account. Sign in again on each new installation using its own code. Link a verified annual key once from an eligible desktop or web client. Other signed-in installations restore the verified plan and independent annual packs at sign-in or refresh. The [annual pilot](freemius-adapter.md) still requires paid sandbox validation.

## One person, three signed-in installations

The Go account service defaults to three concurrent installation sessions per verified account. This applies to accounts signed in through that service. The host operator can change it with `-devices`. Each separate installation profile or private web preview process uses one slot. Reopening an installed client reuses its saved session. Multiple tabs in the same preview share one session. This is a Studio account limit. It does not configure Freemius activation quotas, identify physical hardware, or license multiple people.

Account shows the number of occupied slots. A fourth sign-in consumes the verification code and returns a device limit message. Sign out on an existing device or use **Sign out other devices** from a remaining signed-in device and confirm. Request a fresh code on the replacement device. Server revocation invalidates the old sessions. Disconnected installations learn of the change at their next check. Local files remain in each installation's account profile. If sign-out cannot reach the service, the slot remains occupied until remote release or expiry. Lowering a limit blocks new sign-ins until usage drops below the new limit. Existing sessions expire after 30 days.

## Licence service and project storage

The default account host handles identity, device sessions, policy, purchases and authorised private resources. It refuses all project and original media routes. Signing in does not transfer a design. The client keeps separate guest and account workspaces on the installation. For manual transfers, export an editable project and provide the original media separately. The browser preview stores projects in the Go host's local data directory and media in the browser. Keep it on loopback. A hosted multi-user web service requires independent browser sessions and storage isolation.

## Optional private project transfer tests

The account host requires the explicit `-project-sync` flag for this section. Individual projects still require consent. Use a disposable local host for these tests. Disabling the flag preserves existing test data and stops access through the project routes.

The private alpha has no deployed account service. For a test on one Linux machine, run `./try-shared-account --desktop` from the extracted package or follow the instructions below. Separate physical devices require the same reachable HTTPS account host and email delivery. A phone cannot use the computer's loopback address.

1. In **Settings → Account**, use **Connect account server** if your operator supplied a private server. Sign in with the same email on both installations. Each needs its own code.
2. Open a project in the signed-in profile. Tap its title and choose **Sync project**. Check the account, estimated size and contents. Closing the dialog keeps a local project local. Choose **Enable sync** to upload this project and its future saved changes.
3. On the second device choose **Settings → Account → Manage account → Sync now**. Open the design in **Projects**. Save a change and repeat **Sync now** on the first device.
4. If a save is pending, reconnect and use **Retry sync**. If two devices edited the same revision, open **Sync project → Compare versions** before using the account-wide **Sync now** action. The latter still keeps both drafts automatically. **Pause on this device** leaves the stored account copy in place.

The 16 MiB project document can include pages, English and French text, layer positions, embedded images, colours, logos, clip timing and posters. Originals are optional and separate. Private notes, brand kits, publishing queues and credentials remain local.

### Comparing versions in a personal workspace

Each comparison shows the signed-in owner, time and rendered pages on this device and in the account. Choose a page to check the composition. **Keep both** opens the account version and creates a separate local project with its own copy of the available originals. The local copy needs available originals and enough free space. It keeps recording permission settings unchanged. A pending recording stays on the device and remains unavailable for export. The new copy stays local until separately enabled. **Replace account version** needs confirmation and keeps the previous version in history. A new edit on either side invalidates the comparison.

Open **Version history** on a synced project to view older saved versions. **Restore this version** creates a new revision after confirmation. It restores the project document, including its review comments. It does not roll back external originals or a private scratchpad. This is a single-owner history, so it identifies the account, without attributing changes to individual devices or team members. Archive storage starts with the current head during upgrade. The private host retains prior documents until project deletion. Allow for the disk space of the full revisions, including embedded media.

### Sharing selected pages privately

On the private account pilot, both people need their own verified Studio accounts. The creator enables sync and saves the project, then opens **Project options → Sync project → Share selected pages**. Enter the existing reviewer's Studio email, choose up to four pages and set the expiry to one hour, one day or one week. The invitation appears inside Studio. This flow sends no email.

**Projects → Shared with me** lists received invitations and lets the creator revoke access. Each preview is a flattened JPEG up to 640 pixels on its longest edge. The separate download choice starts off on each page. If enabled and the owner's current plan permits JPEG export, it allows a full-size rendered JPEG. Layers, project files and original recordings stay private. Private account-brand projects cannot be shared here.

The service checks access on each request. Revocation, expiry, deletion and a new account revision end access. A visible tab checks the list every 20 seconds and clears the displayed preview when hidden. A recipient can still keep a screenshot or a previously saved file. Invitations grant no editing or scheduling rights.

### Video and audio originals

After enabling document sync, reopen **Sync project → Video and audio files**. Upload the original videos or the soundtrack separately. Use **Restore** on the other device with the same synced project. This sends complete source files, including unused footage, metadata and sound. Obtain permission for those files first. Split cuts share a single upload. Restore skips local originals. The soundtrack and voice have separate slots. Gain, mute, placement, trims and fades travel with each recording. Confirm permission in Audio, then review the file and confirm sending the full recording separately in Sync project. Cancelling leaves it local. Older soundtracks restore without presuming recording rights.

Uploads resume at the first missing 256 KiB piece. A second project in the same account can reuse an identical verified original after sending its first piece. Identical pieces share storage only within that account. The logical quota still counts each project separately. Removing the last reference releases the stored bytes. Choose Restore again after an interruption. When IndexedDB has space, the client keeps one partial download per account and server on this device, including across reloads. Retrying requires a fresh metadata request. The project, slot, hash, size and type must match. The last piece is always fetched again. The full file is verified before installation. The cache clears after verification or a checksum mismatch. Another restore can evict the partial file and an abandoned transfer can remain on this device until eviction. An authenticated account, an opted-in local copy and the current acknowledged cloud revision are required. The private test host reserves at most 1 GiB per account for originals. Individual limits are 200 MB for video and 50 MiB per audio track. Pausing keeps the remote files. Deleting the synced project removes its stored pieces. Unused originals and partial uploads currently stay until project deletion. Replacing a different original or mix in the same slot is refused. Keep both versions separately. Offline editing and manual relinking still work.

If an upload stops, reconnect and choose **Upload** again. A storage warning means the host refused to reserve room for the new original. Keep the local file and free account space before retrying. If the service closes access, Studio stops sending originals and changes after the refusal. Verify your account before reconnecting. A local save does not establish that the account received an update.

Local verification uses `STUDIO_TEST_SOURCES=1` with the accounts browser suite and ffmpeg. It transfers generated test footage and noise between isolated browser profiles. The Go integration fixture uses the native request adapter, simulates Android, Linux and web, loses an acknowledgement, replays a piece and verifies deletion. Physical devices and a reachable external service remain untested.

Guest projects stay on the device. Without a shared server, export an editable JSON project, transfer the file privately and import it from Home on the other installation. This also lets you copy a guest design into a signed-in profile.

## Private pilot topology under consideration

Keep local editing independent of the network. The existing Go account service and SQLite database can run on a single private host. That host lets a creator close the phone after sync and continue later on Linux. Edits made while disconnected still need to upload before another device can receive them. A manual project file exchange is available today. Include any separate media via a trusted transfer.

Direct peer transfer is a possible optimisation for large files when both devices are online. [WebRTC](https://webrtc.org/getting-started/peer-connections) needs a way to exchange connection information and [some networks need a TURN relay](https://webrtc.org/getting-started/turn-server). Keep account verification, device revocation, permissions, revision checks and purchase reconciliation independent of the transfer method. For a shared space, each collaborator should sign in separately. A project invitation must identify the scope, role, expiration and original-download permission. Review and editing permissions need their own server checks. Revoking future access cannot recall a file already exported. Shared editing and peer transfers remain proposals.

A potential private test setup, subject to available resources and authorisation, is one existing OCI instance with the account service on loopback and a [private Cloudflare Tunnel route](https://developers.cloudflare.com/tunnel/concepts/) for enrolled devices. Use trusted HTTPS, authenticated email delivery and independent backups. Never proxy the development outbox, the single-workspace browser preview or a development server. There is no deployment in this checkpoint.

- [OCI Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) lists 2 Arm OCPUs, 12 GB RAM and 200 GB total block storage including boot disks. Deduct other projects, boot disks, logs, database overhead, temporary space and backup needs first. Idle compute may be reclaimed. Verify restores before relying on it.
- [Cloudflare Zero Trust](https://www.cloudflare.com/plans/) lists 50 free seats for a small private team. Customer accounts belong to Studio. The private access layer would be for the pilot.
- [R2 Standard](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-month plus operation allowances. At 200 MB per video that is roughly 50 full-size originals for one month with no other usage. Ten accounts each using the full 1 GiB pilot quota would exceed 10 decimal GB. Moving originals to object storage needs a new adapter, total storage and request caps, cleanup, backups and monitoring. No R2 account or bucket is required for the existing pilot.

## Try it locally

Use a Unix development machine and a shell without SMTP or Freemius variables. Start from the repository root.

```sh
demo=$(mktemp -d)
printf 'Private test directory %s\n' "$demo"
STUDIO_ACCOUNTS_DEV_OUTBOX="$demo/outbox" go run ./cmd/accounts -data "$demo/db"
```

The command above starts the licensing service. To test the optional transfer feature, append `-project-sync` before starting the test host.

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

In the Freemius product's API & Keys settings obtain the product-scoped bearer token. Configure the host with the token, product ID and one or more paid plan IDs or omit them all for Free only.

| Variable | Value |
| --- | --- |
| `STUDIO_ACCOUNTS_FREEMIUS_TOKEN` | Server-only product bearer token |
| `STUDIO_FREEMIUS_PRODUCT_ID` | Positive product ID |
| `STUDIO_FREEMIUS_MINI_PLAN_IDS` | Allowed Mini plan IDs |
| `STUDIO_FREEMIUS_MAX_PLAN_IDS` | Allowed Max plan IDs |
| `STUDIO_FREEMIUS_ULTIMATE_PLAN_IDS` | Allowed Ultimate plan IDs |
| `STUDIO_FREEMIUS_PRO_PLAN_IDS` | Legacy Pro plan IDs mapped to Ultimate. Each plan ID must appear in one tier only. |
| `STUDIO_FREEMIUS_SANDBOX` | Defaults to true. Set false for production only |
| `STUDIO_FREEMIUS_CHECKOUT_PLAN_ID` | Optional allowed production plan for direct commercial checkout |

The host uses [licence search](https://freemius.com/help/api/licenses/list/) to match the exact key. It compares the [owner record](https://freemius.com/help/api/users/retrieve/) with the verified email and checks product, plan, environment, cancellation and expiry. A null expiry represents lifetime access. The grant stores the licence ID only. Each subsequent check reads [licence status](https://freemius.com/help/api/licenses/retrieve/) and checks ownership again. This design grants access by account without consuming an installation per device. Use plans sold on that basis. A provider outage pauses paid access. A revoked link remains visible for unlinking or renewal.

## Go client contract

All POSTs require JSON objects of at most 4096 bytes. Send a bearer session on all routes below except the two sign-in routes. All successful responses return 200.

| Route | Input | Result |
| --- | --- | --- |
| POST /v1/auth/request | email | sent |
| POST /v1/auth/verify | email, code, device | account status and one-time token delivery |
| GET /v1/me | — | refreshed account status |
| POST /v1/logout | empty object | ok |
| POST /v1/logout-others | empty object | ok |
| POST /v1/activate | key and annual offer identifier in the annual pilot | account status |
| POST /v1/deactivate | empty object | account status |

Status includes `devicesUsed`, `deviceLimit`, `projectSync`, `accountId`, `email`, `sessionExpiresAt`, `tier`, `configured`, `sandbox`, `activated` and optional `expiresAt`, `checkout` or `error`. Only the verified tier controls access. Responses use 400 for malformed input, 401 for failed proof or expired sessions, 409 for conflicting links, 422 for ineligible purchases, 423 for a full device allowance, 429 for throttling and 503 for unavailable dependencies.

Codes are single-use, expire after ten minutes and allow five attempts. Outstanding codes have a 45-second resend delay. The host limits issuance to 100 per minute. Pending code digests and limits are in memory, so run one instance. Restarting invalidates pending codes. Persistent data includes the normalized email, account ID, session digests, device labels, session expiries and licence links. Sessions expire after 30 days. Expired session rows are removed on later sign-ins.

## Verification before release

Run `go test -race ./internal/accounts ./cmd/accounts` for simulated device sessions, mailbox proof, provider reconciliation, licence isolation, checkout gating and outbox handling. Tests substitute a local HTTP transport for Freemius. No live charges or emails are sent. Before rollout, validate SMTP delivery and sandbox purchase, restore, expiration, revocation and renewal using real devices. Confirm privacy and data retention procedures, provider rate limits and store purchase rules before public distribution.

### Temporary preview storage

In **Projects → Shared with me**, **Keep previews in memory** is off by default. Turning it on reuses up to four previews, with a total limit of 2 MiB for the encoded image strings. Full-size downloads never enter this cache. An oversized preview can be displayed without being retained. Every reuse requires confirmation of the named recipient, page, revision and live grant from the private account service.

Refresh, access loss, expiry, opt-out, hiding the document and leaving the view clear cached images. Signing out reloads the view and tells other tabs on the same origin to clear their copies where cross-tab messaging is supported. A network error removes the local preview. Once access returns, refresh to fetch it again. The creator's project and saved review remain on the private server.

### Personal workspace permissions

Each verified account has a personal workspace and can hold separate [organisation memberships](organisations.md). The host grants each new account the owner role. An operator with access to the private account directory can use the account service binary to change the existing account's role. For example, to give review access to that account's workspace, run the following command with the directory and the 32-character account ID set in the environment.

```sh
studio-accounts -data "$ACCOUNT_DIR" -workspace-account "$ACCOUNT_ID" -workspace-role reviewer
```

| Role | Available actions |
| --- | --- |
| owner | Edit and delete projects, approve deliveries, schedule and manage the queue |
| editor | Edit projects, comment, schedule, reschedule and cancel deliveries |
| brand-manager | Edit projects, approve versions for this profile and comment on proofs. Cannot schedule or publish posts |
| reviewer | Read the local queue and comment on its saved proofs without loading the project |
| revoked | Access account controls and sign out |

The server checks the current workspace and action on each online resource request. The older project and delivery routes use the same action checks. The private sync pilot adds revision history, media transfer and sharing for eligible editors, plus received invitations for reviewers. A client invitation grants only its selected previews and explicitly allowed JPEGs. It never gives access to the owner's queue.

Changing to reviewer clears invitations issued by the account. Revocation also removes received invitations. Restoring the role does not recreate them. A disconnected installation cannot learn about a remote change until it reconnects. The last local role permits offline draft work and checking local sync status, with cloud transfers and new scheduling disabled. When a session is rejected, only an already opened local draft can still be preserved before reauthentication. This command does not add members to another account, change plan pricing or grant a subscription.
