# Google sign-in and optional Drive access

Verso can run without an Elcomware service on an installed device. The browser trial uses two local processes. A shared account host is a separate option for teams, device limits and licence decisions. In all three modes, choosing Google alone does not upload a draft, connect a social channel, pay for AI or authorise a post.

## Check the connection

In **Settings → Account**, the profile shows the active identity or a local guest. **Google account** shows whether Google is linked. **Google Drive** shows the separate file permission. Signing in or linking is optional and available on Free. A sign-in started here returns to Account. A guest's existing work stays in the guest profile.

The default [plan policy](plan-policy.md) starts Drive transfers at Mini. A workspace owner must also grant Drive permission on each device. A downgrade pauses transfers. **Disconnect Drive** remains available and does not remove the copies in Drive. To send a draft, choose **Sync now**, select it and choose **Send to Drive**. Open the same workspace on the other installation and compare the draft before applying changes. Both installations need the updated build. **Get this draft** restores original videos, animations and up to twelve independent audio tracks with their settings. See [Drive and unfinished work](workspace-storage.md#drive-and-unfinished-work) for backups and older copies. These steps do not grant a collaborator access to a personal Drive.

## Installed desktop and mobile

1. Choose **Continue on this device as a guest** for local work, or **Sign in with Google** in a build with a configured native client. The installed flow works without an Elcomware server. Use the system browser or account chooser. Return to Verso after Google confirms the account.
2. The installation remembers the selected profile in SQLite. It can reopen local work offline. Initial sign-in, switching to another Google account and Drive access require a connection. Sign out before sharing a device. Guest work and each Google profile have separate storage. Signing out leaves local drafts in place.
3. On each installation where you want transfers, choose **Settings → Account → Connect Google Drive** with the same Google account. Drive authorisation is held in memory. Reconnect after restarting the app or when access expires. **Disconnect Drive** ends access on this installation and leaves the copies in Drive.
4. Follow [Sync now and backups](workspace-storage.md#drive-and-unfinished-work) to transfer selected drafts between installed profiles. Google sign-in creates no membership, device slot or subscription. An installed direct desktop build can check its verified installation licence for Drive. For a paid plan on native mobile, use the shared account host. A Free-only Google trial cannot transfer files under the default policy.

For private testing, enable `google` and optionally `drive` in [features.json](../features.json). From the repository root, run `source packaging/accounts/google-testing.sh` in a Bash shell before the [native build](native.md). The [script](../packaging/accounts/google-testing.sh) contains only public client IDs. Desktop uses a temporary loopback return and PKCE. If a desktop test needs a client secret, supply the Desktop client's own value privately at runtime via `STUDIO_GOOGLE_DESKTOP_CLIENT_SECRET`. Never embed it or reuse Web credentials.

## Google project for private testing

On 27 December 2026 the [Google Cloud project](https://console.cloud.google.com/auth/clients?project=elcomware-social-studio) was in External Testing with three test users, Drive API enabled and six registrations. Match each registration by its suffix and platform. Existing provider labels can retain their original prefix. The identity scopes are `openid` and `userinfo.email`. Only the optional Drive step adds `drive.file`. Maintain the tester list in Google Cloud.

| Registered client suffix | Purpose |
| --- | --- |
| Desktop | Linux, Windows and macOS |
| iOS | Bundle ID `com.elcomware.socialstudio` |
| Android Private Alpha | Package `com.elcomware.socialstudio` with the private alpha.9 and alpha.10 signing certificate. Register any different release or Play signing certificate separately. |
| Android Alpha 11 Test | First installations of `com.elcomware.socialstudio` signed with SHA-1 `70:93:98:0B:72:53:09:C4:B3:D0:14:1D:E3:BE:0D:A5:30:C2:7D:DD`. Retain the earlier registration. |
| Android Sign-In Audience | Web client ID for the Android account chooser |
| Web Local Testing | Local browser trial with the exact callback below |

## Private SS5 Linux Drive test

The owner preview ZIP contains an optional **start-google-test.sh** launcher and a separate account helper built with the `drivetrial` tag. Run `bash start-google-test.sh "$HOME/private/google-web.json"` in the extracted directory on each test device using the Web Local Testing registration described below. Both desktop and server use the same Google-only loopback service for this test. The web editor listens at `http://127.0.0.1:7891`. Use a private browser window. Run one test launcher per computer.

The launcher requests a session-length Mini sandbox trial for an authenticated Google tester. It uses separate Google Drive consent, no payment provider and a disposable database. **Closing the trial deletes the temporary local project store.** Use test copies only. Drive files remain in your account. The regular and commercial account builds ignore the test-plan setting. The normal launcher uses the existing profile and the usual plan rules.

## Test web sign-in before hosting

Use Linux with Go 1.26 and Node.js 24. Keep `google` and `teams` enabled for this trial. Enable `drive` to test transfers. The registered callback is exactly `http://127.0.0.1:7892/v1/google/callback`. Keep ports 7891 and 7892 free on this machine. Do not expose or proxy either service.

1. Save the **Web Local Testing** JSON from Google Cloud. Check Downloads for a filename containing the client ID prefix `303048693838-1islohgl10ur0q5o08upudh972pgbukq`. Move the original to a private folder outside the checkout, for example `$HOME/private/google-web.json`. Keep secrets, downloaded JSON, Google confirmations and passwords out of chat, Git, client builds and shared folders.
2. Use a regular file you own. The launcher rejects symbolic links, files in the checkout and permissions other than 0600. The account service validates the Web credentials and callback. Run these commands from the repository root.

   ```sh
   chmod 600 "$HOME/private/google-web.json"
   npm --prefix frontend ci
   bash packaging/accounts/test-google-web.sh "$HOME/private/google-web.json"
   ```

3. Wait for the ready message. Open [Verso on this computer](http://127.0.0.1:7891) in a private window. Select **Sign in with Google** and use a listed tester. Enter the eight-digit, single-use completion code only in the Verso window that initiated the request. It expires after five minutes. Guest access remains available. Email login and payments are disabled.
4. If testing Drive, connect it separately and use a disposable draft. This step requests real access. Press Ctrl+C to stop both processes and delete temporary service data. Close the private window. Copies sent to Drive remain there until you remove them. Each trial creates a fresh account database. The personal space in this Google-only trial uses the same Drive folder identity as an installed personal profile signed in with the same Google account. Existing personal copies may be visible, including files from an earlier trial. Local device databases stay separate. This behaviour still needs live verification across Google clients.
5. For a local rehearsal without credentials, run `npm --prefix frontend run build` then `bash packaging/accounts/test-google-web-smoke.sh`. This checks the launcher with a fixture. Real Google login, consent, device return and transfers across physical devices remain unverified.

## Shared private account host

The shared host needs its own registered Web client. New users can sign in with Google or continue as guests. Google sign-in does not grant access to Drive, team spaces or purchases by itself. The isolated local browser trial disables paid access.

1. Start sign-in in Verso. Use your system browser to choose the Google account and check which action you are approving.
2. Enter the eight-digit completion code only in the Verso window that started the request. The code is valid for five minutes and cannot be reused. If you did not start the request, close the page.
3. New accounts require a verified Google-managed address. A signed-in legacy user can explicitly link the matching Google identity. If the old session is unavailable, contact support. An address match alone cannot claim a prior account. Later sign-ins follow the stable Google identity even if the address changes. The original billing address is preserved.
4. Approve Drive separately with the same Google identity on each installation. The account host requests per-file access only. Each installation must reconnect after its credential expires or the service restarts. Disconnect removes that installation's in-memory grant. Sign-out removes the session and its in-memory grant. Remove the app at Google to revoke consent with the provider.

## Private host configuration

Register a Google **Web application** OAuth client with exactly one trusted HTTPS callback for this installation. Preserve the external Host header at the reverse proxy. Do not log query strings, headers, request bodies, completion pages or tokens. Apply request limits and TLS at the edge. Keep the host behind its existing private boundary during testing.

Set these variables only on the account host. An incomplete configuration prevents startup.

| Setting | Value |
| --- | --- |
| `STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID` | The registered client ID ending in `.apps.googleusercontent.com` |
| `STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET` | Secret supplied privately to the account service |
| `STUDIO_ACCOUNTS_GOOGLE_CALLBACK` | Exact registered URL such as `https://accounts.example.org/v1/google/callback`, without parameters |

Use a single account-service process for each flow. State, PKCE verifiers, pending requests and Drive grants live in memory. Only the Verso account ID and unique Google subject are persisted in `google_identities`. Never copy service secrets or Drive tokens to the browser editor, media library, sync documents or installation files.

## Private Go client contract

All POSTs use JSON with exactly the fields shown. Only the callback is intended for browser navigation.

| Route | Session | Input and response |
| --- | --- | --- |
| GET `/v1/google/status` | Optional | Returns `{enabled,linked,drive,googleOnly}`. Drive status reflects this installation's unexpired local grant. |
| POST `/v1/google/start` | Guest for login, authenticated for link or drive | Send `{mode,device}` using `login`, `link` or `drive`. Keep the returned `requestId` in Verso Go memory and open only the Google authorization `url` in the system browser. |
| GET `/v1/google/callback` | Browser redirect | Consumes the registered state, resolves Google identity and displays a separate one-use Verso code. The browser receives neither the request ID nor a Verso session. |
| POST `/v1/google/finish` | Same as start | Send `{requestId,code}`. Login returns the regular signed-in status and Verso token. Link and Drive return the existing session's account status. |
| POST `/v1/google/drive-token` | Authenticated | Send `{}` to retrieve `{accessToken,subject,googleOnly}` only for the initiating installation, after Drive consent. Use solely in the trusted Go host for expressly requested Drive operations. |
| POST `/v1/google/drive-disconnect` | Authenticated | Send `{}` to discard pending Drive requests and the grant for this installation. Returns `{ok:true}`. |

The host enforces 100 starts per minute, up to 256 pending requests, ten minutes to complete the browser step and five attempts to enter the completion code. Login uses the regular three-device default and session lifetime. A fourth installation receives HTTP 423. A mismatched identity or missing link returns 409, an absent or expired Drive grant returns 403, and a disabled integration returns 503.

The host exchanges the authorization code directly using PKCE S256, checks the authenticated [Google UserInfo](https://developers.google.com/identity/openid-connect/openid-connect) response and ignores supplied ID tokens. It accepts no alternative provider URLs. Explicit Drive requests add only [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) to identity scopes. Broad or unexpected grants fail. The service requests online access and stores no refresh token. See [Google's web server flow](https://developers.google.com/identity/protocols/oauth2/web-server) and [mailbox authority guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

Run `go test -race ./internal/adapters/accounts ./internal/adapters/accounthost` with no credentials. Tests use local provider fixtures. A future hosted installation needs its own registered HTTPS callback, consent-screen review and real device checks before rollout.
