# One Verso account across devices

On an installed desktop or phone without an account server, choose guest access or [Google sign-in](google-account.md) when the build supports it. The selected personal profile reopens from local SQLite for offline editing. With an eligible plan and separate consent, [Drive sync](workspace-storage.md#drive-and-unfinished-work) can carry selected drafts between those installations. The Google-only [local browser trial](google-account.md#test-web-sign-in-before-hosting) can run before any public hosting.

## Website and sign-out

A visitor on the web server can browse Product, Templates, Brand kits, Pricing and Resources on one page. The section links use `#landing/` paths. They do not mount the editor. **Sign in**, **Start for free** and choosing a template all lead to the same account screen. A first Google sign-in creates a profile on a configured server. A guest can proceed without linking Google. The selected template opens in the gallery for review, with the current plan and workspace checks still in effect.

The public comparison uses the same feature rules as Settings. Configure [annual display prices](freemius-adapter.md#public-annual-prices) only after approval. The website does not offer a payment link. Eligible customers can review payment options from the account screen inside Verso.

Use the account icon next to the plan to open account settings, sign out or leave a guest session. Verso saves the current project before leaving. A failed save keeps the workspace open. After sign-out, the web server returns to the public page and installed apps return to the welcome screen. A new sign-in is required to reopen private work.

Check locally with `bash packaging/checks/acceptance.sh landing-page account-menu google-settings google-account web-google installed-google` after building the app.

## Shared account service

Choose **Sign in with Google** on each installation using the same private account host. The host manages team memberships, subscription checks and signed-in device slots. A standalone Google profile keeps local work separate and cannot grant shared access.

The first eligible Google login creates the account. Link a verified annual licence once from an eligible direct desktop or web client. The billing address must match the verified owner. Other signed-in installations restore the plan and separately purchased annual packs at sign-in or refresh. The [annual pilot](freemius-adapter.md) still needs a provider sandbox purchase.

## One person, three signed-in installations

The Go account service defaults to three concurrent installation sessions per verified account. This applies to accounts signed in through that service. The host operator can change it with `-devices`. Each separate installation profile or private web preview process uses one slot. Reopening an installed client reuses its saved session. Multiple tabs in the same preview share one session. This is a Verso account limit. It does not configure Freemius activation quotas, identify physical hardware, or license multiple people.

Account shows the number of occupied slots. A fourth sign-in reports the device limit. Sign out on an existing device or use **Sign out other devices** from a remaining signed-in device and confirm. Start a new Google sign-in on the replacement device. Server revocation invalidates the old sessions. Disconnected installations learn of the change at their next check. Local files remain in each installation's account profile. If sign-out cannot reach the service, the slot remains occupied until remote release or expiry. Lowering a limit blocks new sign-ins until usage drops below the new limit. Existing sessions expire after 30 days.

## Licence service and project storage

The default account host handles identity, device sessions, policy, purchases and authorised private resources. It refuses all project and original media routes. Signing in does not transfer a design. The client keeps separate guest and account workspaces on the installation. For manual transfers, export an editable project and provide the original media separately. The browser preview stores projects in the Go host's local data directory and media in the browser. Keep it on loopback. A hosted multi-user web service requires independent browser sessions and storage isolation.

## Optional private project transfer tests

The account host requires the explicit `-project-sync` flag for this section. Individual projects still require consent. Use a disposable local host for these tests. Disabling the flag preserves existing test data and stops access through the project routes.

The private alpha has no deployed account service. The local web test uses an isolated host on one computer. Physical devices each need a reachable private HTTPS service for shared spaces. A phone cannot use the computer’s loopback address.

1. In **Settings → Account**, choose **Connect account server** if your operator supplied a private host. Choose **Sign in with Google** on each installation and use the same Google account.
2. Open a project in the signed-in profile. Tap its title and choose **Sync project**. Check the account, estimated size and contents. Closing the dialog keeps a local project local. Choose **Enable sync** to upload this project and its future saved changes.
3. On the second device choose **Settings → Account → Manage account → Sync now**. Open the design in **Projects**. Save a change and repeat **Sync now** on the first device.
4. If a save is pending, reconnect and use **Retry sync**. If two devices edited the same revision, open **Sync project → Compare versions** before using the account-wide **Sync now** action. The latter still keeps both drafts automatically. **Pause on this device** leaves the stored account copy in place.

The 16 MiB project document can include pages, English and French text, layer positions, embedded images, colours, logos, clip timing and posters. Originals are optional and separate. Private notes, brand kits, publishing queues and credentials remain local.

### Comparing versions in a personal workspace

Each comparison shows the signed-in owner, time and rendered pages on this device and in the account. Choose a page to check the composition. **Keep both** opens the account version and creates a separate local project with its own copy of the available originals. The local copy needs available originals and enough free space. It keeps recording permission settings unchanged. A pending recording stays on the device and remains unavailable for export. The new copy stays local until separately enabled. **Replace account version** needs confirmation and keeps the previous version in history. A new edit on either side invalidates the comparison.

Open **Version history** on a synced project to view older saved versions. **Restore this version** creates a new revision after confirmation. It restores the project document, including its review comments. It does not roll back external originals or a private scratchpad. This is a single-owner history, so it identifies the account, without attributing changes to individual devices or team members. Archive storage starts with the current head during upgrade. The private host retains prior documents until project deletion. Allow for the disk space of the full revisions, including embedded media.

### Sharing selected pages privately

On the private account pilot, both people need their own verified Verso accounts. The creator enables sync and saves the project, then opens **Project options → Sync project → Share selected pages**. Enter the existing reviewer's Verso email, choose up to four pages and set the expiry to one hour, one day or one week. The invitation appears inside Verso. This flow sends no email.

**Projects → Shared with me** lists received invitations and lets the creator revoke access. Each preview is a flattened JPEG up to 640 pixels on its longest edge. The separate download choice starts off on each page. If enabled and the owner's current plan permits JPEG export, it allows a full-size rendered JPEG. Layers, project files and original recordings stay private. Private account-brand projects cannot be shared here.

The service checks access on each request. Revocation, expiry, deletion and a new account revision end access. A visible tab checks the list every 20 seconds and clears the displayed preview when hidden. A recipient can still keep a screenshot or a previously saved file. Invitations grant no editing or scheduling rights.

### Video and audio originals

A synced project can carry **12 editable audio tracks**. Music, Voiceover and Sound effects each have four slots. The shared account server and both clients must support complete audio mixes.

1. Check recording permissions in **Audio**. A muted track still needs permission. Enable project sync, then choose **Sync project → Video and audio files → Upload all audio**. Review the filenames, including any changes to the account mix. Choose **Confirm upload** to share the complete files, including trimmed sections, with the account or organisation. Cancelling keeps the recordings local.
2. Wait for **Upload complete**. On the second device, use the same account and workspace. Choose **Sync now** to refresh the project list, then open the project. Verso fetches the approved mix automatically. Each track keeps its slot, filename, volume, mute, start time, trims, fades and permission status.
3. Changes to mix settings for these approved recordings sync automatically while connected. After adding, replacing or removing a file, use **Upload all audio** again. Review the list before confirming. This replaces the mix for the project in the account, including removing any tracks missing from the list. An empty mix removes all account tracks. Other projects and **My audio** are independent.
4. Local changes block automatic replacement. If two devices edited the mix, compare the filenames and choose **Upload all audio** to keep this device's mix or **Restore all audio** to use the account mix. Back up the local project first to keep both. The manual restore replaces all project tracks on this device after confirmation. A portable backup also works for offline transfers.

**Individual transfers.** Original videos remain a separate upload. Split cuts share a single original. Restore skips existing local video files. Individual recordings on older accounts also remain available for manual restoration. Older soundtracks can require fresh approval. Upload the full mix once to enable automatic restoration. Uploads of originals always require explicit approval and include unused sections of a recording.

**Recovery.** Uploads resume at the first missing 256 KiB piece. Verified pieces can share physical storage only inside one account. An incomplete batch leaves the previous mix active. During restore Verso checks every original and the latest account version before committing the entire mix to local storage. A different account edit or a simultaneous local change stops replacement. Adjusting a mix uses the existing recordings. A project or audio version conflict requires a fresh review.

When IndexedDB has space, the client keeps one partial download per account and server on this device across reloads. A retry checks the project, slot, hash, size and type. The final piece is fetched again. The cache clears after verification or a checksum mismatch. Another restore can evict the partial file.

The private host allows 1 GiB per account for originals, including pending uploads. The individual limits are 200 MB per video and 50 MiB per audio recording. Pausing sync keeps the account copy. Deleting the synced project removes its stored pieces. Project document history does not roll back the audio mix.

If an upload stops, reconnect and choose **Upload** again. A storage warning means the host refused to reserve room for the new original. Keep the local file and free account space before retrying. If the service closes access, Verso stops sending originals and changes after the refusal. Verify your account before reconnecting. A local save does not establish that the account received an update.

Local verification uses `STUDIO_TEST_SOURCES=1` with the accounts browser suite and ffmpeg. Add `STUDIO_TEST_AUDIO_SYNC_ONLY=1` to focus on sending a 12-track mix between two isolated clients. It transfers generated test footage and noise between isolated browser profiles. The Go integration fixture uses the native request adapter, simulates Android, Linux and web, loses an acknowledgement, replays a piece and verifies deletion. Physical devices and a reachable external service remain untested.

Guest projects stay on the device. Without a shared server, export an editable .verso project, transfer the file privately and import it from Home on the other installation. This also lets you copy a guest design into a signed-in profile.

## Private pilot topology under consideration

Keep local editing independent of the network. The existing Go account service and SQLite database can run on a single private host. That host lets a creator close the phone after sync and continue later on Linux. Edits made while disconnected still need to upload before another device can receive them. A manual project file exchange is available today. Include any separate media via a trusted transfer.

Direct peer transfer is a possible optimisation for large files when both devices are online. [WebRTC](https://webrtc.org/getting-started/peer-connections) needs a way to exchange connection information and [some networks need a TURN relay](https://webrtc.org/getting-started/turn-server). Keep account verification, device revocation, permissions, revision checks and purchase reconciliation independent of the transfer method. For a shared space, each collaborator should sign in separately. A project invitation must identify the scope, role, expiration and original-download permission. Review and editing permissions need their own server checks. Revoking future access cannot recall a file already exported. Shared editing and peer transfers remain proposals.

One option for a future private test is an existing OCI instance behind a [private Cloudflare Tunnel route](https://developers.cloudflare.com/tunnel/concepts/) for enrolled devices. Use a registered Google callback, trusted HTTPS and independent backups. Keep development hosts and local client previews on loopback. No service has been deployed.

- [OCI Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) lists 2 Arm OCPUs, 12 GB RAM and 200 GB total block storage including boot disks. Deduct other projects, boot disks, logs, database overhead, temporary space and backup needs first. Idle compute may be reclaimed. Verify restores before relying on it.
- [Cloudflare Zero Trust](https://www.cloudflare.com/plans/) lists 50 free seats for a small private team. Customer accounts belong to Verso. The private access layer would be for the pilot.
- [R2 Standard](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-month plus operation allowances. At 200 MB per video that is roughly 50 full-size originals for one month with no other usage. Ten accounts each using the full 1 GiB pilot quota would exceed 10 decimal GB. Moving originals to object storage needs a new adapter, total storage and request caps, cleanup, backups and monitoring. No R2 account or bucket is required for the existing pilot.

## Try it locally

For a local Google trial, follow [the private web instructions](google-account.md). If you already have the matching development executables, `./try-shared-account /private/google-web.json` opens the test service and two separate local clients. Append `--desktop` to start the installed client as well. Keep the Google Web client download outside the checkout with mode 0600. Only use test accounts and disposable work.

For offline testing, build the editor and run `bash packaging/checks/acceptance.sh accounts organisations private-reviews preferences`. The suites compile the test host with `go test -c` and substitute local identities under reserved example domains. Production executables do not include that provider.

## Operate a shared host

1. Build with `CGO_ENABLED=0 go build -o verso-accounts ./cmd/accounts`. Use one unprivileged Linux service with `verso-accounts -listen 127.0.0.1:7892 -data /var/lib/studio-accounts`. Use a private directory with permissions 0700 outside any web root. Back up SQLite consistently including its WAL.
2. Configure the [Google Web client](google-account.md#private-host-configuration) on the service. Use its exact registered HTTPS callback. Keep the client secret on this host.
3. Configure the provider below. Keep credentials only on the account host. Use separate databases, origins and tokens for testing and production.
4. Terminate HTTPS at a reverse proxy and forward only the account API to localhost. Apply per-IP and per-route request limits at ingress, particularly on Google callbacks, sign-in attempts and key linking. Disable caching, request-body capture, authorization logging and outbound URL logging. Provider lookup sends the key as an HTTPS search parameter.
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

Use JSON objects up to 4096 bytes for these POSTs. Sign-in starts without a bearer session. The authenticated actions below require a valid session. See the [Google contract](google-account.md) for link and Drive consent.

| Route | Input | Result |
| --- | --- | --- |
| POST /v1/google/start | mode set to login, device | Google consent URL and private request ID |
| POST /v1/google/finish | requestId, Google callback confirmation | account status and session token |
| GET /v1/me | — | refreshed account status |
| POST /v1/logout | empty object | ok |
| POST /v1/logout-others | empty object | ok |
| POST /v1/activate | key and annual offer identifier in the annual pilot | account status |
| POST /v1/deactivate | empty object | account status |

Status includes `devicesUsed`, `deviceLimit`, `projectSync`, `accountId`, `email`, `sessionExpiresAt`, `tier`, `configured`, `sandbox`, `activated` and optional `expiresAt`, `checkout` or `error`. Only the verified tier controls access. Responses use 400 for malformed input, 401 for failed proof or expired sessions, 409 for conflicting links, 422 for ineligible purchases, 423 for a full device allowance, 429 for throttling and 503 for unavailable dependencies.

Use the Google callback in the initiating Verso window. It expires after five minutes. The service keeps pending requests in memory. Restarting cancels them. Persistent account data includes the Google subject, billing email, account ID, session digests, device labels, session expiries and verified licence links. Sessions expire after 30 days.

## Verification before release

Run `go test -race ./internal/adapters/accounts ./internal/adapters/accounthost` for simulated Google sessions, device limits, provider reconciliation, licence isolation and checkout gating. Before rollout verify registered Google clients, real devices, a sandbox purchase, restoration, expiry, revocation and renewal. Confirm privacy, retention, provider limits and store purchase rules before distribution.

### Temporary preview storage

In **Projects → Shared with me**, **Keep previews in memory** is off by default. Turning it on reuses up to four previews, with a total limit of 2 MiB for the encoded image strings. Full-size downloads never enter this cache. An oversized preview can be displayed without being retained. Every reuse requires confirmation of the named recipient, page, revision and live grant from the private account service.

Refresh, access loss, expiry, opt-out, hiding the document and leaving the view clear cached images. Signing out reloads the view and tells other tabs on the same origin to clear their copies where cross-tab messaging is supported. A network error removes the local preview. Once access returns, refresh to fetch it again. The creator's project and saved review remain on the private server.

### Personal workspace permissions

Each verified account has a personal workspace and can hold separate [organisation memberships](organisations.md). The host grants each new account the owner role. An operator with access to the private account directory can use the account service binary to change the existing account's role. For example, to give review access to that account's workspace, run the following command with the directory and the 32-character account ID set in the environment.

```sh
verso-accounts -data "$ACCOUNT_DIR" -workspace-account "$ACCOUNT_ID" -workspace-role reviewer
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
