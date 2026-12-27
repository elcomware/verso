# Optional Google identity and Drive consent

The private account host starts with Google disabled. Existing email sign-in and account limits still apply. Choosing Google never signs in to a social channel, pays for AI generation, enables publishing or uploads a project.

## Using an account

1. Start sign-in in Studio. Use your system browser to choose the Google account and check which action you are approving.
2. Enter the eight-digit completion code only in the Studio window that started the request. The code is valid for five minutes and cannot be reused. If you did not start the request, close the page.
3. An existing Studio billing email requires email sign-in first. Then link the matching verified Google address while signed in. A new third-party email without a Google-hosted domain also needs independent mailbox verification first. A new Google-hosted address can create a Studio account. Google sign-ins thereafter resolve the stored Google subject, even after a Google email change. This does not change the Studio billing address.
4. Approve Drive separately with the same Google identity on each installation. The account host requests per-file access only. Each installation must reconnect after its credential expires or the service restarts. Disconnect removes that installation's in-memory grant. Sign-out removes the session and its in-memory grant. Remove the app at Google to revoke consent with the provider.

## Private host configuration

Register a Google **Web application** OAuth client with exactly one trusted HTTPS callback for this installation. Preserve the external Host header at the reverse proxy. Do not log query strings, headers, request bodies, completion pages or tokens. Apply request limits and TLS at the edge. Keep the host behind its existing private boundary during testing.

Set these variables only on the account host. An incomplete configuration prevents startup.

| Setting | Value |
| --- | --- |
| `STUDIO_ACCOUNTS_GOOGLE_CLIENT_ID` | The registered client ID ending in `.apps.googleusercontent.com` |
| `STUDIO_ACCOUNTS_GOOGLE_CLIENT_SECRET` | Secret supplied privately to the account service |
| `STUDIO_ACCOUNTS_GOOGLE_CALLBACK` | Exact registered URL such as `https://accounts.example.org/v1/google/callback`, without parameters |

Use a single account-service process for each flow. State, PKCE verifiers, pending requests and Drive grants live in memory. Only the Studio account ID and unique Google subject are persisted in `google_identities`. Never copy service secrets or Drive tokens to the browser editor, media library, sync documents or installation files.

## Private Go client contract

All POSTs use JSON with exactly the fields shown. Only the callback is intended for browser navigation.

| Route | Session | Input and response |
| --- | --- | --- |
| GET `/v1/google/status` | Optional | Returns `{enabled,linked,drive}`. Drive status reflects this installation's unexpired local grant. |
| POST `/v1/google/start` | Guest for login, authenticated for link or drive | Send `{mode,device}` using `login`, `link` or `drive`. Keep the returned `requestId` in Studio Go memory and open only the Google authorization `url` in the system browser. |
| GET `/v1/google/callback` | Browser redirect | Consumes the registered state, resolves Google identity and displays a separate one-use Studio code. The browser receives neither the request ID nor a Studio session. |
| POST `/v1/google/finish` | Same as start | Send `{requestId,code}`. Login returns the regular signed-in status and Studio token. Link and Drive return the existing session's account status. |
| POST `/v1/google/drive-token` | Authenticated | Send `{}` to retrieve `{accessToken,subject}` only for the initiating installation, after Drive consent. Use solely in the trusted Go host for expressly requested Drive operations. |
| POST `/v1/google/drive-disconnect` | Authenticated | Send `{}` to discard pending Drive requests and the grant for this installation. Returns `{ok:true}`. |

The host enforces 100 starts per minute, up to 256 pending requests, ten minutes to complete the browser step and five attempts to enter the completion code. Login uses the regular three-device default and session lifetime. A fourth installation receives HTTP 423. A mismatched identity or missing link returns 409, an absent or expired Drive grant returns 403, and a disabled integration returns 503.

The host exchanges the authorization code directly using PKCE S256, checks the authenticated [Google UserInfo](https://developers.google.com/identity/openid-connect/openid-connect) response and ignores supplied ID tokens. It accepts no alternative provider URLs. Explicit Drive requests add only [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) to identity scopes. Broad or unexpected grants fail. The service requests online access and stores no refresh token. See [Google's web server flow](https://developers.google.com/identity/protocols/oauth2/web-server) and [mailbox authority guidance](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

Run `go test -race ./internal/accounts ./cmd/accounts` with no credentials. Tests use local provider fixtures. A registered private client, consent-screen review and real device checks are still required for provider validation.
