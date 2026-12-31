# Optional authorisation portal for publishing channels

Verso reads approved identities from the host's existing provider adapters and grant file. It never takes a password, access token, grant or callback URL from a profile. An operator can optionally supply a browser portal through `STUDIO_PUBLISH_AUTH_URL`. This setting is a public HTTPS entry point without credentials, query parameters or fragments. Keep the portal on a trusted origin separate from the Verso application.

The portal and provider credentials are external dependencies. This repository does not include a live portal, a provider OAuth application or sample credentials. When no portal is configured, a channel has no host adapter, the plan excludes automatic scheduling or the client is a native webview, Verso leaves account provisioning with the administrator. Existing manual profiles and reminders continue to work.

## Integration

1. The owner chooses a service and account type. The installation resolves `GET /api/channels/authorization/{channel}` under `channels.manage`. The endpoint advertises the portal only when the host enables that provider and allows automatic scheduling.
2. A click on **Continue in browser** opens the portal with query fields `origin`, `channel`, `scope` and a random single-use `state`. No private project data accompanies the request.
3. The portal must validate the initiating origin against its own allowlist, independently authenticate and authorise the operator, and apply the provider's consent protocol. Never rely on a query parameter as proof of the user's authority. The portal must protect its own OAuth state and use a separate window for provider interactions that would otherwise break the opener relationship. After approval the host records the grant for an existing adapter through its normal administrative process.
4. The portal sends a structured message to `window.opener.postMessage` targeting the exact validated Verso origin. Use the message type `verso.channel.authorization`, echo the original `state`, `channel` and `scope`, and include `status` and `subject`. Use `approved` for success and `denied` for failure. The subject is the immutable public identity as represented by the host. Never send credentials. The portal should leave the popup open for Verso to close.
5. The client checks the popup, origin, state, channel, scope and five-minute lifetime. It reloads host identities and checks the subject, role, permissions and expiry before reporting a new or renewed connection. Cancel discards the listener and closes the popup. An independent action already completed on the provider side requires separate revocation there.

| Channel | Supported scopes |
| --- | --- |
| LinkedIn | `organization`, `person` |
| Facebook | `page` |
| Bluesky | `profile` |
| Mastodon | `profile` |

Manual accounts, including Instagram, remain manual. A successful connection does not convert earlier reminders or approve future posts.

## Evidence

Run `bash packaging/checks/acceptance.sh channel-center` after building the local server. The test intercepts the browser portal and identity list in a disposable context and checks cancellation, mismatched state, denial, missing host grant, approval and grant removal. The Go tests cover portal eligibility, invalid URL configuration and role restrictions. No real provider callback or publication is exercised.
